'use client';
import { create } from 'zustand';
import type { Alert } from '@/lib/types';

interface AlertsState {
  unread: number;
  latest: Alert[];
  setUnread: (n: number) => void;
  setLatest: (a: Alert[]) => void;
}

export const useAlerts = create<AlertsState>((set) => ({
  unread: 0,
  latest: [],
  setUnread: (n) => set({ unread: n }),
  setLatest: (a) => set({ latest: a }),
}));
