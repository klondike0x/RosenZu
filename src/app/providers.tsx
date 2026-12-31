import { useEffect, type ReactNode } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { ConfirmProvider } from '@/components/confirm/confirm-provider';
import { MessageDialog } from '@/components/message/message-dialog';
import { Toaster } from '@/components/toast/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { applyTheme, useThemeStore } from './theme';

function ThemeSync() {
  const theme = useThemeStore((state) => state.theme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return null;
}

/** All application-level providers. `ReactFlowProvider` is global so the top bar can export. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={200} skipDelayDuration={300}>
      <ConfirmProvider>
        <ReactFlowProvider>
          <ThemeSync />
          {children}
        </ReactFlowProvider>
      </ConfirmProvider>
      <Toaster />
      <MessageDialog />
    </TooltipProvider>
  );
}
