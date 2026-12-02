/* Citizen-facing service-family detail, with all items scoped to SMC Head Office. */
import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import type { ServiceWithMeta } from '@/types/domain';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { smcCatalog } from '@/data/smc-catalog';
import { smcServiceGroups } from '@/data/smc-service-groups';
import { HEAD_OFFICE_ID, locationById } from '@/data/smc-locations';
import { usePreferences } from '@/context/PreferencesContext';

export default function CitizenDepartment() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { api, dataMode } = useApp();
  const { t } = usePreferences();
  const [backendServices, setBackendServices] = useState<ServiceWithMeta[]>([]);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [showAllServices, setShowAllServices] = useState(false);
  useEffect(() => {
    if (dataMode !== 'api') return;
    let active = true;
    api.getServices().then((rows) => { if (active) setBackendServices(rows); })
      .catch((reason: unknown) => { if (active) setCatalogueError(reason instanceof Error ? reason.message : t('Backend service catalogue is unavailable.')); });
    return () => { active = false; };
  }, [api, dataMode, t]);

  const group = smcServiceGroups.find((item) => item.slug === slug);
  const sourceDepartments = useMemo(() => group?.departmentIds
    .map((id) => smcCatalog.departments.find((department) => department.id === id))
    .filter((department): department is NonNullable<typeof department> => Boolean(department)) ?? [], [group]);

  if (!group) return <main className="mx-auto max-w-2xl p-6"><Alert variant="error">{t('Service area not found.')}</Alert></main>;

  const services = sourceDepartments.flatMap((sourceDepartment) => sourceDepartment.citizenServices.map((service) => {
    const backend = backendServices.find((entry) => entry.service.slug === service.slug || entry.service.id === service.id);
    return {
      ...service,
      sourceDepartment: sourceDepartment.name,
      queueEnabled: dataMode === 'mock' ? service.queueEnabled : Boolean(backend?.service.queueEnabled),
    };
  })).sort((a, b) => Number(b.queueEnabled) - Number(a.queueEnabled) || a.name.localeCompare(b.name));
  const visibleServices = showAllServices ? services : services.slice(0, 4);
  const hiddenServiceCount = Math.max(0, services.length - visibleServices.length);
  const queueCount = services.filter((service) => service.queueEnabled).length;
  const office = locationById(HEAD_OFFICE_ID);
  const sourceUrls = [...new Set(sourceDepartments.flatMap((department) => department.sourceUrls))];
  const reviewDate = sourceDepartments.map((department) => department.sourceVerifiedAt).sort().at(-1);

  return <main className="civic-page citizen-department mx-auto max-w-4xl px-4 py-7 sm:px-6">
    <div className="mb-5 flex items-center justify-between"><Button variant="outline" size="sm" onClick={() => navigate('/citizen/services')}>{'← '}{t('All service areas')}</Button></div>
    <Card>
      <CardHeader>
        <Badge variant={queueCount > 0 ? 'serving' : 'info'}>{queueCount > 0 ? `${queueCount} ${t('queue options')}` : t('Information and guidance')}</Badge>
        <CardTitle className="text-2xl">{t(group.name)}</CardTitle>
        <CardDescription className="leading-6">{t(group.shortDescription)}</CardDescription>
      </CardHeader>
      <CardContent>
        <section className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('Service location')}</p><p className="mt-1 text-sm font-semibold text-slate-900">{office?.name ?? 'SMC Head Office'}</p></div>
          <Badge variant="info">{t('Head Office only')}</Badge>
        </section>
        <section>
          <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">{t('Services and assistance')}</h2><span className="text-xs text-slate-500">{services.length} {t('entries')}</span></div>
          {catalogueError && <Alert variant="warning" className="mb-3">{catalogueError} {t('API queue availability is hidden until the backend catalogue can be loaded.')}</Alert>}
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {services.length === 0 && <p className="p-4 text-sm text-slate-600">{t('No Head Office services are listed in this category.')}</p>}
            {visibleServices.map((service) => (
              <article key={service.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{service.name}</h3><Badge variant={service.queueEnabled ? 'serving' : 'info'}>{service.queueEnabled ? t('Queue available') : t('Information / guidance')}</Badge></div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{service.sourceDepartment}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{service.description}</p>
                  {service.guidanceNote && <p className="mt-1 text-xs leading-5 text-slate-500">{service.guidanceNote}</p>}
                  <p className="mt-2 text-xs text-slate-500">SMC Head Office</p>
                </div>
                <Button variant="outline" className="shrink-0" onClick={() => navigate(`/citizen/services/${service.slug}`)}>{t('View service')}</Button>
              </article>
            ))}
          </div>
          {services.length > 4 && <div className="mt-3 flex justify-center"><Button variant="outline" size="sm" onClick={() => setShowAllServices((current) => !current)}>{showAllServices ? t('Show fewer services') : `${t('Show all')} ${services.length} ${t('services')}`}{!showAllServices && hiddenServiceCount > 0 ? ` · +${hiddenServiceCount}` : ''}</Button></div>}
        </section>
        <section className="mt-7 border-t border-slate-100 pt-5"><h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('Official references')}</h2>{sourceUrls.map((url) => <p key={url} className="break-all text-sm"><a className="text-slate-700 underline" href={url} target="_blank" rel="noreferrer">{url}</a></p>)}{reviewDate && <p className="mt-2 text-xs text-slate-500">{t('Reference reviewed:')} {reviewDate}</p>}</section>
      </CardContent>
    </Card>
  </main>;
}
