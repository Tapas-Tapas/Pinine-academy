'use client';

import { useEffect, useState } from 'react';
import apiClient, { listOf } from './apiClient';
import { Order } from '@/components/pa/orders';
import { ApiBook, ApiExam, ApiNotice, Book, Exam, Notice, fromApiBook, fromApiExam, fromApiNotice } from './pinene';

export { errorMessage } from './apiClient';

/**
 * Fetch a list from the API. If the request fails, the list is empty and
 * `error` is set, so the page can say what went wrong and offer `reload`.
 */
export function useList<T, R = any>(path: string | null, map?: (x: R) => T) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!path) {
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiClient
      .get(path)
      .then((res) => {
        if (!alive) return;
        const list = listOf<R>(res.data);
        setItems(map ? list.map(map) : (list as unknown as T[]));
        setError(null);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err);
        setItems([]);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick]);

  return { items, setItems, loading, error, reload: () => setTick((t) => t + 1) };
}

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? '?' + p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
};

/** Public store. */
export const useBooks = () => useList<Book, ApiBook>(`/books${qs({ page_size: 100 })}`, fromApiBook);

/** Live mock tests that have not closed yet. */
export const useExams = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'live', page_size: 100 })}`, fromApiExam);

/** Every non-draft exam, including closed and published ones. */
export const useAllExams = () => useList<Exam, ApiExam>(`/exams${qs({ page_size: 100 })}`, fromApiExam);

/** Previous-year papers. */
export const usePYQs = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'pyq', page_size: 100 })}`, fromApiExam);

/** Practice and chapter tests. */
export const usePractice = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'practice', page_size: 100 })}`, fromApiExam);

export const useNotices = (type?: string) =>
  useList<Notice, ApiNotice>(`/notices${qs({ type, page_size: 100 })}`, fromApiNotice);

/** The newest published notice an admin chose to show on the home page (it always has a poster). */
export const useHomeNotice = () => {
  const r = useList<Notice, ApiNotice>(`/notices${qs({ show_on_home: 'true', page_size: 1 })}`, fromApiNotice);
  return { notice: r.items[0], loading: r.loading };
};

/** Numbers for the home page band (only the ones that should show). */
export const useHomeStats = () => useList<{ key: string; value: string; label: string }>('/home-stats');

/** Sunday test toppers: the latest published week and a few before it. */
export function useWeeklyToppers() {
  const [data, setData] = useState<import('@/components/pa/toppers').WeeklyToppers>({ latest: null, previous: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiClient
      .get('/weekly-toppers')
      .then((res) => alive && (setData({ latest: res.data?.latest ?? null, previous: res.data?.previous ?? [] }), setError(null)))
      .catch((e) => alive && setError(e))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [tick]);
  return { ...data, loading, error, reload: () => setTick((t) => t + 1) };
}

/** The signed-in student's own orders. */
export const useMyOrders = (enabled = true) => useList<Order>(enabled ? `/orders${qs({ page_size: 100 })}` : null);

/* ---- Student exam history -------------------------------------------- */

export interface MyAttempt {
  attempt_id: number;
  exam_id: number;
  exam_title: string;
  exam_type: string;
  status: 'in_progress' | 'submitted' | 'auto_submitted' | 'graded';
  started_at: string;
  submitted_at: string | null;
  result_ready: boolean;
  score: number | null;
  max_score: number | null;
  accuracy: string | null;
  rank: number | null;
}

export interface MyRegistration {
  reg_code: string;
  exam_id: number;
  exam_title: string;
  opens_at: string | null;
  closes_at: string | null;
  name_on_result: string;
  medium: string;
  created_at: string;
}

export const useMyAttempts = (enabled = true) => useList<MyAttempt>(enabled ? '/me/attempts' : null);
export const useMyRegistrations = (enabled = true) => useList<MyRegistration>(enabled ? '/me/registrations' : null);

/* ---- Notifications ------------------------------------------------------ */

export interface AppNotification {
  id: number;
  kind: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

/** Polls every 60 s while `enabled` and the tab is visible (turn it off during an exam). */
export function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setUnread(0);
      return;
    }
    let alive = true;
    const load = () =>
      apiClient
        .get('/notifications')
        .then((r) => {
          if (!alive) return;
          setItems(r.data?.items || []);
          setUnread(r.data?.unread || 0);
        })
        .catch(() => {});
    load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 60_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [enabled]);

  const markAllRead = async () => {
    setUnread(0);
    setItems((xs) => xs.map((x) => ({ ...x, read_at: x.read_at || new Date().toISOString() })));
    await apiClient.post('/notifications/read-all').catch(() => {});
  };
  const markRead = async (id: number) => {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, read_at: x.read_at || new Date().toISOString() } : x)));
    setUnread((u) => Math.max(0, u - 1));
    await apiClient.post(`/notifications/${id}/read`).catch(() => {});
  };
  return { items, unread, markAllRead, markRead };
}
