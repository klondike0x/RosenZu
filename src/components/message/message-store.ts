import { create } from 'zustand';

export interface MessageDialogState {
  title: string;
  description?: string;
  details?: string[];
}

interface MessageStore {
  message: MessageDialogState | null;
  open(message: MessageDialogState): void;
  close(): void;
}

export const useMessageStore = create<MessageStore>()((set) => ({
  message: null,
  open: (message) => set({ message }),
  close: () => set({ message: null }),
}));

/** Shows a modal message that stays open until the user closes it. */
export function showMessage(message: MessageDialogState): void {
  useMessageStore.getState().open(message);
}
