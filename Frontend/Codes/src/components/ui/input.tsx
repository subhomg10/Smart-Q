/* SMART-Q — Input & Label components. Accessible form controls with labels. */

import { forwardRef, InputHTMLAttributes, HTMLAttributes } from 'react';

type InputProps = InputHTMLAttributes<HTMLInputElement>;
export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={[
        'flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm',
        'placeholder:text-slate-400',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:border-slate-500',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-slate-50',
        className,
      ].filter(Boolean).join(' ')}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

interface LabelProps extends HTMLAttributes<HTMLLabelElement> {
  htmlFor?: string;
}
export const Label = forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, htmlFor, ...props }, ref) => (
    <label ref={ref} htmlFor={htmlFor} className={['block text-sm font-medium text-slate-700 mb-1.5', className].filter(Boolean).join(' ')} {...props} />
  ),
);
Label.displayName = 'Label';
