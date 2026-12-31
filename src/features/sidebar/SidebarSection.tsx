import type { ReactNode } from 'react';

/** Caption of a sidebar block: small uppercase title, optional counter and an action button. */
export function SidebarSection({
  title,
  titleAction,
  count,
  action,
  children,
}: {
  title: string;
  /** Rendered right after the title, for example the collapse chevron of the reference panel. */
  titleAction?: ReactNode;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="px-2 pt-3">
      <header className="flex h-7 items-center gap-1.5 px-1">
        <h2 className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {title}
        </h2>
        {titleAction}
        <div className="ml-auto flex items-center gap-1">
          {typeof count === 'number' ? (
            <span className="rounded-full bg-secondary px-1.5 text-[10px] font-medium tabular-nums leading-4 text-muted-foreground">
              {count}
            </span>
          ) : null}
          {action}
        </div>
      </header>
      {children}
    </section>
  );
}
