import { cn } from "@/lib/utils";

const CORNERS = ["-top-px -left-px border-t border-l", "-top-px -right-px border-t border-r", "-bottom-px -left-px border-b border-l", "-bottom-px -right-px border-b border-r"];

export function Panel({ id, title, aside, className, children }: {
  id: string;
  title: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section data-spot aria-label={title} className={cn("flex min-w-0 flex-col border bg-card", className)}>
      {CORNERS.map((c) => (
        <span key={c} aria-hidden className={`pointer-events-none absolute size-2 border-(--mark) ${c}`} />
      ))}
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-3 py-1">
        <h2 className="eyebrow"><span className="text-danger">{id}</span> / {title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}
