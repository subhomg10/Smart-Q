/* Citizen entry flow. Google is a visual-only prototype button; visitor access is active. */

import { useCallback, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { usePreferences } from '@/context/PreferencesContext';
import { Alert } from '@/components/ui/alert';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { errorMessage } from '@/lib/errors';

type EntryAction = 'guest' | null;

export default function CitizenLogin() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { identity } = useApp();
  const { t } = usePreferences();
  const [activeAction, setActiveAction] = useState<EntryAction>(null);
  const [error, setError] = useState<string | null>(null);

  const navigateToServices = useCallback(() => {
    const params = new URLSearchParams();
    const location = searchParams.get('location');
    const service = searchParams.get('service');
    if (location) params.set('location', location);
    if (service) params.set('service', service);
    navigate(`/citizen/services${params.toString() ? `?${params.toString()}` : ''}`);
  }, [navigate, searchParams]);

  const continueAsVisitor = async () => {
    setError(null);
    setActiveAction('guest');
    try {
      await identity.signIn(true);
      navigateToServices();
    } catch (reason) {
      setError(errorMessage(reason, t('Unable to continue. Please try again.')));
    } finally {
      setActiveAction(null);
    }
  };

  return (
    <main className="citizen-login-page">
      <div className="citizen-login-shell">
        <header className="citizen-login-brand-row">
          <Link to="/" className="citizen-login-brand" aria-label="SMART-Q home">
            <span className="citizen-login-brand__mark"><img src="/smart-q-logo.webp" alt="" /></span>
            <span className="citizen-login-brand__text">
              <strong>SMART-Q</strong>
              <small>Siliguri Municipal Corporation</small>
            </span>
          </Link>
          <span className="citizen-login-top-label">{t('CITIZEN PORTAL')}</span>
        </header>

        <section className="citizen-login-card" aria-labelledby="citizen-login-title">
          <div className="citizen-login-card__eyebrow">{t('WELCOME TO YOUR CITY SERVICES')}</div>
          <h1 id="citizen-login-title">{t('Welcome to')} Smart-Q</h1>
          <p className="citizen-login-card__intro">
            {t('The Google button is shown for the prototype presentation only. Continue as a visitor to explore municipal services and join a queue.')}
          </p>

          {error && <Alert variant="error" className="mb-5">{error}</Alert>}

          <div className="citizen-login-actions">
            <GoogleSignInButton disabled={activeAction !== null} />

            <div className="citizen-login-divider" aria-hidden="true"><span>{t('OR')}</span></div>

            <button
              type="button"
              className="citizen-login-option citizen-login-option--guest"
              onClick={() => void continueAsVisitor()}
              disabled={activeAction !== null}
            >
              <span className="citizen-login-option__guest-icon" aria-hidden="true">↗</span>
              <span>{activeAction === 'guest' ? t('Continuing…') : t('Continue as visitor')}</span>
              <span className="citizen-login-option__spacer" />
              {activeAction === 'guest' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
          <p className="citizen-login-card__note">
            <span className="citizen-login-card__note-dot" aria-hidden="true" />
            <span id="google-signin-prototype-note">{t('Google sign-in is a visual-only prototype button and is not connected. Continue as a visitor to use the citizen portal.')}</span>
          </p>
        </section>

        <footer className="citizen-login-footer">
          <span>SMART-Q · Siliguri Municipal Corporation</span>
          <span>{t('Less waiting. Clearer service.')}</span>
        </footer>
      </div>
    </main>
  );
}
