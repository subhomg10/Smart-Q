/* Citizen catalogue grouped into five concise SMC Head Office service families. */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { MyQueuesButton } from '@/components/ui/my-queues-button';
import BoxLoader from '@/components/ui/box-loader';
import type { ServiceWithMeta, SMCCitizenService } from '@/types/domain';
import { smcCatalog } from '@/data/smc-catalog';
import { smcServiceGroups } from '@/data/smc-service-groups';
import { getDepartmentIllustration } from '@/data/service-illustrations';
import { usePreferences } from '@/context/PreferencesContext';

export default function CitizenServices() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { api, dataMode } = useApp();
  const { t } = usePreferences();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [filter, setFilter] = useState<'all' | 'queue' | 'information'>('all');
  const [services, setServices] = useState<ServiceWithMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.getServices()
      .then((rows) => { if (active) setServices(rows); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : t('Unable to load the catalogue.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, t]);

  // A QR code can preselect a service after the citizen continues through sign-in.
  useEffect(() => {
    if (loading) return;
    const target = searchParams.get('service');
    if (!target) return;
    const item = services.find((entry) => entry.service.slug === target || entry.service.id === target);
    if (!item || !item.service.locationIds.includes('head-office')) return;
    navigate(`/citizen/services/${item.service.slug}`, { replace: true });
  }, [loading, navigate, searchParams, services]);

  const groups = useMemo(() => {
    const isQueueEnabled = (service: SMCCitizenService) => {
      if (dataMode === 'mock') return service.queueEnabled;
      const remote = services.find((entry) => entry.service.slug === service.slug || entry.service.id === service.id);
      return Boolean(remote?.service.queueEnabled);
    };

    return smcServiceGroups.map((group) => {
      const sourceDepartments = group.departmentIds
        .map((id) => smcCatalog.departments.find((department) => department.id === id))
        .filter((department): department is NonNullable<typeof department> => Boolean(department));
      const records = sourceDepartments.flatMap((department) => department.citizenServices);
      const queueCount = records.filter(isQueueEnabled).length;
      const informationCount = records.length - queueCount;
      const searchText = [
        group.name,
        group.shortDescription,
        ...sourceDepartments.map((department) => department.name),
        ...records.map((service) => `${service.name} ${service.description}`),
      ].join(' ').toLowerCase();
      return { ...group, serviceCount: records.length, queueCount, informationCount, matchesQuery: !query.trim() || searchText.includes(query.trim().toLowerCase()) };
    }).filter((group) => {
      const matchesFilter = filter === 'all'
        || (filter === 'queue' ? group.queueCount > 0 : group.informationCount > 0);
      return group.matchesQuery && matchesFilter && group.serviceCount > 0;
    });
  }, [dataMode, filter, query, services]);

  return (
    <main className="civic-page citizen-catalogue mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2"><Badge variant="info">{t('Citizen portal')}</Badge><span className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">Siliguri Municipal Corporation</span></div>
          <h1 className="text-4xl font-bold tracking-wide text-slate-900 sm:text-5xl">{t('Explore services')}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{t('Choose a service area to view the available assistance and join a queue at SMC Head Office.')}</p>
          <p className="mt-3 inline-flex items-center rounded-full border border-slate-300 bg-white/80 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-700">{t('One location · SMC Head Office')}</p>
        </div>
        <MyQueuesButton />
      </div>

      <section className="catalogue-toolbar mb-6 grid gap-4 rounded-2xl border border-slate-200 bg-white/80 p-4 backdrop-blur-sm sm:grid-cols-[1fr_220px]">
        <div>
          <Label htmlFor="catalogue-search">{t('Search services')}</Label>
          <Input id="catalogue-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Try property tax, birth registration, water connection…')} />
        </div>
        <div>
          <Label htmlFor="service-filter">{t('Show')}</Label>
          <select id="service-filter" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm">
            <option value="all">{t('All service areas')}</option>
            <option value="queue">{t('Queue-enabled services')}</option>
            <option value="information">{t('Information only')}</option>
          </select>
        </div>
      </section>

      {error && <Alert variant="error" className="mb-5">{error}</Alert>}
      {loading ? (
        <div className="grid min-h-64 place-items-center rounded-xl border border-dashed border-slate-300 bg-white/60">
          <BoxLoader label={t('Loading SMC services')} />
        </div>
      ) : groups.length ? (
        <div className="department-grid grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => {
            const illustration = getDepartmentIllustration(group.name);
            return (
              <Link
                key={group.id}
                to={`/citizen/departments/${group.slug}`}
                className="department-tile group"
              >
                <div className="department-tile__topline">
                  <span className="department-tile__art">
                    <img src={illustration} alt="" loading="lazy" />
                  </span>
                  <span className={`department-tile__availability ${group.queueCount > 0 ? 'is-available' : ''}`}>
                    {group.queueCount > 0 ? `${group.queueCount} ${t('queue options')}` : t('Information')}
                  </span>
                </div>
                <h2>{t(group.name)}</h2>
                <p>{t(group.shortDescription)}</p>
                <div className="department-tile__footer">
                  <span>{group.serviceCount} {t(group.serviceCount === 1 ? 'service' : 'services')}</span>
                  <span className="department-tile__explore">{t('Explore')} <span aria-hidden="true">↗</span></span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <h2 className="font-semibold text-slate-900">{t('No matching service areas')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('Try another search or change the filter.')}</p>
          <Button className="mt-4" variant="outline" onClick={() => { setQuery(''); setFilter('all'); }}>{t('Clear filters')}</Button>
        </section>
      )}
    </main>
  );
}
