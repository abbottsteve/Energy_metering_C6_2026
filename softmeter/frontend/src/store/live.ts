'use client';
import { useEffect } from 'react';
import { create } from 'zustand';
import { API_BASE } from '@/lib/api';
import type { LiveSnapshot } from '@/lib/types';

interface LiveState {
  snapshots: Record<number, LiveSnapshot>;
  connected: boolean;
  upsert: (s: LiveSnapshot) => void;
  setConnected: (v: boolean) => void;
  clear: () => void;
}

export const useLive = create<LiveState>((set) => ({
  snapshots: {},
  connected: false,
  upsert: (s) => set((st) => ({ snapshots: { ...st.snapshots, [s.meterId]: s } })),
  setConnected: (v) => set({ connected: v }),
  clear: () => set({ snapshots: {}, connected: false }),
}));

export function useLiveStream() {
  const upsert = useLive((s) => s.upsert);
  const setConnected = useLive((s) => s.setConnected);

  useEffect(() => {
    const es = new EventSource(`${API_BASE}/api/live-stream`);
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = () => {};
    es.addEventListener('telemetry', (e) => {
      try {
        upsert(JSON.parse((e as MessageEvent).data) as LiveSnapshot);
      } catch {
        /* ignore malformed frame */
      }
    });
    return () => {
      es.close();
      setConnected(false);
    };
  }, [upsert, setConnected]);
}
