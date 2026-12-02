/* SMART-Q — operator sign-in. The identity adapter selects mock or FastAPI authentication. */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { errorMessage } from '@/lib/errors';
import { Input, Label } from '@/components/ui/input';
import LanyardBadge from '@/components/ui/lanyard-badge';

export default function OperatorLogin() {
  const navigate = useNavigate();
  const { identity } = useApp();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSignIn = async () => {
    setError(null);
    setIsLoading(true);
    try {
      await identity.signInAdmin(email, password);
      navigate('/admin/workstation');
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="auth-page operator-auth-page operator-login-layout">
      <section className="operator-login-panel">
        <div className="operator-login-kicker">
          <span className="operator-login-seal" aria-hidden="true">SMC</span>
          <span>STAFF ACCESS / SMART-Q</span>
        </div>
        <Card className="auth-card operator-auth-card">
          <CardHeader>
            <p className="operator-auth-overline">SILIGURI MUNICIPAL CORPORATION</p>
            <CardTitle>Operator sign in</CardTitle>
            <p className="text-sm text-slate-600">Access the counter console for SMC Head Office.</p>
          </CardHeader>
          <CardContent>
            {error && <Alert variant="error" className="mb-4">{error}</Alert>}
            <form onSubmit={(event) => { event.preventDefault(); void handleSignIn(); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="operator-email">Official email</Label>
                <Input id="operator-email" type="email" placeholder="operator@smc.gov.in" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} disabled={isLoading} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="operator-password">Password</Label>
                <Input id="operator-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={isLoading} />
              </div>
              <p className="text-xs leading-5 text-slate-500">Use your assigned staff credentials.</p>
              <Button type="submit" variant="primary" isLoading={isLoading} className="w-full">
                Enter operator console
              </Button>
            </form>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <Link to="/entry" className="text-sm font-medium text-slate-800 hover:underline">← Citizen portal</Link>
              <span className="text-xs text-slate-500">Staff access</span>
            </div>
          </CardContent>
        </Card>
      </section>

      <aside className="operator-badge-panel" aria-label="SMART-Q operator credential illustration">
        <div className="operator-badge-panel__heading">
          <span className="operator-auth-overline">INTERNAL SERVICE OPERATIONS</span>
          <h2>Every counter, in sync.</h2>
          <p>A staff access pass for municipal queue operations.</p>
        </div>
        <LanyardBadge
          title="SMART-Q"
          subtitle="Siliguri Municipal Corporation"
          name="SMC OPERATOR"
          role="QUEUE OPERATIONS"
          strapText="Siliguri Municipal Corporation"
          strapLabel="SMART-Q · OPERATOR"
          strapColor="#252A30"
          inkColor="#E1E4E7"
          cardColor="#F2F3F4"
          cardWidth={166}
          height="370px"
          flipButton={false}
          interactive={true}
          className="smc-operator-lanyard"
          front={
            <div className="smc-badge-face smc-badge-face--front">
              <span className="smc-badge-face__seal">SMC</span>
              <span className="smc-badge-face__eyebrow">SILIGURI MUNICIPAL CORPORATION</span>
              <strong>SMART-Q</strong>
              <span className="smc-badge-face__rule" />
              <span className="smc-badge-face__small">OPERATOR ACCESS PASS</span>
            </div>
          }
          back={
            <div className="smc-badge-face smc-badge-face--back">
              <span className="smc-badge-face__eyebrow">OPERATOR ACCESS</span>
              <strong>SMART-Q</strong>
              <span className="smc-badge-face__rule" />
              <b>QUEUE OPERATIONS</b>
              <small>Siliguri Municipal Corporation · SMART-Q</small>
            </div>
          }
        />
      </aside>
    </main>
  );
}
