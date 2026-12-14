"use client";

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { cn, FOCUS } from "../cn";

const CONTROL = cn(
  "w-full rounded-control border-[1.5px] bg-card px-3.5 text-body text-ink font-ui",
  "placeholder:text-ink-muted disabled:bg-inset disabled:text-ink-muted",
  FOCUS,
);

interface ShellProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Visually hide the label (it is still read out). Use sparingly. */
  hideLabel?: boolean;
  className?: string;
}

function useFieldIds(id?: string) {
  const auto = useId();
  const base = id ?? auto;
  return { id: base, hintId: `${base}-hint`, errorId: `${base}-error` };
}

function Shell({
  ids, label, hint, error, required, hideLabel, className, children,
}: ShellProps & { ids: ReturnType<typeof useFieldIds>; children: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={ids.id} className={cn("text-small font-semibold text-ink", hideLabel && "sr-only")}>
        {label}
        {required && <span className="text-danger" aria-hidden> *</span>}
      </label>
      {children}
      {hint && !error && <p id={ids.hintId} className="text-small text-ink-muted">{hint}</p>}
      {error && <p id={ids.errorId} className="text-small font-medium text-danger">{error}</p>}
    </div>
  );
}

function describedBy(ids: ReturnType<typeof useFieldIds>, hint?: ReactNode, error?: ReactNode, extra?: string) {
  return cn(error ? ids.errorId : hint ? ids.hintId : undefined, extra) || undefined;
}

export type TextFieldProps = ShellProps & Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  /** Numbers, IDs and readings render in the monospace number font. */
  numeric?: boolean;
  inputClassName?: string;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, required, hideLabel, className, inputClassName, numeric, id, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Shell ids={ids} label={label} hint={hint} error={error} required={required} hideLabel={hideLabel} className={className}>
      <input
        ref={ref}
        id={ids.id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error, rest["aria-describedby"])}
        className={cn(CONTROL, "h-12", numeric && "font-num", error ? "border-danger" : "border-line-strong", inputClassName)}
        {...rest}
      />
    </Shell>
  );
});

export type SelectFieldProps = ShellProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> & {
  selectClassName?: string;
};

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, hint, error, required, hideLabel, className, selectClassName, id, children, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Shell ids={ids} label={label} hint={hint} error={error} required={required} hideLabel={hideLabel} className={className}>
      <select
        ref={ref}
        id={ids.id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error, rest["aria-describedby"])}
        className={cn(CONTROL, "h-12 pr-9", error ? "border-danger" : "border-line-strong", selectClassName)}
        {...rest}
      >
        {children}
      </select>
    </Shell>
  );
});

export type TextareaFieldProps = ShellProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & {
  textareaClassName?: string;
};

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(function TextareaField(
  { label, hint, error, required, hideLabel, className, textareaClassName, id, rows = 4, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Shell ids={ids} label={label} hint={hint} error={error} required={required} hideLabel={hideLabel} className={className}>
      <textarea
        ref={ref}
        id={ids.id}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error, rest["aria-describedby"])}
        className={cn(CONTROL, "py-3 leading-6", error ? "border-danger" : "border-line-strong", textareaClassName)}
        {...rest}
      />
    </Shell>
  );
});

/** Summary shown at the top of a form after a failed submit; focus it so it is read out. */
export const ErrorSummary = forwardRef<HTMLDivElement, { errors: Array<{ id: string; message: string }>; title?: string }>(
  function ErrorSummary({ errors, title = "Please fix these before saving" }, ref) {
    if (!errors.length) return null;
    return (
      <div ref={ref} tabIndex={-1} role="alert" className={cn("rounded-card border-[1.5px] border-danger bg-danger-soft p-4", FOCUS)}>
        <p className="text-body font-semibold text-danger">{title}</p>
        <ul className="mt-2 list-disc pl-5 text-small text-ink">
          {errors.map((e) => (
            <li key={e.id}>
              <a href={`#${e.id}`} className="underline underline-offset-2">{e.message}</a>
            </li>
          ))}
        </ul>
      </div>
    );
  },
);
