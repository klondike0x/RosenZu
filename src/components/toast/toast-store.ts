import { create } from 'zustand';

export type ToastVariant = 'info' | 'success' | 'error';

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastStore {
  toasts: ToastItem[];
  push(toast: Omit<ToastItem, 'id'>): number;
  dismiss(id: number): void;
}

let nextId = 1;

export const useToastStore = create<ToastStore>()((set) => ({
  toasts: [],
  push: (toast) => {
    const id = nextId++;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    return id;
  },
  dismiss: (id) => {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
}));

function show(title: string, variant: ToastVariant, description?: string): void {
  useToastStore.getState().push({ title, variant, description });
}

/** Imperative toast helpers, usable from hooks and non-React modules. */
export const toast = {
  info: (title: string, description?: string) => show(title, 'info', description),
  success: (title: string, description?: string) => show(title, 'success', description),
  error: (title: string, description?: string) => show(title, 'error', description),
};
