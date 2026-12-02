/* SMART-Q — Button component.
   Civic button variant system. Every button performs an action or is disabled
   with a helpful explanation. No dead buttons. */

import { ButtonHTMLAttributes, forwardRef } from 'react';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  disabledReason?: string;
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-slate-800 text-white hover:bg-slate-700 focus-visible:ring-slate-800',
  secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:ring-slate-300',
  outline: 'border border-slate-300 bg-transparent text-slate-900 hover:bg-slate-50 focus-visible:ring-slate-300',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100 focus-visible:ring-slate-300',
  danger: 'bg-red-700 text-white hover:bg-red-600 focus-visible:ring-red-700',
  success: 'bg-slate-700 text-white hover:bg-slate-600 focus-visible:ring-slate-700',
};

const sizeClasses: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', isLoading = false, disabledReason, className, disabled, children, ...props }, ref) => {
    const isDisabled = disabled || isLoading;
    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={[
          'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed',
          `smartq-button smartq-button--${variant}`,
          variantClasses[variant],
          sizeClasses[size],
          className,
        ].filter(Boolean).join(' ')}
        {...props}
        aria-disabled={isDisabled || undefined}
        title={disabledReason && isDisabled ? disabledReason : undefined}
      >
        {isLoading ? (
          <>
            <span className="loading-spinner w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-[spin_1s_linear_infinite]" role="status" aria-hidden="true" />
            <span className="sr-only">Loading…</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);

Button.displayName = 'Button';
