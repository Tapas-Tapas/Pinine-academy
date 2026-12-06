'use client';

import { useEffect, useState } from 'react';
import apiClient, { listOf } from './apiClient';
import { Order } from '@/components/pa/orders';
import {
  ApiBook, ApiExam, ApiNotice, Book, Exam, Notice, SAMPLE_BOOKS, SAMPLE_NOTICES,
  fromApiBook, fromApiExam, fromApiNotice, sampleExams, samplePYQs,
} from './pinene';

export { errorMessage } from './apiClient';

/**
 * Fetch a list from the API. When `fallback` is given and the server can't be
 * reached, sample data is shown instead and `isSample` is true so the page can
 * say so. An empty list from the server stays empty.
 */
export function useList<T, R = any>(path: string | null, fallback: (() => T[]) | null, map?: (x: R) => T) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSample, setIsSample] = useState(false);
  const [error, setError] = useState<any>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    if (!path) {
      setItems([]);
      setIsSample(false);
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
        setIsSample(false);
        setError(null);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err);
        const offline = !err?.response || err.response.status >= 502;
        setItems(fallback && offline ? fallback() : []);
        setIsSample(!!fallback && offline);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick]);

  return { items, setItems, loading, isSample, error, reload: () => setTick((t) => t + 1) };
}

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? '?' + p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
};

/** Public store. */
export const useBooks = () => useList<Book, ApiBook>(`/books${qs({ page_size: 100 })}`, () => SAMPLE_BOOKS, fromApiBook);

/** Live mock tests that have not closed yet. */
export const useExams = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'live', page_size: 100 })}`, sampleExams, fromApiExam);

/** Every non-draft exam, including closed and published ones. */
export const useAllExams = () => useList<Exam, ApiExam>(`/exams${qs({ page_size: 100 })}`, sampleExams, fromApiExam);

/** Previous-year papers. */
export const usePYQs = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'pyq', page_size: 100 })}`, samplePYQs, fromApiExam);

/** Practice and chapter tests. */
export const usePractice = () => useList<Exam, ApiExam>(`/exams${qs({ tab: 'practice', page_size: 100 })}`, null, fromApiExam);

export const useNotices = (type?: string) =>
  useList<Notice, ApiNotice>(`/notices${qs({ type, page_size: 100 })}`, () => SAMPLE_NOTICES, fromApiNotice);

/** The signed-in student's own orders. */
export const useMyOrders = (enabled = true) => useList<Order>(enabled ? `/orders${qs({ page_size: 100 })}` : null, null);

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

export const useMyAttempts = (enabled = true) => useList<MyAttempt>(enabled ? '/me/attempts' : null, null);
export const useMyRegistrations = (enabled = true) => useList<MyRegistration>(enabled ? '/me/registrations' : null, null);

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
