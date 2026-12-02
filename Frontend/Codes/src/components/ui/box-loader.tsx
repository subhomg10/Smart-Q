export interface BoxLoaderProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** Four-cube SMART-Q loader adapted from the supplied box-loader reference. */
export default function BoxLoader({
  label = 'Loading SMART-Q',
  size = 'md',
  className = '',
}: BoxLoaderProps) {
  return (
    <div className={`box-loader box-loader--${size} ${className}`.trim()} role="status" aria-live="polite">
      <span className="box-loader__visual" aria-hidden="true">
        <span className="boxes">
          {[1, 2, 3, 4].map((number) => (
            <span className={`box box-${number}`} key={number}>
              <span className="face face-front" />
              <span className="face face-right" />
              <span className="face face-top" />
              <span className="face face-back" />
            </span>
          ))}
        </span>
      </span>
      <span className="box-loader__label">{label}</span>
    </div>
  );
}
