import type { ReactNode } from "react";

/**
 * The base JRPG menu window. Title sits in a hard-edged bar so nested windows
 * still read as separate panes without adding a second radius or shadow language.
 */
export function Window({
  title,
  right,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`win ${className}`}>
      {title ? (
        <header className="flex items-center justify-between gap-3 border-b-2 border-[#3d4d94] bg-[#0a0f33]/70 px-3 py-2">
          <h2 className="font-[family-name:var(--font-ui)] text-[13px] font-semibold tracking-[0.18em] text-gold">
            {title}
          </h2>
          {right}
        </header>
      ) : null}
      <div className={`p-3 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Cursor({ active }: { active: boolean }) {
  if (!active) return <span className="inline-block w-3" aria-hidden />;
  return (
    <span className="cursor-mark inline-block w-3 text-gold" aria-hidden>
      ▶
    </span>
  );
}
