import { create } from 'zustand';

export interface Toast { id: number; title: string; description?: string; kind: 'success' | 'error' | 'info' | 'celebrate'; }
interface ToastState { toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void }
let seq = 1;
export const useToast = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = seq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.kind === 'error' ? 6000 : 3500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
export const toast = {
  success: (title: string, description?: string) => useToast.getState().push({ title, description, kind: 'success' }),
  error: (title: string, description?: string) => useToast.getState().push({ title, description, kind: 'error' }),
  info: (title: string, description?: string) => useToast.getState().push({ title, description, kind: 'info' }),
  celebrate: (title: string, description?: string) => useToast.getState().push({ title, description, kind: 'celebrate' }),
};
