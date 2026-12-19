'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import apiClient, { apiError, errorCode, errorMessage, onAccessTokenChange, refreshAccess, setAccessToken } from './apiClient';

/** The signed-in user, as GET /me returns it. */
export interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'student' | 'admin';
  whatsapp: string;
  student_class: '' | '9' | '10' | '11' | '12' | 'dropper';
  target_exam: '' | 'jee' | 'neet' | 'boards';
  medium: string;
  email_verified: boolean;
  date_joined: string;
  /** Exam access end dates (YYYY-MM-DD), set by an admin; null = no access. */
  live_access_until: string | null;
  practice_access_until: string | null;
  /** Exams an admin reset for this student: open to them even without general access. */
  exam_passes?: number[];
}

export const STUDENT_CLASSES = [
  { value: '9', label: 'Class 9' },
  { value: '10', label: 'Class 10' },
  { value: '11', label: 'Class 11' },
  { value: '12', label: 'Class 12' },
  { value: 'dropper', label: 'Dropper' },
] as const;

export const TARGET_EXAMS = [
  { value: 'jee', label: 'JEE Main and Advanced', short: 'JEE' },
  { value: 'neet', label: 'NEET', short: 'NEET' },
  { value: 'boards', label: 'Board exams only', short: 'Boards' },
] as const;

export const classLabel = (v?: string) => STUDENT_CLASSES.find((c) => c.value === v)?.label || '';
export const targetLabel = (v?: string) => TARGET_EXAMS.find((c) => c.value === v)?.short || '';

export type OtpPurpose = 'verify' | 'login' | 'reset';

export interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
  student_class: string;
  target_exam: string;
  whatsapp?: string;
  consent: boolean;
}

/** Asked the first time someone signs in with Google, like on the email sign-up form. */
export interface GoogleDetails {
  student_class: string;
  target_exam: string;
  consent: boolean;
}

type Result<T = {}> = { success: boolean; message?: string; code?: string } & Partial<T>;

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoadingAuth: boolean;
  login: (email: string, password: string) => Promise<Result<{ user: User }>>;
  /** Creates the account and emails a code. Not signed in until verifyOtp(email, 'verify', code). */
  register: (data: RegisterInput) => Promise<Result<{ next: 'verify_email' | 'resend_code' }>>;
  /** `code: 'google_details_needed'` means a new account: ask for GoogleDetails and call again with the same credential. */
  googleSignIn: (credential: string, details?: GoogleDetails) => Promise<Result<{ user: User; email: string; name: string }>>;
  requestOtp: (email: string, purpose: OtpPurpose) => Promise<Result>;
  verifyOtp: (email: string, purpose: 'verify' | 'login', code: string) => Promise<Result<{ user: User }>>;
  resetPassword: (email: string, code: string, newPassword: string) => Promise<Result>;
  updateProfile: (data: Partial<User>) => Promise<Result<{ user: User }>>;
  logout: () => Promise<void>;
  refetchUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function fail(err: any, fallback: string) {
  return { success: false as const, message: errorMessage(err, fallback), code: errorCode(err) };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  const loadMe = useCallback(async (): Promise<User | null> => {
    try {
      const r = await apiClient.get('/me');
      setUser(r.data);
      return r.data;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  // On page load the access token is gone (it lives in memory), so ask for a new one
  // with the refresh cookie. No cookie means a signed-out visitor.
  useEffect(() => {
    let alive = true;
    refreshAccess()
      .then((t) => (t ? loadMe() : null))
      .finally(() => alive && setIsLoadingAuth(false));
    return () => {
      alive = false;
    };
  }, [loadMe]);

  // A failed refresh mid-session clears the token: treat that as signed out.
  useEffect(() => {
    const off = onAccessTokenChange((t) => !t && setUser(null));
    return () => {
      off();
    };
  }, []);

  const signedIn = (data: any) => {
    setAccessToken(data.access);
    setUser(data.user);
    return data.user as User;
  };

  const login: AuthContextType['login'] = async (email, password) => {
    try {
      const r = await apiClient.post('/auth/login', { email: email.trim(), password });
      return { success: true, user: signedIn(r.data) };
    } catch (err) {
      return fail(err, 'Email or password is wrong.');
    }
  };

  const register: AuthContextType['register'] = async (data) => {
    try {
      const r = await apiClient.post('/auth/register', { ...data, email: data.email.trim() });
      return { success: true, next: r.data.next as 'verify_email' | 'resend_code' };
    } catch (err) {
      return fail(err, 'Could not create the account. Check the details and try again.');
    }
  };

  const googleSignIn: AuthContextType['googleSignIn'] = async (credential, details) => {
    try {
      const r = await apiClient.post('/auth/google', { id_token: credential, ...details });
      return { success: true, user: signedIn(r.data) };
    } catch (err) {
      const f = apiError(err)?.fields as { email?: string; full_name?: string } | undefined;
      return { ...fail(err, 'Google sign-in failed. Try again.'), email: f?.email, name: f?.full_name };
    }
  };

  const requestOtp: AuthContextType['requestOtp'] = async (email, purpose) => {
    try {
      await apiClient.post('/auth/otp/request', { email: email.trim(), purpose });
      return { success: true };
    } catch (err) {
      return fail(err, 'Could not send the code. Try again in a minute.');
    }
  };

  const verifyOtp: AuthContextType['verifyOtp'] = async (email, purpose, code) => {
    try {
      const r = await apiClient.post('/auth/otp/verify', { email: email.trim(), purpose, code: code.trim() });
      return { success: true, user: signedIn(r.data) };
    } catch (err) {
      return fail(err, 'That code is not right. Check it or ask for a new one.');
    }
  };

  const resetPassword: AuthContextType['resetPassword'] = async (email, code, newPassword) => {
    try {
      await apiClient.post('/auth/password/reset-confirm', { email: email.trim(), code: code.trim(), new_password: newPassword });
      return { success: true };
    } catch (err) {
      return fail(err, 'Could not change the password.');
    }
  };

  const updateProfile: AuthContextType['updateProfile'] = async (data) => {
    try {
      const r = await apiClient.patch('/me', data);
      setUser(r.data);
      return { success: true, user: r.data };
    } catch (err) {
      return fail(err, 'Could not save your profile.');
    }
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch {}
    setAccessToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoadingAuth,
        login,
        register,
        googleSignIn,
        requestOtp,
        verifyOtp,
        resetPassword,
        updateProfile,
        logout,
        refetchUser: loadMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
