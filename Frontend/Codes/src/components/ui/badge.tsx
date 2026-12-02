/* SMART-Q — Badge component.
   Status badges with colour that never relies on colour alone (text label
   included). Variants map to queue/counter statuses. */

import { HTMLAttributes, forwardRef } from 'react';

type Variant =
  | 'waiting'
  | 'called'
  | 'serving'
  | 'completed'
  | 'skipped'
  | 'cancelled'
  | 'available'
  | 'occupied'
  | 'offline'
  | 'info';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
}

const variantClasses: Record<Variant, string> = {
  waiting: 'bg-slate-100 text-slate-700 border border-slate-200',
  called: 'bg-slate-200 text-slate-800 border border-slate-300',
  serving: 'bg-slate-100 text-slate-800 border border-slate-300',
  completed: 'bg-slate-200 text-slate-800 border border-slate-300',
  skipped: 'bg-slate-100 text-slate-600 border border-slate-200',
  cancelled: 'bg-red-50 text-red-800 border border-red-100',
  available: 'bg-slate-50 text-slate-700 border border-slate-200',
  occupied: 'bg-slate-200 text-slate-800 border border-slate-300',
  offline: 'bg-slate-100 text-slate-600 border border-slate-200',
  info: 'bg-slate-100 text-slate-700 border border-slate-200',
};

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ variant = 'info', className, ...props }, ref) => (
    <span
      ref={ref}
      className={[
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium border',
        variantClasses[variant],
        className,
      ].filter(Boolean).join(' ')}
      {...props}
    />
  ),
);

Badge.displayName = 'Badge';
