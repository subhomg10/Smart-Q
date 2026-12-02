/* SMART-Q — Operator analytics (/admin/analytics). */

import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import type { AdminDashboard } from '@/types/domain';

export default function OperatorAnalytics() {
  const { api } = useApp();
  const [summary, setSummary] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Use dashboard as the analytics source for now
    api.getAdminDashboard()
      .then((d) => { if (!cancelled) setSummary(d); })
      .catch((err) => { if (!cancelled) setError(err.message || 'Failed to load analytics.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api]);

  return (
    <main className="operator-page max-w-4xl mx-auto p-6">
      <OperatorNav />
      <h1 className="text-2xl font-bold text-slate-900 mb-2">Analytics</h1>
      <p className="text-sm text-slate-600 mb-6">Queue analytics summary.</p>
      {error && <Alert variant="error">{error}</Alert>}
      {loading ? (
        <div className="text-center py-20"><span className="text-slate-500">Loading…</span></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardContent className="p-5">
              <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Completed today</p>
              <p className="text-2xl font-bold">{summary?.completedToday ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Waiting now</p>
              <p className="text-2xl font-bold">{summary?.waitingCount ?? 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Serving now</p>
              <p className="text-2xl font-bold">{summary?.servingCount ?? 0}</p>
            </CardContent>
          </Card>
        </div>
      )}
    </main>
  );
}
