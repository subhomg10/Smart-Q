import { useNavigate, useSearchParams } from 'react-router-dom';
import { SketchButton } from '@/components/ui/sketch-button';
import SmartQOrbitScene from '@/components/ui/smart-q-orbit-scene';

export default function CitizenEntry() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const destination = (mode: 'login' | 'new') => {
    const params = new URLSearchParams(searchParams);
    params.set('mode', mode);
    navigate(`/citizen/login?${params.toString()}`);
  };

  return (
    <main className="welcome-page welcome-page--immersive">
      <SmartQOrbitScene />
      <div className="welcome-page__veil" aria-hidden="true" />
      <header className="welcome-topbar welcome-topbar--overlay">
        <div className="welcome-brand">
          <span className="welcome-brand__seal" aria-hidden="true">SMC</span>
          <span className="welcome-brand__copy">
            <strong>Siliguri Municipal Corporation</strong>
            <small>Citizen Service Portal</small>
          </span>
        </div>
        <span className="welcome-topbar__project">SMART-Q <span>QUEUE MANAGEMENT</span></span>
      </header>

      <section className="welcome-content welcome-content--overlay" aria-labelledby="welcome-title">
        <h1 id="welcome-title" className="sr-only">Welcome to Smart-Q</h1>
        <p className="welcome-access-note">Digital access to municipal services</p>
        <div className="welcome-actions" aria-label="Choose how to continue">
          <SketchButton onClick={() => destination('login')} endIcon={<span aria-hidden="true">↗</span>}>
            Login
          </SketchButton>
          <SketchButton variant="outline" onClick={() => destination('new')} endIcon={<span aria-hidden="true">→</span>}>
            New visitor? Get started
          </SketchButton>
        </div>
      </section>

      <footer className="welcome-footer welcome-footer--overlay">
        <span>SMART-Q · Siliguri Municipal Corporation</span>
        <span>Less waiting. Clearer service.</span>
      </footer>
    </main>
  );
}
