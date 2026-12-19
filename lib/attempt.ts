'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient, { errorCode, errorMessage } from './apiClient';

/* ------------------------------------------------------------------ */
/* Types from the API                                                    */
/* ------------------------------------------------------------------ */

export interface PaperQuestion {
  id: number;
  number: number;
  subject: string;
  topic: string;
  qtype: 'mcq' | 'numerical';
  text: string;
  image_url: string;
  options: { id: string; text: string }[];
  marks: number;
  negative_marks: number;
}

export interface SavedAnswer {
  response: string;
  marked_review: boolean;
  visited: boolean;
  seq: number;
}

export type QState = 'notVisited' | 'notAnswered' | 'answered' | 'marked' | 'markedAnswered';

export function qState(a?: SavedAnswer): QState {
  if (!a || !a.visited) return 'notVisited';
  if (a.marked_review) return a.response ? 'markedAnswered' : 'marked';
  return a.response ? 'answered' : 'notAnswered';
}

export type Phase = 'idle' | 'starting' | 'running' | 'other_device' | 'submitting' | 'submitted' | 'error';

export type Violation = 'tab_switches' | 'screenshot_attempts';
type Counts = Record<Violation, number>;
export interface Warning {
  kind: Violation;
  count: number;
  limit: number;
}

interface Local {
  answers: Record<number, SavedAnswer>;
  pending: number[];
  seq: number;
  counts?: Counts;
}

const storeKey = (attemptId: number) => `pa_attempt_${attemptId}`;
const SAVE_DELAY = 700;
const HEARTBEAT_MS = 30_000;

function readLocal(attemptId: number): Local | null {
  try {
    const raw = localStorage.getItem(storeKey(attemptId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * One exam attempt against the server.
 *
 * - Every change is kept on this device first (localStorage), then sent in batches.
 *   Each change carries a sequence number that only goes up; the server keeps the newest,
 *   so a late retry never overwrites a newer answer.
 * - The clock counts down to the server's deadline, corrected by the server's time,
 *   not the device clock.
 * - Starting on a second device takes over; this device is told to stop (phase "other_device").
 */
export function useExamSession(examId: string) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<PaperQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, SavedAnswer>>({});
  const [deadline, setDeadline] = useState<number>(0);
  const [offset, setOffset] = useState(0); // server time minus device time, ms
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);

  const local = useRef<Local>({ answers: {}, pending: [], seq: 0 });
  const token = useRef('');
  const attemptRef = useRef<number | null>(null);
  const inflight = useRef(false);
  const saveTimer = useRef<number | null>(null);
  const retryDelay = useRef(2000);
  const counts = useRef<Counts>({ tab_switches: 0, screenshot_attempts: 0 });
  const limit = useRef(2);
  const [warning, setWarning] = useState<Warning | null>(null);
  const [endReason, setEndReason] = useState('');
  const [away, setAway] = useState(false);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;

  const persist = () => {
    const id = attemptRef.current;
    if (!id) return;
    try {
      localStorage.setItem(storeKey(id), JSON.stringify({ ...local.current, counts: counts.current }));
    } catch {}
    setPendingCount(local.current.pending.length);
  };

  const headers = () => ({ 'X-Attempt-Token': token.current });

  /** Server said the attempt can't take answers any more. */
  const handleStop = useCallback((err: any) => {
    const code = errorCode(err);
    if (code === 'other_device') {
      setPhase('other_device');
      return true;
    }
    if (code === 'time_over' || code === 'submitted') {
      setPhase('submitted');
      return true;
    }
    if (code === 'no_access') {
      // The admin stopped this student's exam access: the test stops here.
      setError(errorMessage(err));
      setPhase('error');
      return true;
    }
    return false;
  }, []);

  const syncClock = (serverTime: string, dl?: string) => {
    setOffset(new Date(serverTime).getTime() - Date.now());
    if (dl) setDeadline(new Date(dl).getTime());
  };

  const flush = useCallback(async (): Promise<boolean> => {
    const id = attemptRef.current;
    if (!id || inflight.current) return false;
    if (!local.current.pending.length) return true;
    if (phaseRef.current === 'other_device' || phaseRef.current === 'submitted') return false;
    inflight.current = true;
    const batch = local.current.pending.slice(0, 250).map((qid) => ({ question_id: qid, ...local.current.answers[qid] }));
    try {
      const r = await apiClient.put(`/attempts/${id}/answers`, { answers: batch }, { headers: headers(), timeout: 15000 });
      // Keep anything changed while this save was in flight.
      const sent = new Map(batch.map((b) => [b.question_id, b.seq]));
      local.current.pending = local.current.pending.filter((qid) => local.current.answers[qid].seq !== sent.get(qid));
      persist();
      syncClock(r.data.server_time, r.data.deadline);
      setOnline(true);
      retryDelay.current = 2000;
      return local.current.pending.length === 0;
    } catch (err: any) {
      if (handleStop(err)) return false;
      if (!err?.response || err.response.status >= 500 || err.response.status === 429) {
        setOnline(false);
        const wait = retryDelay.current;
        retryDelay.current = Math.min(wait * 2, 30_000);
        window.setTimeout(() => flush(), wait);
      } else {
        // A refused answer (e.g. not one of the options). Drop it so the rest can save.
        setError(errorMessage(err));
        local.current.pending = local.current.pending.filter((qid) => !batch.some((b) => b.question_id === qid));
        persist();
      }
      return false;
    } finally {
      inflight.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleStop]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => flush(), SAVE_DELAY);
  }, [flush]);

  /** Start, or resume. On a second device this takes the attempt over. */
  const start = useCallback(async () => {
    setPhase('starting');
    setError('');
    try {
      const r = await apiClient.post(`/exams/${examId}/start`);
      const d = r.data;
      token.current = d.session_token;
      attemptRef.current = d.attempt_id;
      setAttemptId(d.attempt_id);
      setQuestions(d.questions);
      syncClock(d.server_time, d.deadline);

      // Merge the server's saved answers with anything this device still has to send.
      const merged: Record<number, SavedAnswer> = {};
      let seq = 0;
      for (const a of d.answers as ({ question_id: number } & SavedAnswer)[]) {
        merged[a.question_id] = { response: a.response || '', marked_review: a.marked_review, visited: a.visited, seq: a.seq };
        seq = Math.max(seq, a.seq);
      }
      const mine = readLocal(d.attempt_id);
      const pending: number[] = [];
      if (mine) {
        for (const qid of mine.pending || []) {
          const a = mine.answers[qid];
          if (a && (!merged[qid] || merged[qid].seq < a.seq)) {
            merged[qid] = a;
            pending.push(qid);
          }
        }
        seq = Math.max(seq, mine.seq || 0);
      }
      local.current = { answers: merged, pending, seq };
      // The server's counts win over this device's, except where this device saw more (a report still unsent).
      const p = d.proctoring || {};
      limit.current = p.limit ?? 2;
      counts.current = {
        tab_switches: Math.max(p.tab_switches || 0, mine?.counts?.tab_switches || 0),
        screenshot_attempts: Math.max(p.screenshot_attempts || 0, mine?.counts?.screenshot_attempts || 0),
      };
      setAnswers({ ...merged });
      persist();
      setPhase('running');
      if (pending.length) flush();
    } catch (err) {
      if (errorCode(err) === 'time_over' || errorCode(err) === 'already_attempted') {
        setPhase('submitted');
        setError(errorMessage(err));
        return;
      }
      setPhase('error');
      setError(errorMessage(err, 'Could not open the test.'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId, flush]);

  /** Change one question's answer state. Saved on this device at once, sent shortly after. */
  const update = useCallback(
    (qid: number, patch: Partial<Omit<SavedAnswer, 'seq'>>) => {
      if (phaseRef.current !== 'running') return;
      const prev = local.current.answers[qid] || { response: '', marked_review: false, visited: false, seq: 0 };
      const next = { ...prev, ...patch };
      if (next.response === prev.response && next.marked_review === prev.marked_review && next.visited === prev.visited) return;
      local.current.seq += 1;
      next.seq = local.current.seq;
      local.current.answers = { ...local.current.answers, [qid]: next };
      if (!local.current.pending.includes(qid)) local.current.pending.push(qid);
      persist();
      setAnswers(local.current.answers);
      scheduleSave();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheduleSave],
  );

  /** Send what's left, then submit. Safe to call twice (the server ignores a second submit). */
  const submit = useCallback(async (): Promise<boolean> => {
    const id = attemptRef.current;
    if (!id) return false;
    setPhase('submitting');
    for (let i = 0; i < 4 && local.current.pending.length; i++) {
      const ok = await flush();
      if (ok) break;
      if (phaseRef.current === 'other_device' || phaseRef.current === 'submitted') break;
      await new Promise((r) => setTimeout(r, 800));
    }
    if (phaseRef.current === 'other_device') return false;
    try {
      await apiClient.post(`/attempts/${id}/submit`, {}, { headers: headers() });
      try {
        localStorage.removeItem(storeKey(id));
      } catch {}
      setPhase('submitted');
      return true;
    } catch (err) {
      if (handleStop(err)) return phaseRef.current === 'submitted';
      setPhase('running');
      setError(
        !(err as any)?.response
          ? 'You are offline. Your answers are safe on this device. Reconnect and submit again.'
          : errorMessage(err, 'Could not submit. Try again.'),
      );
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush, handleStop]);

  /** The server ended the attempt (too many warnings): stop here and show why. */
  const endedByServer = (data: any) => {
    if (!data || !data.status || data.status === 'in_progress') return false;
    setEndReason(data.end_reason || '');
    try {
      if (attemptRef.current) localStorage.removeItem(storeKey(attemptRef.current));
    } catch {}
    setPhase('submitted');
    return true;
  };

  /** A rule was broken (left the screen, tried a screenshot). Totals go to the server, which decides. */
  const report = useCallback(async (kind: Violation) => {
    const id = attemptRef.current;
    if (!id || phaseRef.current !== 'running') return;
    counts.current = { ...counts.current, [kind]: counts.current[kind] + 1 };
    persist();
    const count = counts.current[kind];
    if (count <= limit.current) setWarning({ kind, count, limit: limit.current });
    try {
      const r = await apiClient.post(`/attempts/${id}/violation`, counts.current, { headers: headers(), timeout: 10000 });
      endedByServer(r.data);
    } catch (err) {
      if (handleStop(err)) return;
      // Offline: the heartbeat repeats the totals. Past the limit, submit anyway.
      if (count > limit.current) submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleStop]);

  // Heartbeat: keeps the clock honest, notices another device taking over, and repeats the totals.
  useEffect(() => {
    if (phase !== 'running' || !attemptId) return;
    const beat = async () => {
      try {
        const r = await apiClient.post(`/attempts/${attemptId}/heartbeat`, counts.current, { headers: headers(), timeout: 10000 });
        if (endedByServer(r.data)) return;
        syncClock(r.data.server_time, r.data.deadline);
        setOnline(true);
        if (local.current.pending.length) flush();
      } catch (err: any) {
        if (!handleStop(err) && !err?.response) setOnline(false);
      }
    };
    const t = window.setInterval(beat, HEARTBEAT_MS);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, attemptId]);

  // Proctoring while the test runs: leaving the screen (another tab, app or window, or a snipping
  // tool taking focus) is one event until the student is back; screenshot keys are another.
  useEffect(() => {
    if (phase !== 'running') return;
    let isAway = false;
    let lastShot = 0;
    const leave = () => {
      if (isAway) return;
      isAway = true;
      setAway(true);
      flush();
      report('tab_switches');
    };
    const back = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) {
        isAway = false;
        setAway(false);
      }
    };
    const onVis = () => (document.visibilityState === 'hidden' ? leave() : back());
    const shot = (e: KeyboardEvent) => {
      e.preventDefault();
      navigator.clipboard?.writeText('').catch(() => {}); // drop the captured image where the browser allows
      if (Date.now() - lastShot < 1500) return; // keydown + keyup of one press
      lastShot = Date.now();
      report('screenshot_attempts');
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'printscreen' || (e.shiftKey && (e.metaKey || e.ctrlKey) && ['3', '4', '5', '6', 's'].includes(k))) return shot(e);
      // Copy, cut, paste, select all, print, save, view source.
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'v', 'a', 'p', 's', 'u', 'insert'].includes(k)) e.preventDefault();
      if (e.shiftKey && k === 'insert') e.preventDefault();
    };
    const block = (e: Event) => e.preventDefault();
    const noSelect = (e: Event) => {
      if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
    };
    const blocked = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop'] as const;
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keyup', onKey, true);
    document.addEventListener('selectstart', noSelect);
    blocked.forEach((t) => document.addEventListener(t, block, true));
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('keyup', onKey, true);
      document.removeEventListener('selectstart', noSelect);
      blocked.forEach((t) => document.removeEventListener(t, block, true));
    };
  }, [phase, flush, report]);

  // Save when coming back online or when the page hides.
  useEffect(() => {
    if (phase !== 'running') return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    const onOnline = () => {
      setOnline(true);
      retryDelay.current = 2000;
      flush();
    };
    const onOffline = () => setOnline(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [phase, flush]);

  return {
    phase,
    error,
    clearError: () => setError(''),
    attemptId,
    questions,
    answers,
    /** Milliseconds left, by the server's clock. */
    remainingMs: (now: number) => (deadline ? Math.max(0, deadline - (now + offset)) : 0),
    online,
    pendingCount,
    /** Shown after a rule is broken, until the student dismisses it. */
    warning,
    dismissWarning: () => setWarning(null),
    /** Why the server ended the attempt early ('tab_switch' or 'screenshot'), if it did. */
    endReason,
    /** True while the student is away from the exam screen: the paper is hidden. */
    away,
    start,
    update,
    submit,
  };
}
