/* HTTP/WebSocket adapter for the SMART-Q FastAPI service.
   This is the only layer that translates backend JSON into the existing
   frontend domain models. React pages continue to use the SmartQApi contract. */

import type { SmartQApi } from '../SmartQApi';
import type { AdminDashboard, ConnectionState, Counter, QueueSnapshot, ServiceWithMeta, Ticket } from '@/types/domain';
import { createHttpClient } from '@/services/apiClient';
import { WsSocketClient } from '@/services/socketClient';
import { mapHttpError } from '@/lib/errors';
import { smcCatalog } from '@/data/smc-catalog';
import { demoLocations } from '@/data/smc-locations';
import { addDemoTicketRef, getTicketLocation, rememberTicketLocation, saveDemoTicketRefs } from '@/lib/storage';

interface ServiceDto {
  service_id: string;
  name: string;
  slug: string;
  prefix: string;
  is_active: boolean;
  accepts_tokens: boolean;
  avg_service_minutes: number;
}
interface TicketDto {
  public_id: string;
  service_id: string;
  queue_date: string;
  token_label: string;
  status: Ticket['status'];
  position: number | null;
  people_ahead: number | null;
  eta_minutes: number | null;
  counter: { counter_id: string; counter_name: string } | null;
  created_at: string;
  updated_at: string;
  called_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  cancelled_at: string | null;
  queue_version: number;
  ticket_id?: string;
  location_id?: string; // Physical office returned by the API.
  service_name?: string;
  department_name?: string;
}
interface QueueStatusDto {
  service_id: string;
  queue_date: string;
  queue_version: number;
  waiting_count: number;
  active_counters: number;
  available_counters: number;
  currently_serving: Array<{ token_label: string; counter_name: string; status: 'CALLED' | 'SERVING' }>;
  next_tokens: Array<{ token_label: string; status: Ticket['status'] }>;
}
interface CounterDto {
  counter_id: string;
  service_id: string;
  location_id?: string; // Physical office returned by the API.
  name: string;
  status: Counter['status'];
  created_at?: string;
  updated_at?: string;
  is_paused?: boolean; // Present so the shared domain model can read the server flag.
}
interface AdminTicketItemDto {
  ticket_id: string;
  public_id: string;
  token_label: string;
  status: Ticket['status'];
  counter: { counter_id: string; counter_name: string } | null;
  created_at: string;
  called_at: string | null;
  started_at: string | null;
  updated_at?: string;
  completed_at?: string | null;
  skipped_at?: string | null;
  cancelled_at?: string | null;
  position?: number | null;
  people_ahead?: number | null;
  eta_minutes?: number | null;
}
interface AdminQueueDto {
  service_id: string;
  queue_date: string;
  queue_version: number;
  waiting_count: number;
  counters: CounterDto[];
  tickets: AdminTicketItemDto[];
}
interface AdminCallNextDto {
  ticket_id: string;
  public_id: string;
  token_label: string;
  status: 'CALLED';
  counter: { counter_id: string; counter_name: string };
  called_at: string;
  queue_version: number;
}
interface AdminTicketActionDto {
  ticket_id: string;
  token_label: string;
  status: Ticket['status'];
  counter_status: Counter['status'] | null;
  updated_at: string;
  queue_version: number;
}
interface AdminDashboardDto {
  generated_at: string;
  services_count: number;
  waiting_count: number;
  serving_count: number;
  completed_today: number;
  active_counters: number;
  services: Array<{ service_id: string; service_name: string; waiting_count: number; active_counters: number; available_counters: number }>;
}
interface QueueUpdatedEvent {
  event_type: 'queue.updated';
  service_id: string;
  queue_version: number;
  data: QueueStatusDto | {
    waiting_count: number;
    active_counters: number;
    available_counters: number;
    currently_serving: QueueStatusDto['currently_serving'];
    next_tokens: QueueStatusDto['next_tokens'];
  };
}
interface CounterUpdatedEvent {
  event_type: 'counter.updated';
  data: { counter_id: string; counter_name: string; status: Counter['status'] };
}

function localMetadata(dto: ServiceDto): ServiceWithMeta {
  const local = smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ department, service })))
    .find(({ service }) => service.slug === dto.slug || service.id === dto.slug);
  const department = local?.department ?? {
    id: 'unmapped', slug: 'unmapped', name: 'Other SMC service',
    shortDescription: 'Service metadata must be supplied by the approved SMC catalogue.',
    visibility: 'INFORMATION_ONLY' as const, sourceUrls: [], sourceVerifiedAt: '', citizenServices: [],
  };
  const base = local?.service;
  const service = {
    ...(base ?? { id: dto.slug, departmentId: department.id, description: '', mode: 'QUEUE' as const, locationIds: [], sourceUrls: [] }),
    id: dto.service_id,
    slug: dto.slug,
    departmentId: department.id,
    name: dto.name,
    queueEnabled: dto.is_active && dto.accepts_tokens,
    apiServiceRef: dto.service_id,
    avgServiceMinutes: dto.avg_service_minutes,
    isDemoConfiguration: false,
  };
  const locations = (base?.locationIds ?? []).map((id) => demoLocations.find((location) => location.id === id))
    .filter((location): location is NonNullable<typeof location> => Boolean(location));
  return { service, department, location: locations[0] ?? null, locations, snapshot: null };
}

function toDomainTicket(dto: TicketDto, metadata?: ServiceWithMeta, locationHint?: string): Ticket {
  const locationId = dto.location_id ?? locationHint ?? getTicketLocation(dto.public_id) ?? '';
  return {
    ticketId: dto.ticket_id,
    publicId: dto.public_id,
    serviceId: dto.service_id,
    locationId,
    serviceName: dto.service_name ?? metadata?.service.name,
    departmentName: dto.department_name ?? metadata?.department.name,
    queueDate: dto.queue_date,
    tokenLabel: dto.token_label,
    status: dto.status,
    position: dto.position,
    peopleAhead: dto.people_ahead,
    etaMinutes: dto.eta_minutes,
    counter: dto.counter ? { counterId: dto.counter.counter_id, counterName: dto.counter.counter_name } : null,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    calledAt: dto.called_at,
    startedAt: dto.started_at,
    completedAt: dto.completed_at,
    skippedAt: dto.skipped_at,
    cancelledAt: dto.cancelled_at,
    queueVersion: dto.queue_version,
  };
}

function toDomainSnapshot(dto: QueueStatusDto, locationId = ''): QueueSnapshot {
  return {
    serviceId: dto.service_id,
    locationId,
    queueDate: dto.queue_date,
    queueVersion: dto.queue_version,
    waitingCount: dto.waiting_count,
    activeCounters: dto.active_counters,
    availableCounters: dto.available_counters,
    currentlyServing: dto.currently_serving.map((item) => ({ tokenLabel: item.token_label, counterName: item.counter_name, status: item.status })),
    nextTokens: dto.next_tokens.map((item) => ({ tokenLabel: item.token_label, status: item.status })),
  };
}

function toDomainCounter(dto: CounterDto, locationHint?: string): Counter {
  return {
    counterId: dto.counter_id,
    serviceId: dto.service_id,
    locationId: dto.location_id ?? locationHint,
    name: dto.name,
    status: dto.status,
    isPaused: dto.is_paused ?? false,
    createdAt: dto.created_at ?? '',
    updatedAt: dto.updated_at ?? '',
  };
}

function withLocation(params: Record<string, string>, locationId?: string): Record<string, string> {
  return locationId ? { ...params, location_id: locationId } : params;
}

function businessDateFallback(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: import.meta.env.VITE_APP_TIMEZONE || 'Asia/Kolkata' }).format(new Date());
}

function defaultWebSocketBase(): string {
  const configured = import.meta.env.VITE_WS_BASE_URL?.trim();
  if (configured) return configured;
  if (typeof window === 'undefined') return 'ws://127.0.0.1:5173';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export class HttpSmartQApi implements SmartQApi {
  readonly mode = 'api' as const;
  // Empty API base means same-origin requests through the Vite /api proxy.
  private readonly http = createHttpClient(import.meta.env.VITE_API_BASE_URL?.trim() ?? '');
  private readonly baseUrl = defaultWebSocketBase();
  private readonly sockets = new Set<WsSocketClient>();
  private readonly serviceMetadata = new Map<string, ServiceWithMeta>();
  private readonly ticketCache = new Map<string, Ticket>();

  private rememberServices(rows: ServiceWithMeta[]): ServiceWithMeta[] {
    rows.forEach((row) => {
      this.serviceMetadata.set(row.service.id, row);
      this.serviceMetadata.set(row.service.slug, row);
      if (row.service.apiServiceRef) this.serviceMetadata.set(row.service.apiServiceRef, row);
    });
    return rows;
  }

  private rememberTicket(ticket: Ticket): Ticket {
    this.ticketCache.set(ticket.publicId, ticket);
    if (ticket.ticketId) this.ticketCache.set(ticket.ticketId, ticket);
    return ticket;
  }

  private ticket(dto: TicketDto, locationHint?: string): Ticket {
    return this.rememberTicket(toDomainTicket(dto, this.serviceMetadata.get(dto.service_id), locationHint));
  }

  private adminQueueTicket(dto: AdminTicketItemDto, serviceId: string, queueDate: string, queueVersion: number, locationId: string): Ticket {
    const metadata = this.serviceMetadata.get(serviceId);
    const ticket: Ticket = {
      ticketId: dto.ticket_id,
      publicId: dto.public_id,
      serviceId,
      locationId,
      serviceName: metadata?.service.name,
      departmentName: metadata?.department.name,
      queueDate,
      tokenLabel: dto.token_label,
      status: dto.status,
      // The API includes queue position values for operator ticket rows.
      position: dto.position ?? null,
      peopleAhead: dto.people_ahead ?? null,
      etaMinutes: dto.eta_minutes ?? null,
      counter: dto.counter ? { counterId: dto.counter.counter_id, counterName: dto.counter.counter_name } : null,
      createdAt: dto.created_at,
      updatedAt: dto.updated_at ?? dto.started_at ?? dto.called_at ?? dto.created_at,
      calledAt: dto.called_at,
      startedAt: dto.started_at,
      completedAt: dto.completed_at ?? null,
      skippedAt: dto.skipped_at ?? null,
      cancelledAt: dto.cancelled_at ?? null,
      queueVersion,
    };
    rememberTicketLocation(ticket.publicId, locationId);
    return this.rememberTicket(ticket);
  }

  private actionTicket(dto: AdminTicketActionDto): Ticket {
    const current = this.ticketCache.get(dto.ticket_id);
    if (!current) {
      throw new Error('The API action succeeded but its ticket was not in the latest admin snapshot. Refresh the queue before retrying.');
    }
    const now = dto.updated_at;
    const updated: Ticket = {
      ...current,
      tokenLabel: dto.token_label,
      status: dto.status,
      updatedAt: now,
      queueVersion: dto.queue_version,
      startedAt: dto.status === 'SERVING' ? (current.startedAt ?? now) : current.startedAt,
      completedAt: dto.status === 'COMPLETED' ? now : current.completedAt,
      skippedAt: dto.status === 'SKIPPED' ? now : current.skippedAt,
      cancelledAt: dto.status === 'CANCELLED' ? now : current.cancelledAt,
    };
    return this.rememberTicket(updated);
  }

  get connectionState(): ConnectionState {
    if (!this.sockets.size) return 'reconnecting';
    return [...this.sockets].every((client) => client.isConnected()) ? 'live' : 'reconnecting';
  }

  private makeSocket(url: string, handlers: Parameters<WsSocketClient['connect']>[1]): () => void {
    const client = new WsSocketClient();
    this.sockets.add(client);
    client.connect(url, handlers);
    return () => { client.disconnect(); this.sockets.delete(client); };
  }

  private mapError(error: unknown) { return mapHttpError(error); }

  async getServices(): Promise<ServiceWithMeta[]> {
    try {
      const { data } = await this.http.get<{ items: ServiceDto[]; count: number }>('/api/services');
      return this.rememberServices(data.items.map(localMetadata));
    } catch (error) { throw this.mapError(error); }
  }

  async getService(serviceId: string): Promise<ServiceWithMeta> {
    try {
      const cached = this.serviceMetadata.get(serviceId);
      if (cached) return cached;
      // Citizen routes use stable local slugs. Resolve them through the public
      // service catalogue before calling the ID-based detail endpoint.
      if (!this.serviceMetadata.size) await this.getServices();
      const resolved = this.serviceMetadata.get(serviceId);
      if (resolved) return resolved;
      const { data } = await this.http.get<ServiceDto>(`/api/services/${encodeURIComponent(serviceId)}`);
      const row = localMetadata(data);
      this.rememberServices([row]);
      return row;
    } catch (error) { throw this.mapError(error); }
  }

  async getQueueSnapshot(serviceId: string, locationId?: string): Promise<QueueSnapshot> {
    try {
      const { data } = await this.http.get<QueueStatusDto>(`/api/services/${encodeURIComponent(serviceId)}/queue-status`, { params: withLocation({}, locationId) });
      return toDomainSnapshot(data, locationId);
    } catch (error) { throw this.mapError(error); }
  }

  async createTicket(serviceId: string, idempotencyKey: string, locationId?: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<TicketDto>('/api/tickets', { service_id: serviceId }, {
        params: withLocation({}, locationId),
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      const ticket = this.ticket(data, locationId);
      if (locationId) rememberTicketLocation(ticket.publicId, locationId);
      addDemoTicketRef(ticket.publicId);
      return ticket;
    } catch (error) { throw this.mapError(error); }
  }

  async getTicket(publicId: string): Promise<Ticket> {
    try {
      if (!this.serviceMetadata.size) {
        try { await this.getServices(); } catch { /* ticket retrieval remains available without catalogue metadata */ }
      }
      const { data } = await this.http.get<TicketDto>(`/api/tickets/${encodeURIComponent(publicId)}`);
      return this.ticket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async getMyTickets(): Promise<Ticket[]> {
    try {
      if (!this.serviceMetadata.size) {
        try { await this.getServices(); } catch { /* server-provided service names remain available */ }
      }
      const { data } = await this.http.get<{ items: TicketDto[]; count: number }>('/api/tickets/mine');
      const tickets = data.items.map((item) => this.ticket(item));
      tickets.forEach((ticket) => {
        if (ticket.locationId) rememberTicketLocation(ticket.publicId, ticket.locationId);
      });
      // This local list is an opaque browser-side watch list, not the source of truth.
      // Refresh it from the authenticated account so queue watchers follow the current user.
      saveDemoTicketRefs(tickets.map((ticket) => ticket.publicId));
      return tickets;
    } catch (error) { throw this.mapError(error); }
  }

  async cancelTicket(publicId: string, idempotencyKey: string): Promise<Ticket> {
    // The cancellation endpoint returns the canonical updated ticket.
    try {
      const { data } = await this.http.post<TicketDto>(`/api/tickets/${encodeURIComponent(publicId)}/cancel`, {}, {
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      return this.ticket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async getAdminDashboard(): Promise<AdminDashboard> {
    try {
      const { data } = await this.http.get<AdminDashboardDto>('/api/admin/dashboard');
      return {
        generatedAt: data.generated_at,
        servicesCount: data.services_count,
        waitingCount: data.waiting_count,
        servingCount: data.serving_count,
        completedToday: data.completed_today,
        activeCounters: data.active_counters,
        services: data.services.map((item) => ({ serviceId: item.service_id, serviceName: item.service_name, waitingCount: item.waiting_count, activeCounters: item.active_counters, availableCounters: item.available_counters })),
      };
    } catch (error) { throw this.mapError(error); }
  }

  async getAdminQueue(serviceId: string, locationId?: string): Promise<{ counters: Counter[]; tickets: Ticket[] }> {
    try {
      const { data } = await this.http.get<AdminQueueDto>(`/api/admin/queues/${encodeURIComponent(serviceId)}`, { params: withLocation({}, locationId) });
      const counters = data.counters.map((counter) => toDomainCounter(counter, locationId));
      const tickets = data.tickets.map((ticket) => this.adminQueueTicket(ticket, data.service_id, data.queue_date, data.queue_version, locationId ?? ''));
      return { counters, tickets };
    } catch (error) { throw this.mapError(error); }
  }

  async callNext(serviceId: string, counterId: string, idempotencyKey: string, locationId?: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<AdminCallNextDto>(`/api/admin/queues/${encodeURIComponent(serviceId)}/call-next`, { counter_id: counterId }, {
        params: withLocation({}, locationId),
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      const current = this.ticketCache.get(data.ticket_id) ?? this.ticketCache.get(data.public_id);
      const metadata = this.serviceMetadata.get(serviceId);
      const now = data.called_at;
      const ticket: Ticket = {
        ticketId: data.ticket_id,
        publicId: data.public_id,
        serviceId,
        locationId: locationId ?? current?.locationId ?? '',
        serviceName: metadata?.service.name ?? current?.serviceName,
        departmentName: metadata?.department.name ?? current?.departmentName,
        queueDate: current?.queueDate ?? businessDateFallback(),
        tokenLabel: data.token_label,
        status: data.status,
        position: null,
        peopleAhead: null,
        etaMinutes: null,
        counter: { counterId: data.counter.counter_id, counterName: data.counter.counter_name },
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
        calledAt: now,
        startedAt: null,
        completedAt: null,
        skippedAt: null,
        cancelledAt: null,
        queueVersion: data.queue_version,
      };
      if (ticket.locationId) rememberTicketLocation(ticket.publicId, ticket.locationId);
      return this.rememberTicket(ticket);
    } catch (error) { throw this.mapError(error); }
  }

  async startTicket(ticketId: string, _counterId: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<AdminTicketActionDto>(`/api/admin/tickets/${encodeURIComponent(ticketId)}/start`, {});
      return this.actionTicket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async completeTicket(ticketId: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<AdminTicketActionDto>(`/api/admin/tickets/${encodeURIComponent(ticketId)}/complete`, {});
      return this.actionTicket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async skipTicket(ticketId: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<AdminTicketActionDto>(`/api/admin/tickets/${encodeURIComponent(ticketId)}/skip`, {});
      return this.actionTicket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async recallPrevious(): Promise<Ticket> {
    throw new Error('Previous-customer recall is not available with the connected service.');
  }

  async adminCancelTicket(ticketId: string): Promise<Ticket> {
    try {
      const { data } = await this.http.post<AdminTicketActionDto>(`/api/admin/tickets/${encodeURIComponent(ticketId)}/cancel`, {});
      return this.actionTicket(data);
    } catch (error) { throw this.mapError(error); }
  }

  async updateCounter(counterId: string, patch: { status?: Counter['status'] }): Promise<Counter> {
    try {
      const { data } = await this.http.patch<CounterDto>(`/api/admin/counters/${encodeURIComponent(counterId)}`, patch);
      return toDomainCounter(data);
    } catch (error) { throw this.mapError(error); }
  }

  async pauseCounter(): Promise<Counter> { throw new Error('Counter pause is not available with the connected service.'); }
  async resumeCounter(): Promise<Counter> { throw new Error('Counter resume is not available with the connected service.'); }

  subscribeQueue(serviceId: string, handler: (snapshot: QueueSnapshot) => void, locationId?: string): () => void {
    const query = locationId ? `?location_id=${encodeURIComponent(locationId)}` : '';
    const url = `${this.baseUrl.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/queue/${encodeURIComponent(serviceId)}${query}`;
    let lastVersion = -1;
    let disposed = false;
    const refresh = async (minimumVersion = -1) => {
      try {
        const snapshot = await this.getQueueSnapshot(serviceId, locationId);
        if (disposed || snapshot.queueVersion < minimumVersion || snapshot.queueVersion < lastVersion) return;
        lastVersion = snapshot.queueVersion;
        handler(snapshot);
      } catch { /* The view retains its last valid snapshot and can retry on the next event. */ }
    };
    const unsubscribe = this.makeSocket(url, {
      onOpen: () => { void refresh(); },
      onMessage: (message) => {
        const event = message as QueueUpdatedEvent;
        if (event.event_type !== 'queue.updated' || !Number.isInteger(event.queue_version)) return;
        if (event.queue_version <= lastVersion) return;
        // Events are lightweight notifications, not complete screen models.
        // Refetch the canonical REST snapshot rather than treating it as one.
        void refresh(event.queue_version);
      },
    });
    return () => { disposed = true; unsubscribe(); };
  }

  subscribeTicket(publicId: string, handler: (ticket: Ticket) => void, serviceId?: string, locationId?: string): () => void {
    if (!serviceId) return () => undefined;
    // Ticket updates arrive on the same service channel as public queue updates.
    const query = locationId ? `?location_id=${encodeURIComponent(locationId)}` : '';
    const url = `${this.baseUrl.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/queue/${encodeURIComponent(serviceId)}${query}`;
    let disposed = false;
    const refreshTicket = () => {
      void this.getTicket(publicId).then((ticket) => { if (!disposed) handler(ticket); }).catch(() => {});
    };
    const unsubscribe = this.makeSocket(url, {
      onOpen: refreshTicket,
      onMessage: (message) => {
        const event = message as { event_type?: string };
        if (!event.event_type) return;
        // Read the latest full ticket after the queue notification arrives.
        refreshTicket();
      },
    });
    return () => { disposed = true; unsubscribe(); };
  }

  subscribeCounter(serviceId: string, handler: (counter: Counter) => void, locationId?: string): () => void {
    const query = locationId ? `?location_id=${encodeURIComponent(locationId)}` : '';
    const url = `${this.baseUrl.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/admin/queues/${encodeURIComponent(serviceId)}${query}`;
    let disposed = false;
    const unsubscribe = this.makeSocket(url, {
      onMessage: (message) => {
        const event = message as CounterUpdatedEvent;
        if (event.event_type !== 'counter.updated' || !event.data?.counter_id) return;
        // counter.updated contains only the counter identity/name/status.
        // Fetch the admin snapshot to hydrate the rest of the view model.
        void this.getAdminQueue(serviceId, locationId).then((snapshot) => {
          if (disposed) return;
          const counter = snapshot.counters.find((item) => item.counterId === event.data.counter_id);
          if (counter) handler(counter);
        }).catch(() => {});
      },
    });
    return () => { disposed = true; unsubscribe(); };
  }

  async resetDemoData(): Promise<void> { /* API mode has no frontend-owned seed state. */ }
}
