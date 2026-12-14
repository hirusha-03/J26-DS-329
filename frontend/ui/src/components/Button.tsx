import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn, FOCUS } from "../cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "on-brand";
export type ButtonSize = "md" | "lg";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-brand-800 text-white hover:bg-brand-900 active:bg-brand-900",
  secondary: "bg-card text-brand-800 border-[1.5px] border-line-strong hover:bg-inset active:bg-inset",
  ghost: "bg-transparent text-brand-800 hover:bg-inset active:bg-inset",
  danger: "bg-danger text-white hover:brightness-95 active:brightness-90",
  "on-brand": "bg-white/12 text-white hover:bg-white/20 active:bg-white/25",
};
const SIZE: Record<ButtonSize, string> = {
  md: "min-h-11 px-4 text-body gap-2",   // 44px
  lg: "min-h-13 px-5 text-lead gap-2.5", // 52px (field primary actions)
};

/**
 * Class string for anything that should look like a button (use on <a> / Next <Link>).
 * Pressed state changes colour only, never size, so nothing jumps.
 */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center rounded-control font-semibold font-ui no-underline select-none",
    "transition-colors duration-(--dur-press)",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
    FOCUS,
    VARIANT[variant],
    SIZE[size],
    extra,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Shows a spinner, disables the button and announces "busy". */
  loading?: boolean;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", icon, loading, fullWidth, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, cn(fullWidth && "w-full", className))}
      {...rest}
    >
      {loading ? (
        <Loader2 aria-hidden className="size-5 shrink-0 motion-safe:animate-spin" />
      ) : (
        icon && <span aria-hidden className="flex shrink-0 [&>svg]:size-5">{icon}</span>
      )}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = "ghost", className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={buttonClass(variant, "md", cn("size-11 min-h-11 px-0", className))}
      {...rest}
    >
      <span aria-hidden className="flex [&>svg]:size-[22px]">{icon}</span>
    </button>
  );
});
