/* Read-only overview of configured demo/backend counters across service offices. */
import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import type { Counter } from '@/types/domain';

interface CounterRow extends Counter { service: string; office: string; }
export default function OperatorCounters() {
  const { api } = useApp();
  const [counters, setCounters] = useState<CounterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const services = await api.getServices();
        const requests = services.filter((entry) => entry.service.queueEnabled).flatMap((entry) => entry.locations.map(async (office) => {
          const snapshot = await api.getAdminQueue(entry.service.id, office.id);
          return snapshot.counters.map((counter) => ({ ...counter, service: entry.service.name, office: office.name }));
        }));
        const groups = await Promise.all(requests);
        const unique = new Map<string, CounterRow>();
        groups.flat().forEach((counter) => unique.set(counter.counterId, counter));
        if (active) setCounters([...unique.values()].sort((a, b) => `${a.office}${a.service}${a.name}`.localeCompare(`${b.office}${b.service}${b.name}`)));
      } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load counters.'); }
      finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [api]);

  return <main className="operator-page mx-auto max-w-5xl px-4 py-7 sm:px-6">
      <OperatorNav /><h1 className="text-2xl font-bold text-slate-900">Service counters</h1><p className="mb-6 mt-1 text-sm text-slate-600">An overview of configured counters at SMC Head Office.</p>{error && <Alert variant="error" className="mb-4">{error}</Alert>}{loading ? <p className="py-16 text-center text-sm text-slate-500" role="status">Loading counters…</p> : counters.length ? <div className="grid gap-3 md:grid-cols-2">{counters.map((counter) => <Card key={counter.counterId}><CardContent className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium text-slate-900">{counter.name}</p><p className="mt-1 text-xs text-slate-500">{counter.office} · {counter.service}</p></div><div className="flex flex-col items-end gap-1"><Badge variant={counter.status === 'AVAILABLE' ? 'available' : counter.status === 'OCCUPIED' ? 'occupied' : 'offline'}>{counter.status}</Badge>{counter.isPaused && <Badge variant="called">Paused</Badge>}</div></CardContent></Card>)}</div> : <p className="py-12 text-center text-sm text-slate-500">No counter records are available in the current configuration.</p>}</main>;
}
