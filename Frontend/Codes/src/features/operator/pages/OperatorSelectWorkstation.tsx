/* Operator workstation selection. In API mode, resolve service IDs from the
   backend catalogue; the route still uses the stable local service slug. */
import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { smcCatalog } from '@/data/smc-catalog';
import { HEAD_OFFICE_ID } from '@/data/smc-locations';
import { saveDemoWorkstation, getDemoWorkstation } from '@/lib/storage';
import type { Counter, ServiceWithMeta } from '@/types/domain';

export default function OperatorSelectWorkstation() {
  const navigate = useNavigate();
  const { api } = useApp();
  const saved = getDemoWorkstation();
  const locationId = HEAD_OFFICE_ID;
  const [departmentId, setDepartmentId] = useState(saved?.departmentId ?? '');
  const [serviceSlug, setServiceSlug] = useState(saved?.serviceId ?? '');
  const [counterId, setCounterId] = useState(saved?.counterId ?? '');
  const [serviceRecords, setServiceRecords] = useState<ServiceWithMeta[]>([]);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [loadingCounters, setLoadingCounters] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingServices(true);
    api.getServices().then((rows) => { if (active) setServiceRecords(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load services.'); })
      .finally(() => { if (active) setLoadingServices(false); });
    return () => { active = false; };
  }, [api]);

  const departments = useMemo(() => smcCatalog.departments.filter((department) =>
    serviceRecords.some((entry) => entry.department.id === department.id && entry.service.queueEnabled && entry.service.locationIds.includes(locationId))), [locationId, serviceRecords]);
  const availableServices = useMemo(() => serviceRecords.filter((entry) =>
    entry.department.id === departmentId && entry.service.queueEnabled && entry.service.locationIds.includes(locationId)), [departmentId, locationId, serviceRecords]);
  const selectedEntry = availableServices.find((entry) => entry.service.slug === serviceSlug || entry.service.id === serviceSlug);
  const serviceRef = selectedEntry?.service.id;

  useEffect(() => {
    let active = true;
    setCounters([]);
    setCounterId('');
    if (!serviceRef || !locationId) return () => { active = false; };
    setLoadingCounters(true); setError(null);
    api.getAdminQueue(serviceRef, locationId)
      .then((result) => { if (active) setCounters(result.counters.filter((counter) => !counter.locationId || counter.locationId === locationId)); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load counters for this office.'); })
      .finally(() => { if (active) setLoadingCounters(false); });
    return () => { active = false; };
  }, [api, serviceRef, locationId]);

  const canOpen = Boolean(locationId && departmentId && selectedEntry && counterId && counters.some((counter) => counter.counterId === counterId));
  function openWorkstation() {
    if (!canOpen || !selectedEntry) return;
    const selectedService = selectedEntry.service;
    const selection = { locationId, departmentId, serviceId: selectedService.slug, counterId, apiServiceId: selectedService.id };
    saveDemoWorkstation(selection);
    navigate(`/admin/queues/${encodeURIComponent(selectedService.slug)}?locationId=${encodeURIComponent(locationId)}&counterId=${encodeURIComponent(counterId)}&apiServiceId=${encodeURIComponent(selectedService.id)}`);
  }

  return <main className="operator-page mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <OperatorNav />
    <header className="mb-6"><p className="text-xs font-semibold uppercase tracking-wider text-slate-700">Operator setup</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Select your workstation</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Choose the department, service and physical counter you are operating at SMC Head Office. Your selected counter stays fixed while you work.</p></header>
    {error && <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">Operating location</p><p className="mt-1 text-base font-semibold text-slate-900">SMC Head Office</p></div><Badge variant="info">SMC Head Office</Badge></div>
    <div className="grid gap-4 lg:grid-cols-3">
      <Card><CardHeader><CardTitle>1. Department</CardTitle></CardHeader><CardContent className="space-y-2">{departments.map((department) => <Button key={department.id} className="w-full justify-start whitespace-normal text-left" variant={departmentId === department.id ? 'primary' : 'outline'} disabled={!locationId || loadingServices} onClick={() => { setDepartmentId(department.id); setServiceSlug(''); setCounterId(''); }}>{department.name}</Button>)}{!locationId && <p className="text-sm text-slate-500">Select an office first.</p>}{locationId && !loadingServices && departments.length === 0 && <p className="text-sm text-slate-500">No queue-enabled department is configured for this office.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>2. Service</CardTitle></CardHeader><CardContent className="space-y-2">{availableServices.map((entry) => <Button key={entry.service.id} className="w-full justify-start whitespace-normal text-left" variant={serviceSlug === entry.service.slug ? 'primary' : 'outline'} onClick={() => { setServiceSlug(entry.service.slug); setCounterId(''); }}>{entry.service.name}</Button>)}{!departmentId && <p className="text-sm text-slate-500">Select a department first.</p>}{departmentId && availableServices.length === 0 && <p className="text-sm text-slate-500">No queue-enabled service is mapped here.</p>}</CardContent></Card>
      <Card><CardHeader><CardTitle>3. Physical counter</CardTitle></CardHeader><CardContent className="space-y-2">{loadingCounters && <p className="text-sm text-slate-500">Loading counters…</p>}{!loadingCounters && counters.map((counter) => <Button key={counter.counterId} className="h-auto w-full justify-between whitespace-normal py-3 text-left" variant={counterId === counter.counterId ? 'primary' : 'outline'} onClick={() => setCounterId(counter.counterId)}><span>{counter.name}</span><Badge variant={counter.status === 'AVAILABLE' ? 'available' : counter.status === 'OCCUPIED' ? 'occupied' : 'offline'}>{counter.status}</Badge></Button>)}{!loadingCounters && selectedEntry && counters.length === 0 && <p className="text-sm text-slate-500">No counters are configured for this service and office.</p>}{!selectedEntry && <p className="text-sm text-slate-500">Select a service first.</p>}</CardContent></Card>
    </div>
    <div className="mt-6 flex flex-col items-stretch justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold text-slate-900">Workstation selection</p><p className="mt-1 text-xs text-slate-600">SMC Head Office · {selectedEntry?.service.name ?? 'No service'} · {counters.find((counter) => counter.counterId === counterId)?.name ?? 'No counter'}</p></div><Button variant="primary" disabled={!canOpen} onClick={openWorkstation}>Open workstation</Button></div>
    <p className="mt-5 text-xs leading-5 text-slate-500">Select the department, service and counter assigned to you at SMC Head Office.</p>
  </main>;
}
