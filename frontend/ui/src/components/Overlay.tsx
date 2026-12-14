"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn, FOCUS } from "../cn";

// Built on <dialog>.showModal(): focus is trapped, Esc closes, the page behind is inert.

function useModal(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onCancel = (e: Event) => { e.preventDefault(); onClose(); };
    el.addEventListener("cancel", onCancel);
    return () => el.removeEventListener("cancel", onCancel);
  }, [onClose]);
  return ref;
}

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons row at the bottom (e.g. Cancel + Delete). */
  footer?: ReactNode;
  className?: string;
}

/** Bottom sheet for phones: details, pickers, confirmations. Replaces window.confirm(). */
export function Sheet({ open, onClose, title, description, children, footer, className }: OverlayProps) {
  const ref = useModal(open, onClose);
  const titleId = useId();
  const descId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cn(
        "vm-sheet m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-sheet bg-card p-0 text-ink shadow-overlay",
        "sm:mx-auto sm:mb-6 sm:max-w-lg sm:rounded-sheet",
        className,
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line-strong/50 sm:hidden" />
        <Header titleId={titleId} descId={descId} title={title} description={description} onClose={onClose} />
        {children && <div className="overflow-y-auto px-5 pb-4">{children}</div>}
        {footer && (
          <div className="flex flex-wrap gap-2.5 border-t border-line px-5 pt-3" style={{ paddingBottom: "calc(0.75rem + var(--safe-bottom))" }}>
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}

/** Centred dialog (desktop-first moments, short decisions). */
export function Dialog({ open, onClose, title, description, children, footer, className }: OverlayProps) {
  const ref = useModal(open, onClose);
  const titleId = useId();
  const descId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cn("vm-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-sheet bg-card p-0 text-ink shadow-overlay", className)}
    >
      <Header titleId={titleId} descId={descId} title={title} description={description} onClose={onClose} />
      {children && <div className="px-5 pb-4">{children}</div>}
      {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t border-line px-5 py-3">{footer}</div>}
    </dialog>
  );
}

function Header({ titleId, descId, title, description, onClose }: {
  titleId: string; descId: string; title: ReactNode; description?: ReactNode; onClose: () => void;
}) {
  return (
    <div className="flex items-start gap-3 px-5 pb-3 pt-4">
      <div className="flex flex-1 flex-col gap-1">
        <h2 id={titleId} className="text-h3 font-semibold text-ink">{title}</h2>
        {description && <p id={descId} className="text-small text-ink-muted">{description}</p>}
      </div>
      <button type="button" aria-label="Close" onClick={onClose} className={cn("-mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-inset", FOCUS)}>
        <X aria-hidden className="size-5" />
      </button>
    </div>
  );
}
