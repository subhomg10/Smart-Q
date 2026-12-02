/* SMART-Q — Spinner & Alert feedback components. */

import { forwardRef, HTMLAttributes } from 'react';

interface SpinnerProps extends HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg';
}
export const Spinner = forwardRef<HTMLDivElement, SpinnerProps>(
  ({ size = 'md', className, ...props }, ref) => {
    const sizeClass = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }[size];
    return (
      <div
        ref={ref}
        className={['flex', sizeClass, 'border-2 border-current border-t-transparent rounded-full animate-[spin_1s_linear_infinite]', className].filter(Boolean).join(' ')}
        role="status"
        aria-label="Loading"
        {...props}
      />
    );
  },
);
Spinner.displayName = 'Spinner';

interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'info' | 'success' | 'warning' | 'error';
}
export const Alert = forwardRef<HTMLDivElement, AlertProps>(
  ({ variant = 'info', className, title, ...props }, ref) => {
    const classes = {
      info: 'bg-slate-50 border-slate-200 text-slate-700',
      success: 'bg-slate-100 border-slate-200 text-slate-800',
      warning: 'bg-amber-50 border-amber-100 text-amber-800',
      error: 'bg-red-50 border-red-100 text-red-800',
    } as Record<string, string>;
    return (
      <div
        ref={ref}
        role="alert"
        className={['rounded-lg border px-4 py-3 text-sm flex items-start gap-3', classes[variant], className].filter(Boolean).join(' ')}
        {...props}
      >
        {title && <strong className="leading-tight">{title}</strong>}
      </div>
    );
  },
);
Alert.displayName = 'Alert';
