import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { get } from './api';

/**
 * Live connection to the server (server-sent events on /api/admin/events).
 * New inquiries, inquiry changes made by colleagues and content publishes arrive here
 * without reloading. Components subscribe with `useLiveEvent`.
 */

type Listener = (data: Record<string, unknown>) => void;

interface LiveValue {
  connected: boolean;
  unread: number;
  setUnread: (n: number) => void;
  on: (event: string, fn: Listener) => () => void;
}

const LiveContext = createContext<LiveValue | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const listeners = useRef(new Map<string, Set<Listener>>());

  useEffect(() => {
    const refreshUnread = () =>
      get<{ unread: number }>('/admin/inquiries?status=new')
        .then((d) => setUnread(d.unread))
        .catch(() => undefined);
    void refreshUnread();

    let source: EventSource | null = null;
    let retry = 0;
    let watchdog = 0;
    let pollTimer = 0;
    let closed = false;
    const emit = (event: string, data: Record<string, unknown>) => {
      if (event !== 'content') void refreshUnread();
      listeners.current.get(event)?.forEach((fn) => fn(data));
    };
    const parse = (raw: string): Record<string, unknown> => {
      try {
        return JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return {};
      }
    };

    // Fallback when the stream never opens (some proxies, e.g. Cloudflare quick tunnels, hold
    // server-sent events back): ask the server for missed events every few seconds instead.
    // The cursor is taken at page load, so events during the watchdog wait are not lost.
    let cursor: number | null = null;
    get<{ last: number }>('/admin/changes')
      .then((res) => {
        cursor ??= res.last;
      })
      .catch(() => undefined);
    const startPolling = async () => {
      source?.close();
      source = null;
      const tick = async () => {
        try {
          const res = await get<{ last: number; events: { event: string; data: Record<string, unknown> }[]; reset: boolean }>(
            cursor === null ? '/admin/changes' : `/admin/changes?after=${cursor}`,
          );
          setConnected(true);
          if (cursor !== null) {
            if (res.reset) emit('content', {});
            for (const e of res.events) emit(e.event, e.data ?? {});
          }
          cursor = res.last;
        } catch {
          setConnected(false);
        }
        if (!closed) pollTimer = window.setTimeout(() => void tick(), 5000);
      };
      void refreshUnread();
      await tick();
    };

    const connect = () => {
      source = new EventSource('/api/admin/events');
      watchdog = window.setTimeout(() => void startPolling(), 5000);
      source.addEventListener('ready', () => {
        window.clearTimeout(watchdog);
        setConnected(true);
        void refreshUnread();
      });
      for (const event of ['inquiry', 'inquiry-updated', 'content']) {
        source.addEventListener(event, (e) => emit(event, parse((e as MessageEvent<string>).data)));
      }
      source.onerror = () => {
        window.clearTimeout(watchdog);
        setConnected(false);
        source?.close();
        if (!closed) retry = window.setTimeout(connect, 4000);
      };
    };
    connect();
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearTimeout(watchdog);
      window.clearTimeout(pollTimer);
      source?.close();
    };
  }, []);

  const on = useCallback((event: string, fn: Listener) => {
    const set = listeners.current.get(event) ?? new Set<Listener>();
    set.add(fn);
    listeners.current.set(event, set);
    return () => {
      set.delete(fn);
    };
  }, []);

  const value = useMemo<LiveValue>(() => ({ connected, unread, setUnread, on }), [connected, unread, on]);

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive(): LiveValue {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLive must be used inside <LiveProvider>');
  return ctx;
}

/** Runs `fn` whenever the server announces `event`. */
export function useLiveEvent(event: string, fn: Listener) {
  const { on } = useLive();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => on(event, (data) => ref.current(data)), [on, event]);
}
