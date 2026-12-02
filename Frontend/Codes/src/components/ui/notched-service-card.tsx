import { Link } from 'react-router-dom';
import type { CSSProperties } from 'react';

export interface NotchedServiceCardProps {
  to: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  badge?: string;
  tags?: string[];
  accent?: string;
  className?: string;
  surface?: string;
}

/**
 * Municipal-service adaptation of the supplied NotchedProjectCard.
 * The notched cover and arrow motif are retained, while the copy, palette,
 * illustrations and navigation are tailored to SMART-Q/SMC.
 */
export default function NotchedServiceCard({
  to,
  title,
  description,
  image,
  imageAlt,
  badge,
  tags = [],
  accent = '#225642',
  className = '',
  surface = 'var(--paper)',
}: NotchedServiceCardProps) {
  return (
    <Link
      to={to}
      className={`notched-service-card group ${className}`.trim()}
      style={{ '--notched-surface': surface, '--notched-accent': accent } as CSSProperties}
    >
      <div className="notched-service-card__cover">
        <img src={image} alt={imageAlt} loading="lazy" />
        <div className="notched-service-card__wash" aria-hidden="true" />
        {badge && <span className="notched-service-card__badge">{badge}</span>}
        <span className="notched-service-card__notch" aria-hidden="true" />
        <span className="notched-service-card__arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 17 17 7M7 7h10v10" />
          </svg>
        </span>
      </div>
      <div className="notched-service-card__body">
        <h2>{title}</h2>
        <p>{description}</p>
        {tags.length > 0 && (
          <ul aria-label="Department details">
            {tags.map((tag) => <li key={tag}>{tag}</li>)}
          </ul>
        )}
        <span className="notched-service-card__link">View department services <span aria-hidden="true">→</span></span>
      </div>
    </Link>
  );
}
