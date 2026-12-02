/* Read-only operator reference catalogue. Service creation/editing is not
   exposed until the backend CRUD contract and permission model are approved. */
import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import type { ServiceWithMeta } from '@/types/domain';

export default function OperatorServices() {
  const { api } = useApp();
  const [services, setServices] = useState<ServiceWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    api.getServices().then((list) => { if (active) setServices(list); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load services.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api]);
  return <main className="operator-page mx-auto max-w-5xl px-4 py-7 sm:px-6">
      <OperatorNav /><h1 className="text-2xl font-bold text-slate-900">Service catalogue</h1><p className="mb-6 mt-1 text-sm text-slate-600">A reference view of service metadata, Head Office service routing and queue eligibility. Service configuration changes are reserved for the approved admin workflow.</p>{error && <Alert variant="error" className="mb-4">{error}</Alert>}{loading ? <p className="py-16 text-center text-sm text-slate-500" role="status">Loading services…</p> : <div className="space-y-3">{services.map((entry) => <Card key={entry.service.id}><CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"><div><p className="font-medium text-slate-900">{entry.service.name}</p><p className="mt-1 text-xs text-slate-500">{entry.department.name}</p><p className="mt-1 text-xs text-slate-500">{entry.locations.map((location) => location.name).join(' · ') || 'Location routing to confirm'}</p></div><div className="flex flex-wrap gap-2"><Badge variant={entry.service.queueEnabled ? 'serving' : 'info'}>{entry.service.queueEnabled ? 'Queue enabled' : 'Information / guidance'}</Badge></div></CardContent></Card>)}</div>}</main>;
}
