import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type SketchVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
type SketchSize = 'sm' | 'md' | 'lg';

export interface SketchButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SketchVariant;
  size?: SketchSize;
  loading?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
}

/**
 * SMART-Q adaptation of the supplied sketch-button concept.
 * The pasted example referenced utility files that were not included, so this
 * keeps the hand-drawn outline treatment with no missing runtime dependencies.
 */
export const SketchButton = forwardRef<HTMLButtonElement, SketchButtonProps>(
  ({ children, className = '', variant = 'primary', size = 'md', loading = false,
     startIcon, endIcon, disabled, type = 'button', ...props }, ref) => {
    const classes = [
      'sketch-button',
      `sketch-button--${variant}`,
      `sketch-button--${size}`,
      className,
    ].filter(Boolean).join(' ');

    return (
      <button
        ref={ref}
        type={type}
        className={classes}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        <svg className="sketch-button__outline" viewBox="0 0 220 64" preserveAspectRatio="none" aria-hidden="true">
          <path d="M9 8 C36 4 73 7 106 6 C145 5 179 7 210 9 C215 20 211 37 211 54 C177 58 143 55 110 57 C71 59 39 56 8 54 C5 39 7 22 9 8 Z" />
        </svg>
        {loading ? <span className="sketch-button__spinner" aria-hidden="true" /> : startIcon}
        <span className="sketch-button__label">{loading ? 'Please wait…' : children}</span>
        {!loading && endIcon}
      </button>
    );
  },
);

SketchButton.displayName = 'SketchButton';
export default SketchButton;
