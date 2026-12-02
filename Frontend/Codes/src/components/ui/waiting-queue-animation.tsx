import { useEffect, useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';

const WAITING_ANIMATION = '/animations/waiting-queue.webm';

export function WaitingQueueAnimation() {
  const { t } = usePreferences();
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return (
    <aside className="waiting-animation" aria-label={t('Waiting queue illustration')}>
      <div className="waiting-animation__art">
        <video
          className="waiting-animation__video"
          autoPlay={!reducedMotion}
          loop={!reducedMotion}
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
        >
          <source src={WAITING_ANIMATION} type="video/webm" />
        </video>
      </div>
      <div className="waiting-animation__copy">
        <span className="waiting-animation__eyebrow">{t('WHILE YOU WAIT')}</span>
        <p>{t('Your place in the queue is saved. This ticket will update as the queue moves.')}</p>
      </div>
    </aside>
  );
}

export default WaitingQueueAnimation;
