'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const STORE = 'pa-scroll';

const here = () => location.pathname + location.search;

function readAll(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) || '{}');
  } catch {
    return {};
  }
}

/**
 * Site-wide scroll behaviour:
 * - a new page (link, button) opens at the top;
 * - Back and Forward return to where the visitor was on that page, waiting for the page's
 *   content to load first (the browser alone gives up while the list is still loading).
 * Positions are kept per address for this tab only.
 */
export function ScrollManager() {
  const pathname = usePathname();
  const cameBack = useRef(false);
  const restoring = useRef(false);
  const first = useRef(true);
  // Decided once per page: React may run the effect twice in development, and the second run
  // must not mistake a return visit for a new one.
  const decided = useRef<{ path: string; back: boolean } | null>(null);

  useEffect(() => {
    history.scrollRestoration = 'manual';
    let timer: ReturnType<typeof setTimeout>;
    // The latest position and the page it belongs to, noted as it happens: by the time Back
    // fires, the address already shows the page being returned to.
    let last = { url: here(), y: scrollY };
    const write = () => {
      clearTimeout(timer);
      const all = readAll();
      all[last.url] = Math.round(last.y);
      try {
        sessionStorage.setItem(STORE, JSON.stringify(all));
      } catch {
        /* storage full or blocked: scrolling still works, it just isn't remembered */
      }
    };
    const save = () => {
      if (restoring.current) return; // the page is still growing back to its old height
      last = { url: here(), y: scrollY };
      write();
    };
    const onScroll = () => {
      if (restoring.current) return;
      last = { url: here(), y: scrollY };
      clearTimeout(timer);
      timer = setTimeout(write, 120);
    };
    const onPop = () => {
      if (!restoring.current) write(); // the page being left
      cameBack.current = true;
    };
    // Leaving the site or reloading keeps the latest position too.
    const onHide = () => save();
    // Saved before Next.js changes the address, so the page being left keeps its position.
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('a[href]')) save();
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('popstate', onPop);
    addEventListener('pagehide', onHide);
    document.addEventListener('click', onClick, true);
    return () => {
      clearTimeout(timer);
      removeEventListener('scroll', onScroll);
      removeEventListener('popstate', onPop);
      removeEventListener('pagehide', onHide);
      document.removeEventListener('click', onClick, true);
    };
  }, []);

  useEffect(() => {
    // A reload also restores, like Back: the visitor expects to stay where they were.
    let back: boolean;
    if (decided.current?.path === pathname) {
      back = decided.current.back;
    } else {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      back = cameBack.current || (first.current && (nav?.type === 'reload' || nav?.type === 'back_forward'));
      decided.current = { path: pathname, back };
    }
    first.current = false;
    cameBack.current = false;
    if (location.hash) return; // links to a section scroll to it themselves

    if (!back) {
      scrollTo(0, 0);
      return;
    }

    const target = readAll()[here()] ?? 0;
    restoring.current = true;
    const root = document.documentElement;
    // While content above is still loading, the browser would shift the page to keep what is on
    // screen in place, which is not where the visitor was. Hold the saved position instead.
    root.style.overflowAnchor = 'none';
    let timer: ReturnType<typeof setTimeout>;
    let waited = 0;
    let heldFor = 0;
    let lastHeight = -1;
    const stop = () => {
      restoring.current = false;
      root.style.overflowAnchor = '';
      clearTimeout(timer);
      removeEventListener('wheel', stop);
      removeEventListener('touchstart', stop);
      removeEventListener('keydown', stop);
      removeEventListener('mousedown', stop);
    };
    // 1. Wait (up to about 3 s) until the page is tall enough. 2. Jump, then keep the position
    // until the page stops changing size (up to 2 s more). Any scroll by the visitor wins.
    const step = () => {
      const height = root.scrollHeight;
      const max = height - innerHeight;
      const tallEnough = max >= target - 2;
      if (tallEnough || waited > 3000) {
        if (Math.abs(scrollY - Math.min(target, max)) > 1) scrollTo(0, Math.min(target, Math.max(0, max)));
        heldFor = height === lastHeight ? heldFor + 50 : 0;
        if (heldFor >= 400 || waited > 5000) return stop();
      }
      lastHeight = height;
      waited += 50;
      timer = setTimeout(step, 50);
    };
    addEventListener('wheel', stop, { passive: true });
    addEventListener('touchstart', stop, { passive: true });
    addEventListener('keydown', stop);
    addEventListener('mousedown', stop);
    step();
    return stop;
  }, [pathname]);

  return null;
}
