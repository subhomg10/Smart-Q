import type { CSSProperties } from 'react';
import { usePreferences } from '@/context/PreferencesContext';

export type QueueLineStatus = 'waiting' | 'called' | 'serving' | 'completed' | 'cancelled' | 'skipped';

export interface QueueLineProps {
  ticketNumber: string;
  peopleAhead: number;
  position?: number | null;
  estimatedWaitMinutes: number | null;
  counterLabel?: string | null;
  status: QueueLineStatus;
  className?: string;
}

function formatWait(value: number | null, t: (message: string) => string) {
  if (value === null || !Number.isFinite(value)) return t('Not available');
  if (value <= 0) return t('Your turn is approaching');
  return `${t('About')} ${Math.ceil(value)} ${t('min')}`;
}

/** Visual queue position summary. The API/mock adapter remains authoritative. */
export function QueueLine({ ticketNumber, peopleAhead, position, estimatedWaitMinutes, counterLabel, status, className = '' }: QueueLineProps) {
  const { t } = usePreferences();
  const statusLabels: Record<QueueLineStatus, string> = {
    waiting: t('Waiting in queue'),
    called: t('Please proceed'),
    serving: t('Service in progress'),
    completed: t('Completed'),
    cancelled: t('Queue left'),
    skipped: t('Skipped'),
  };
  const waiting = status === 'waiting';
  const safeAhead = Math.max(0, Math.floor(Number.isFinite(peopleAhead) ? peopleAhead : 0));
  const visiblePeople = Math.min(safeAhead, 4);
  const hiddenPeople = Math.max(0, safeAhead - visiblePeople);
  const progress = waiting ? Math.max(12, 82 / Math.max(1, safeAhead + 1)) : 100;

  return (
    <section className={`queue-line ${className}`.trim()} aria-label={`${t('Ticket')} ${ticketNumber}. ${statusLabels[status]}. ${safeAhead} ${t('people ahead')}.`}>
      <div className="queue-line__header">
        <div className="queue-line__ticket-block">
          <span className="queue-line__eyebrow">{t('YOUR TOKEN')}</span>
          <strong className="queue-line__ticket">{ticketNumber}</strong>
        </div>
        <span className={`queue-line__status queue-line__status--${status}`}>
          <span className="queue-line__status-dot" aria-hidden="true" />{statusLabels[status]}
        </span>
      </div>
      <div className="queue-line__track-wrap">
        <div className="queue-line__track-labels">
          <span>{t('Queue ahead')}</span>
          <span>{waiting ? (safeAhead === 0 ? t('You are next') : `${safeAhead} ${t(safeAhead === 1 ? 'person ahead' : 'people ahead')}`) : statusLabels[status]}</span>
        </div>
        <div className="queue-line__track" style={{ '--queue-progress': `${progress}%` } as CSSProperties}>
          <span className="queue-line__track-fill" aria-hidden="true" />
          <span className="queue-line__people" aria-hidden="true">
            {Array.from({ length: visiblePeople }, (_, index) => <span className="queue-line__person" key={index} />)}
            {hiddenPeople > 0 && <span className="queue-line__more">+{hiddenPeople}</span>}
          </span>
          <span className={`queue-line__you ${!waiting ? 'queue-line__you--active' : ''}`}>{t('YOU')}</span>
        </div>
      </div>
      <div className={`queue-line__details ${position != null ? 'queue-line__details--three' : ''}`}>
        {position != null && <div><span className="queue-line__detail-label">{t('Queue position')}</span><strong>{position}</strong></div>}
        <div><span className="queue-line__detail-label">{t('Estimated wait')}</span><strong>{waiting ? formatWait(estimatedWaitMinutes, t) : status === 'called' || status === 'serving' ? t('Proceed to counter') : '—'}</strong></div>
        <div><span className="queue-line__detail-label">{t('Counter')}</span><strong>{counterLabel || (status === 'called' || status === 'serving' ? t('Assigned shortly') : t('Not assigned'))}</strong></div>
      </div>
    </section>
  );
}

export default QueueLine;
