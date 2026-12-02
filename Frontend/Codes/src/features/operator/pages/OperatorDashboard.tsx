/* SMART-Q — Operator dashboard (/admin/dashboard).
   Operational overview: waiting now, currently serving, active counters,
   available counters, paused/offline counters, completed today, services
   accepting tokens, current workstation, activity feed. */

import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import type { AdminDashboard } from '@/types/domain';

export default function OperatorDashboard() {
  const { api, dataMode } = useApp();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<AdminDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.getAdminDashboard()
      .then((d) => { if (!cancelled) setDashboard(d); })
      .catch((err) => { if (!cancelled) setError(err.message || 'Failed to load dashboard.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [api]);

  async function resetWorkspace() {
    if (dataMode !== 'mock' || resetting) return;
    if (!window.confirm('Clear the local queue workspace? This removes locally stored tickets and counter activity from this browser.')) return;
    setResetting(true); setError(null); setNotice(null);
    try {
      await api.resetDemoData();
      const refreshed = await api.getAdminDashboard();
      setDashboard(refreshed);
      setNotice('The local queue workspace has been cleared. Refresh other open SMART-Q tabs to update their queues.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to clear the queue workspace.');
    } finally { setResetting(false); }
  }

  if (loading) {
    return (
      <main className="operator-page max-w-6xl mx-auto p-6">
        <div className="text-center py-20"><span className="text-slate-500">Loading dashboard…</span></div>
      </main>
    );
  }

  return (
    <main className="operator-page max-w-6xl mx-auto p-6">
      <OperatorNav />
      <div className="flex flex-col lg:flex-row gap-6 items-end mb-8">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-slate-900">Operator Console</h1>
          <p className="text-sm text-slate-600">Siliguri Municipal Corporation — queue operations</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/workstation">
            <Button variant="outline">Select workstation</Button>
          </Link>
          {dataMode === 'mock' && <Button variant="danger" isLoading={resetting} onClick={() => void resetWorkspace()}>Clear queue workspace</Button>}
        </div>
      </div>

      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {notice && <Alert variant="success" className="mb-4">{notice}</Alert>}

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card>
          <CardContent className="p-5">
            <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Waiting now</p>
            <p className="text-2xl font-bold">{dashboard?.waitingCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Currently serving</p>
            <p className="text-2xl font-bold text-slate-800">{dashboard?.servingCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Active counters</p>
            <p className="text-2xl font-bold">{dashboard?.activeCounters ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[0.7rem] text-slate-500 uppercase tracking-wider">Completed today</p>
            <p className="text-2xl font-bold">{dashboard?.completedToday ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Services currently accepting tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dashboard?.services?.length ? (
                dashboard.services.map((s) => (
                  <div key={s.serviceId} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="text-sm font-medium">{s.serviceName}</p>
                      <p className="text-[0.8rem] text-slate-500">{s.waitingCount} waiting</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold">{s.activeCounters} active</p>
                      <p className="text-[0.8rem] text-slate-500">{s.availableCounters} available</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No services.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Current workstation</CardTitle>
          </CardHeader>
          <CardContent className="p-5">
            <p className="text-sm text-slate-600 mb-3">Select a Head Office department, service and counter to operate the queue.</p>
            <Button variant="primary" className="w-full" onClick={() => navigate('/admin/workstation')}>
              Select service & counter
            </Button>
          </CardContent>
        </Card>
      </div>

      <p className="mt-6 text-xs text-slate-400 text-center">
        Queue metrics refresh from the configured SMART-Q service.
      </p>
    </main>
  );
}
