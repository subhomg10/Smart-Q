/* SMART-Q persistent mock adapter.
   This is a frontend-only simulation, not an alternative production backend.
   All queue state is persisted in localStorage for reliable demos and refreshes.
   The current prototype is intentionally restricted to SMC Head Office. */

import { v4 as uuidv4 } from 'uuid';
import type { SmartQApi } from '../SmartQApi';
import type {
  AdminDashboard, ConnectionState, Counter, QueueSnapshot, ServiceWithMeta, Ticket,
} from '@/types/domain';
import {
  addDemoTicketRef, clearDemoTicketRefs, clearDemoWorkstation, getDemoIdentity, getDemoTicketRefs,
  getPersistedMockState, notifyTicketStateChanged, removeDemoTicketRef, saveDemoIdentity, savePersistedMockState,
} from '@/lib/storage';
import { smcCatalog } from '@/data/smc-catalog';
import { demoLocations } from '@/data/smc-locations';

const SIMULATED_LATENCY_MS = 120;
const ACTIVE_TICKET_CAP = 3;
const ACTIVE_STATUSES = new Set<Ticket['status']>(['WAITING', 'CALLED', 'SERVING']);
const wait = (ms = SIMULATED_LATENCY_MS) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const makeId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : uuidv4());
const businessDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const TOKEN_PREFIX: Record<string, string> = {
  'birth-certificate': 'BD', 'death-certificate': 'DT', 'property-tax': 'TX',
  'holding-mutation': 'HM', 'trade-license-new': 'TL', 'trade-license-renewal': 'TR',
  'residential-certificate': 'RC', 'income-certificate': 'IC', 'no-objection-certificate': 'NC',
  'building-plan-sanction': 'BP', 'site-approval': 'SA', 'road-repair': 'PW',
  drainage: 'DR', 'street-light-fault': 'SL', 'water-connection-domestic': 'WD',
  'water-connection-commercial': 'WC', 'pension-enquiry': 'PE', 'social-assistance': 'SA',
  'rupashree-enquiry': 'RU', 'solid-waste': 'SW', 'cesspool-service': 'CS',
  'market-rent': 'MR', 'stall-mutation': 'SM', 'fee-payment': 'FP', 'guesthouse-booking': 'GH',
};

interface MockQueue {
  key: string;
  queueDate: string;
  serviceId: string;
  locationId: string;
  nextTokenNumber: number;
  queueVersion: number;
  counterIds: string[];
}
interface MockCounter extends Counter { isPaused: boolean; }
interface MockTicket extends Ticket {
  ticketId: string;
  queueKey: string;
  serviceSlug: string;
}
interface PersistedMockState {
  version: 3;
  queues: Record<string, MockQueue>;
  counters: Record<string, MockCounter>;
  tickets: Record<string, MockTicket>;
  idempotency: Record<string, string>;
}

type QueueHandler = (snapshot: QueueSnapshot) => void;
type TicketHandler = (ticket: Ticket) => void;
type CounterHandler = (counter: Counter) => void;
const queueHandlers = new Map<string, Set<QueueHandler>>();
const ticketHandlers = new Map<string, Set<TicketHandler>>();
const counterHandlers = new Map<string, Set<CounterHandler>>();

const makeQueueKey = (serviceId: string, locationId: string, queueDate = businessDate()) => `${queueDate}::${locationId}::${serviceId}`;
function getServiceRecord(serviceId: string) {
  return smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ department, service })))
    .find(({ service }) => service.id === serviceId || service.apiServiceRef === serviceId);
}
function serviceAverageMinutes(serviceId: string): number {
  return getServiceRecord(serviceId)?.service.avgServiceMinutes ?? 5;
}
function createInitialState(): PersistedMockState {
  return { version: 3, queues: {}, counters: {}, tickets: {}, idempotency: {} };
}

function seedMissingQueues(state: PersistedMockState): PersistedMockState {
  // Remove records left by earlier multi-location prototypes so dashboards,
  // My Queues and operator counters all stay strictly Head Office-only.
  for (const [key, queue] of Object.entries(state.queues)) {
    const service = getServiceRecord(queue.serviceId)?.service;
    if (queue.locationId !== 'head-office' || !service?.locationIds.includes('head-office') || !service.queueEnabled) {
      delete state.queues[key];
    }
  }
  const validQueueKeys = new Set(Object.keys(state.queues));
  for (const [ticketId, ticket] of Object.entries(state.tickets)) {
    if (!validQueueKeys.has(ticket.queueKey)) {
      delete state.tickets[ticketId];
      removeDemoTicketRef(ticket.publicId);
    }
  }
  const existingPublicIds = new Set(Object.values(state.tickets).map((ticket) => ticket.publicId));
  for (const publicId of getDemoTicketRefs()) {
    if (!existingPublicIds.has(publicId)) removeDemoTicketRef(publicId);
  }
  const validCounterIds = new Set(Object.values(state.queues).flatMap((queue) => queue.counterIds));
  for (const counterId of Object.keys(state.counters)) {
    if (!validCounterIds.has(counterId)) delete state.counters[counterId];
  }
  for (const [key, publicId] of Object.entries(state.idempotency)) {
    if (!Object.values(state.tickets).some((ticket) => ticket.publicId === publicId)) delete state.idempotency[key];
  }

  for (const department of smcCatalog.departments) {
    for (const service of department.citizenServices) {
      if (!service.queueEnabled) continue;
      for (const locationId of service.locationIds) {
        const location = demoLocations.find((item) => item.id === locationId);
        if (!location) continue;
        const queueDate = businessDate();
        const key = makeQueueKey(service.id, locationId, queueDate);
        if (state.queues[key]) continue;
        const counterIds: string[] = [];
        const count = service.id === 'birth-certificate' || service.id === 'property-tax' ? 3 : 2;
        for (let index = 1; index <= count; index += 1) {
          const counterId = makeId();
          counterIds.push(counterId);
          state.counters[counterId] = {
            counterId, serviceId: service.id, locationId,
            name: `${location.name} · Desk ${String(index).padStart(2, '0')}`,
            status: 'AVAILABLE', isPaused: false,
            createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
          };
        }
        state.queues[key] = {
          key, queueDate, serviceId: service.id, locationId,
          nextTokenNumber: 1, queueVersion: 0, counterIds,
        };
      }
    }
  }
  return state;
}

function loadOrCreateState(): PersistedMockState {
  const persisted = getPersistedMockState<PersistedMockState>();
  const usable = persisted && persisted.version === 3 && persisted.queues && persisted.counters && persisted.tickets
    ? persisted : createInitialState();
  return seedMissingQueues(usable);
}

function closePreviousBusinessDayTickets(state: PersistedMockState): void {
  const today = businessDate();
  const now = new Date().toISOString();
  const changedQueues = new Set<string>();
  Object.values(state.tickets).forEach((ticket) => {
    if (ticket.queueDate === today || !ACTIVE_STATUSES.has(ticket.status)) return;
    ticket.status = 'CANCELLED';
    ticket.cancelledAt = now;
    ticket.updatedAt = now;
    ticket.position = null;
    ticket.peopleAhead = null;
    ticket.etaMinutes = null;
    const queue = state.queues[ticket.queueKey];
    if (queue) changedQueues.add(queue.key);
    const counterId = ticket.counter?.counterId;
    if (counterId && state.counters[counterId]?.status === 'OCCUPIED') {
      state.counters[counterId].status = 'AVAILABLE';
      state.counters[counterId].updatedAt = now;
    }
  });
  changedQueues.forEach((key) => {
    const queue = state.queues[key];
    if (!queue) return;
    queue.queueVersion += 1;
    Object.values(state.tickets).filter((ticket) => ticket.queueKey === key).forEach((ticket) => {
      ticket.queueVersion = queue.queueVersion;
    });
  });
}

function sortedQueueTickets(state: PersistedMockState, queue: MockQueue): MockTicket[] {
  return Object.values(state.tickets)
    .filter((ticket) => ticket.queueKey === queue.key)
    .sort((a, b) => {
      const byCreatedAt = a.createdAt.localeCompare(b.createdAt);
      if (byCreatedAt !== 0) return byCreatedAt;
      const aNumber = Number(a.tokenLabel.match(/(\d+)$/)?.[1] ?? 0);
      const bNumber = Number(b.tokenLabel.match(/(\d+)$/)?.[1] ?? 0);
      return aNumber - bNumber;
    });
}

function availableCounters(state: PersistedMockState, queue: MockQueue): MockCounter[] {
  return queue.counterIds.map((id) => state.counters[id]).filter((counter): counter is MockCounter => Boolean(counter));
}

function snapshotFor(state: PersistedMockState, queue: MockQueue): QueueSnapshot {
  const counters = availableCounters(state, queue);
  const tickets = sortedQueueTickets(state, queue);
  const waiting = tickets.filter((ticket) => ticket.status === 'WAITING');
  const serving = tickets.filter((ticket) => ticket.status === 'CALLED' || ticket.status === 'SERVING');
  return {
    serviceId: queue.serviceId,
    locationId: queue.locationId,
    queueDate: queue.queueDate,
    queueVersion: queue.queueVersion,
    waitingCount: waiting.length,
    // Follows the playbook: active counter = any counter that is not OFFLINE.
    activeCounters: counters.filter((counter) => counter.status !== 'OFFLINE' && !(counter.isPaused && counter.status === 'AVAILABLE')).length,
    availableCounters: counters.filter((counter) => counter.status === 'AVAILABLE' && !counter.isPaused).length,
    currentlyServing: serving.map((ticket) => ({
      tokenLabel: ticket.tokenLabel,
      counterName: ticket.counter?.counterName ?? 'Unassigned counter',
      status: ticket.status as 'CALLED' | 'SERVING',
    })),
    nextTokens: waiting.slice(0, 6).map((ticket) => ({ tokenLabel: ticket.tokenLabel, status: ticket.status })),
  };
}

function emitQueue(key: string, snapshot: QueueSnapshot): void { queueHandlers.get(key)?.forEach((handler) => handler(clone(snapshot))); }
function emitTicket(publicId: string, ticket: Ticket): void { ticketHandlers.get(publicId)?.forEach((handler) => handler(clone(ticket))); }
function emitCounter(key: string, counter: Counter): void { counterHandlers.get(key)?.forEach((handler) => handler(clone(counter))); }

export class MockSmartQApi implements SmartQApi {
  readonly mode = 'mock' as const;
  private connected = true;
  private state: PersistedMockState;

  constructor() {
    this.state = loadOrCreateState();
    closePreviousBusinessDayTickets(this.state);
    savePersistedMockState(this.state);
    if (!getDemoIdentity()) {
      saveDemoIdentity({ id: makeId(), label: 'Citizen', createdAt: new Date().toISOString() });
    }
  }

  get connectionState(): ConnectionState { return this.connected ? 'live' : 'offline'; }

  private persist(): void { savePersistedMockState(this.state); }
  private queueFor(serviceId: string, locationId?: string): MockQueue {
    const record = getServiceRecord(serviceId);
    if (!record || !record.service.queueEnabled) throw new Error('This service is not configured for queue registration.');
    const selectedLocation = locationId ?? record.service.locationIds[0];
    if (!selectedLocation || !record.service.locationIds.includes(selectedLocation)) {
      const error = new Error('This service is not available at the selected SMC location.') as Error & { code?: string };
      error.code = 'SERVICE_NOT_AT_LOCATION';
      throw error;
    }
    const key = makeQueueKey(record.service.id, selectedLocation, businessDate());
    const queue = this.state.queues[key];
    if (!queue) throw new Error('Queue configuration has not been seeded for this location.');
    return queue;
  }
  private ticketByIdentifier(ticketIdentifier: string): MockTicket | undefined {
    return this.state.tickets[ticketIdentifier] ?? Object.values(this.state.tickets).find((ticket) => ticket.ticketId === ticketIdentifier);
  }
  private activeCitizenTickets(): MockTicket[] {
    return getDemoTicketRefs().map((publicId) => this.state.tickets[publicId])
      .filter((ticket): ticket is MockTicket => Boolean(ticket && ACTIVE_STATUSES.has(ticket.status)));
  }
  private refreshQueue(queue: MockQueue): void {
    queue.queueVersion += 1;
    for (const ticket of sortedQueueTickets(this.state, queue)) {
      ticket.queueVersion = queue.queueVersion;
      if (ticket.status !== 'WAITING') continue;
    }
    this.persist();
    emitQueue(queue.key, snapshotFor(this.state, queue));
    sortedQueueTickets(this.state, queue).forEach((ticket) => emitTicket(ticket.publicId, ticket));
    notifyTicketStateChanged();
  }
  private recomputeQueue(queue: MockQueue): void {
    const tickets = sortedQueueTickets(this.state, queue);
    const waiting = tickets.filter((ticket) => ticket.status === 'WAITING');
    const activeCounters = availableCounters(this.state, queue).filter((counter) => counter.status !== 'OFFLINE' && !(counter.isPaused && counter.status === 'AVAILABLE')).length;
    const averageMinutes = serviceAverageMinutes(queue.serviceId);
    waiting.forEach((ticket, index) => {
      ticket.position = index + 1;
      ticket.peopleAhead = index;
      ticket.etaMinutes = activeCounters > 0 ? Math.ceil((index * averageMinutes) / activeCounters) : null;
    });
    tickets.filter((ticket) => ticket.status !== 'WAITING').forEach((ticket) => {
      ticket.position = null;
      ticket.peopleAhead = null;
      ticket.etaMinutes = null;
    });
    this.refreshQueue(queue);
  }
  private emitChangedCounter(queue: MockQueue, counter: MockCounter): void {
    this.persist();
    emitCounter(queue.key, counter);
  }

  async getServices(): Promise<ServiceWithMeta[]> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    return smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => {
      const locations = service.locationIds.map((id) => demoLocations.find((location) => location.id === id))
        .filter((location): location is NonNullable<typeof location> => Boolean(location));
      const defaultLocation = locations[0] ?? null;
      let snapshot: QueueSnapshot | null = null;
      if (service.queueEnabled && defaultLocation) {
        const queue = this.state.queues[makeQueueKey(service.id, defaultLocation.id, businessDate())];
        if (queue) snapshot = snapshotFor(this.state, queue);
      }
      return { service, department, location: defaultLocation, locations, snapshot };
    }));
  }

  async getService(serviceId: string): Promise<ServiceWithMeta> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const record = getServiceRecord(serviceId);
    if (!record) throw new Error('Service not found.');
    const locations = record.service.locationIds.map((id) => demoLocations.find((location) => location.id === id))
      .filter((location): location is NonNullable<typeof location> => Boolean(location));
    const defaultLocation = locations[0] ?? null;
    const queue = record.service.queueEnabled && defaultLocation
      ? this.state.queues[makeQueueKey(record.service.id, defaultLocation.id, businessDate())] : undefined;
    return { service: record.service, department: record.department, location: defaultLocation, locations, snapshot: queue ? snapshotFor(this.state, queue) : null };
  }

  async getQueueSnapshot(serviceId: string, locationId?: string): Promise<QueueSnapshot> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const queue = this.queueFor(serviceId, locationId);
    return snapshotFor(this.state, queue);
  }

  async createTicket(serviceId: string, idempotencyKey: string, locationId?: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    if (!idempotencyKey.trim()) throw new Error('An idempotency key is required.');
    const previousPublicId = this.state.idempotency[idempotencyKey];
    if (previousPublicId && this.state.tickets[previousPublicId]) return clone(this.state.tickets[previousPublicId]);

    const queue = this.queueFor(serviceId, locationId);
    const active = this.activeCitizenTickets();
    if (active.length >= ACTIVE_TICKET_CAP) {
      const error = new Error(`You already have ${ACTIVE_TICKET_CAP} active queues. Leave or complete one before joining another.`) as Error & { code?: string };
      error.code = 'MAX_ACTIVE_TICKETS_REACHED';
      throw error;
    }
    const { service, department } = getServiceRecord(queue.serviceId)!;
    const number = queue.nextTokenNumber;
    queue.nextTokenNumber += 1; // never roll this back, even when a ticket is later cancelled/skipped.
    const now = new Date().toISOString();
    const ticket: MockTicket = {
      ticketId: makeId(), publicId: makeId(), serviceId: queue.serviceId, locationId: queue.locationId,
      serviceName: service.name, departmentName: department.name,
      queueDate: businessDate(), tokenLabel: `${TOKEN_PREFIX[service.id] ?? 'Q'}-${String(number).padStart(3, '0')}`,
      status: 'WAITING', position: null, peopleAhead: null, etaMinutes: null, counter: null,
      createdAt: now, updatedAt: now, calledAt: null, startedAt: null, completedAt: null,
      skippedAt: null, cancelledAt: null, queueVersion: queue.queueVersion,
      queueKey: queue.key, serviceSlug: service.slug,
    };
    this.state.tickets[ticket.publicId] = ticket;
    this.state.idempotency[idempotencyKey] = ticket.publicId;
    addDemoTicketRef(ticket.publicId);
    this.recomputeQueue(queue);
    return clone(ticket);
  }

  async getTicket(publicId: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const ticket = this.state.tickets[publicId];
    if (!ticket) throw new Error('Ticket not found. Check the ticket link and try again.');
    return clone(ticket);
  }

  async getMyTickets(): Promise<Ticket[]> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    return getDemoTicketRefs()
      .map((publicId) => this.state.tickets[publicId])
      .filter((ticket): ticket is MockTicket => Boolean(ticket))
      .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
      .map((ticket) => clone(ticket));
  }

  async cancelTicket(publicId: string, idempotencyKey: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    if (!idempotencyKey.trim()) throw new Error('An idempotency key is required.');
    const ticket = this.state.tickets[publicId];
    if (!ticket) throw new Error('Ticket not found.');
    const prior = this.state.idempotency[idempotencyKey];
    if (prior === publicId && ticket.status === 'CANCELLED') return clone(ticket);
    if (ticket.status !== 'WAITING') {
      const error = new Error('Only a WAITING ticket can be left. Once called, please contact the operator.') as Error & { code?: string };
      error.code = 'INVALID_TICKET_TRANSITION';
      throw error;
    }
    ticket.status = 'CANCELLED';
    ticket.cancelledAt = new Date().toISOString();
    ticket.updatedAt = ticket.cancelledAt;
    this.state.idempotency[idempotencyKey] = publicId;
    const queue = this.state.queues[ticket.queueKey];
    this.recomputeQueue(queue);
    return clone(ticket);
  }

  async getAdminDashboard(): Promise<AdminDashboard> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const today = businessDate();
    const currentQueues = Object.values(this.state.queues).filter((queue) => queue.queueDate === today);
    const services = currentQueues.map((queue) => {
      const record = getServiceRecord(queue.serviceId);
      const tickets = sortedQueueTickets(this.state, queue);
      const counters = availableCounters(this.state, queue);
      return {
        serviceId: queue.serviceId,
        serviceName: `${record?.service.name ?? queue.serviceId} · ${demoLocations.find((l) => l.id === queue.locationId)?.name ?? queue.locationId}`,
        waitingCount: tickets.filter((ticket) => ticket.status === 'WAITING').length,
        activeCounters: counters.filter((counter) => counter.status !== 'OFFLINE' && !(counter.isPaused && counter.status === 'AVAILABLE')).length,
        availableCounters: counters.filter((counter) => counter.status === 'AVAILABLE' && !counter.isPaused).length,
      };
    });
    const allTickets = Object.values(this.state.tickets).filter((ticket) => ticket.queueDate === today);
    const currentCounterIds = new Set(currentQueues.flatMap((queue) => queue.counterIds));
    const currentCounters = [...currentCounterIds].map((id) => this.state.counters[id]).filter((counter): counter is MockCounter => Boolean(counter));
    return {
      generatedAt: new Date().toISOString(),
      servicesCount: new Set(currentQueues.map((queue) => queue.serviceId)).size,
      waitingCount: allTickets.filter((ticket) => ticket.status === 'WAITING').length,
      servingCount: allTickets.filter((ticket) => ticket.status === 'SERVING').length,
      completedToday: allTickets.filter((ticket) => ticket.status === 'COMPLETED').length,
      activeCounters: currentCounters.filter((counter) => counter.status !== 'OFFLINE' && !(counter.isPaused && counter.status === 'AVAILABLE')).length,
      services,
    };
  }

  async getAdminQueue(serviceId: string, locationId?: string): Promise<{ counters: Counter[]; tickets: Ticket[] }> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const queue = this.queueFor(serviceId, locationId);
    const counters = availableCounters(this.state, queue).map((counter) => clone(counter));
    const tickets = sortedQueueTickets(this.state, queue).map((ticket) => clone(ticket));
    return { counters, tickets };
  }

  async callNext(serviceId: string, counterId: string, idempotencyKey: string, locationId?: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    if (!idempotencyKey.trim()) throw new Error('An idempotency key is required.');
    const queue = this.queueFor(serviceId, locationId);
    const counter = this.state.counters[counterId];
    if (!counter || counter.serviceId !== queue.serviceId || counter.locationId !== queue.locationId) throw new Error('Selected counter does not belong to this service and office.');
    const prior = this.state.idempotency[idempotencyKey];
    // A retried request must resolve to its original ticket even if that call
    // has since changed the counter from AVAILABLE to OCCUPIED.
    if (prior && this.state.tickets[prior]) return clone(this.state.tickets[prior]);
    if (counter.status !== 'AVAILABLE' || counter.isPaused) {
      const error = new Error('This counter is not available to call another visitor.') as Error & { code?: string };
      error.code = 'COUNTER_BUSY';
      throw error;
    }
    const next = sortedQueueTickets(this.state, queue).find((ticket) => ticket.status === 'WAITING');
    if (!next) {
      const error = new Error('There are no waiting visitors in this queue.') as Error & { code?: string };
      error.code = 'QUEUE_EMPTY';
      throw error;
    }
    const now = new Date().toISOString();
    next.status = 'CALLED';
    next.counter = { counterId: counter.counterId, counterName: counter.name };
    next.calledAt = now;
    next.updatedAt = now;
    counter.status = 'OCCUPIED';
    counter.updatedAt = now;
    this.state.idempotency[idempotencyKey] = next.publicId;
    this.emitChangedCounter(queue, counter);
    this.recomputeQueue(queue);
    return clone(next);
  }

  async startTicket(ticketIdentifier: string, counterId: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const ticket = this.ticketByIdentifier(ticketIdentifier);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status !== 'CALLED' || ticket.counter?.counterId !== counterId) {
      const error = new Error('Only the CALLED ticket assigned to this counter can be started.') as Error & { code?: string };
      error.code = 'INVALID_TICKET_TRANSITION';
      throw error;
    }
    ticket.status = 'SERVING';
    ticket.startedAt = new Date().toISOString();
    ticket.updatedAt = ticket.startedAt;
    this.recomputeQueue(this.state.queues[ticket.queueKey]);
    return clone(ticket);
  }

  async completeTicket(ticketIdentifier: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const ticket = this.ticketByIdentifier(ticketIdentifier);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status !== 'SERVING') {
      const error = new Error('Only a SERVING ticket can be completed.') as Error & { code?: string };
      error.code = 'INVALID_TICKET_TRANSITION';
      throw error;
    }
    ticket.status = 'COMPLETED';
    ticket.completedAt = new Date().toISOString();
    ticket.updatedAt = ticket.completedAt;
    this.releaseAssignedCounter(ticket);
    this.recomputeQueue(this.state.queues[ticket.queueKey]);
    return clone(ticket);
  }

  async skipTicket(ticketIdentifier: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const ticket = this.ticketByIdentifier(ticketIdentifier);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status !== 'CALLED') {
      const error = new Error('Only a CALLED ticket can be skipped.') as Error & { code?: string };
      error.code = 'INVALID_TICKET_TRANSITION';
      throw error;
    }
    ticket.status = 'SKIPPED';
    ticket.skippedAt = new Date().toISOString();
    ticket.updatedAt = ticket.skippedAt;
    this.releaseAssignedCounter(ticket);
    this.recomputeQueue(this.state.queues[ticket.queueKey]);
    return clone(ticket);
  }

  async recallPrevious(serviceId: string, counterId: string, locationId?: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const queue = this.queueFor(serviceId, locationId);
    const counter = this.state.counters[counterId];
    if (!counter || counter.serviceId !== queue.serviceId || counter.locationId !== queue.locationId) {
      throw new Error('Selected counter does not belong to this service and Head Office.');
    }
    if (counter.status === 'OFFLINE' || counter.isPaused) {
      throw new Error('Bring this counter online and resume it before recalling a customer.');
    }
    const queueTickets = sortedQueueTickets(this.state, queue);
    const previous = queueTickets
      .filter((ticket) => ticket.status === 'COMPLETED' && ticket.counter?.counterId === counterId && ticket.completedAt)
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))[0];
    if (!previous) throw new Error('There is no previously completed customer to recall at this counter.');

    const current = queueTickets.find((ticket) =>
      ticket.counter?.counterId === counterId && (ticket.status === 'CALLED' || ticket.status === 'SERVING'));
    if (current?.status === 'SERVING') {
      throw new Error('Finish the customer currently being served before recalling the previous customer.');
    }
    if (!current && counter.status !== 'AVAILABLE') {
      throw new Error('This counter is not available to recall the previous customer.');
    }

    const now = new Date().toISOString();
    // If a new customer has only just been called, return them to the waiting
    // line before recalling the previous completed customer. This makes the
    // Previous control useful even when there are other people in the queue.
    if (current) {
      current.status = 'WAITING';
      current.counter = null;
      current.calledAt = null;
      current.startedAt = null;
      current.updatedAt = now;
    }
    previous.status = 'CALLED';
    previous.calledAt = now;
    previous.startedAt = null;
    previous.completedAt = null;
    previous.updatedAt = now;
    counter.status = 'OCCUPIED';
    counter.updatedAt = now;
    this.emitChangedCounter(queue, counter);
    this.recomputeQueue(queue);
    return clone(previous);
  }

  async adminCancelTicket(ticketIdentifier: string): Promise<Ticket> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const ticket = this.ticketByIdentifier(ticketIdentifier);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status !== 'WAITING') {
      const error = new Error('Only a WAITING ticket can be cancelled by an operator.') as Error & { code?: string };
      error.code = 'INVALID_TICKET_TRANSITION';
      throw error;
    }
    ticket.status = 'CANCELLED';
    ticket.cancelledAt = new Date().toISOString();
    ticket.updatedAt = ticket.cancelledAt;
    this.recomputeQueue(this.state.queues[ticket.queueKey]);
    return clone(ticket);
  }

  private releaseAssignedCounter(ticket: MockTicket): void {
    if (!ticket.counter) return;
    const counter = this.state.counters[ticket.counter.counterId];
    const queue = this.state.queues[ticket.queueKey];
    if (counter && counter.status !== 'OFFLINE') {
      counter.status = 'AVAILABLE';
      counter.updatedAt = new Date().toISOString();
      this.emitChangedCounter(queue, counter);
    }
  }

  async updateCounter(counterId: string, patch: { status?: Counter['status'] }): Promise<Counter> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const counter = this.state.counters[counterId];
    if (!counter) throw new Error('Counter not found.');
    if (patch.status) {
      if (!['AVAILABLE', 'OCCUPIED', 'OFFLINE'].includes(patch.status)) throw new Error('Unsupported counter status.');
      const assignedTicket = Object.values(this.state.tickets).find((ticket) => ticket.counter?.counterId === counterId && ACTIVE_STATUSES.has(ticket.status));
      if (assignedTicket && patch.status !== 'OCCUPIED') {
        throw new Error('Complete or skip the assigned ticket before changing this counter to another status.');
      }
      if (!assignedTicket && patch.status === 'OCCUPIED') {
        throw new Error('A counter becomes OCCUPIED only when Call Next assigns a ticket.');
      }
      if (counter.isPaused && patch.status === 'OCCUPIED') {
        throw new Error('Resume this counter before assigning a visitor.');
      }
      counter.status = patch.status;
    }
    counter.updatedAt = new Date().toISOString();
    const queue = Object.values(this.state.queues).find((item) => item.counterIds.includes(counterId));
    if (queue) {
      this.emitChangedCounter(queue, counter);
      this.recomputeQueue(queue);
    }
    return clone(counter);
  }

  async pauseCounter(counterId: string): Promise<Counter> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const counter = this.state.counters[counterId];
    if (!counter) throw new Error('Counter not found.');
    if (counter.status === 'OFFLINE') throw new Error('An offline counter cannot be paused.');
    counter.isPaused = true;
    counter.updatedAt = new Date().toISOString();
    const queue = Object.values(this.state.queues).find((item) => item.counterIds.includes(counterId));
    if (queue) {
      this.emitChangedCounter(queue, counter);
      this.recomputeQueue(queue);
    }
    return clone(counter);
  }

  async resumeCounter(counterId: string): Promise<Counter> {
    await wait();
    if (!this.connected) throw new Error('Connection unavailable. Reconnect and try again.');
    const counter = this.state.counters[counterId];
    if (!counter) throw new Error('Counter not found.');
    if (counter.status === 'OFFLINE') throw new Error('Bring the counter online before resuming it.');
    counter.isPaused = false;
    counter.updatedAt = new Date().toISOString();
    const queue = Object.values(this.state.queues).find((item) => item.counterIds.includes(counterId));
    if (queue) {
      this.emitChangedCounter(queue, counter);
      this.recomputeQueue(queue);
    }
    return clone(counter);
  }

  subscribeQueue(serviceId: string, handler: (snapshot: QueueSnapshot) => void, locationId?: string): () => void {
    const queue = this.queueFor(serviceId, locationId);
    if (!queueHandlers.has(queue.key)) queueHandlers.set(queue.key, new Set());
    queueHandlers.get(queue.key)!.add(handler);
    handler(snapshotFor(this.state, queue));
    return () => queueHandlers.get(queue.key)?.delete(handler);
  }

  subscribeTicket(publicId: string, handler: (ticket: Ticket) => void, _serviceId?: string, _locationId?: string): () => void {
    if (!ticketHandlers.has(publicId)) ticketHandlers.set(publicId, new Set());
    ticketHandlers.get(publicId)!.add(handler);
    const ticket = this.state.tickets[publicId];
    if (ticket) handler(clone(ticket));
    return () => ticketHandlers.get(publicId)?.delete(handler);
  }

  subscribeCounter(serviceId: string, handler: (counter: Counter) => void, locationId?: string): () => void {
    const queue = this.queueFor(serviceId, locationId);
    if (!counterHandlers.has(queue.key)) counterHandlers.set(queue.key, new Set());
    counterHandlers.get(queue.key)!.add(handler);
    availableCounters(this.state, queue).forEach((counter) => handler(clone(counter)));
    return () => counterHandlers.get(queue.key)?.delete(handler);
  }

  simulateDisconnect(): void { this.connected = false; }
  simulateReconnect(): void {
    this.connected = true;
    Object.values(this.state.queues).forEach((queue) => emitQueue(queue.key, snapshotFor(this.state, queue)));
  }

  async resetDemoData(): Promise<void> {
    await wait();
    this.state = seedMissingQueues(createInitialState());
    clearDemoTicketRefs();
    clearDemoWorkstation();
    this.persist();
    Object.values(this.state.queues).forEach((queue) => emitQueue(queue.key, snapshotFor(this.state, queue)));
  }
}
