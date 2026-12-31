import { tr } from '@/i18n';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMessageStore } from './message-store';

/** Rendered once at the application root: used for file-format warnings and errors. */
export function MessageDialog() {
  const message = useMessageStore((state) => state.message);
  const close = useMessageStore((state) => state.close);

  return (
    <Dialog
      open={message !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      {message ? (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{message.title}</DialogTitle>
            {message.description ? (
              <DialogDescription>{message.description}</DialogDescription>
            ) : null}
          </DialogHeader>
          {message.details && message.details.length > 0 ? (
            <ul className="max-h-56 space-y-1 overflow-auto rounded-lg bg-secondary p-3 text-xs text-muted-foreground">
              {message.details.map((detail) => (
                <li key={detail} className="break-words font-mono leading-relaxed">
                  {detail}
                </li>
              ))}
            </ul>
          ) : null}
          <DialogFooter>
            <Button onClick={close} autoFocus>
              {tr('Понятно')}
            </Button>
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  );
}
