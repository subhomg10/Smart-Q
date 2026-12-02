/* SMART-Q frontend data contract.
   MockSmartQApi and HttpSmartQApi implement this view-model interface. */

import type {
  QueueSnapshot, Ticket, Counter, AdminDashboard, ServiceWithMeta, ConnectionState,
} from '@/types/domain';

export interface SmartQApi {
  readonly mode: 'mock' | 'api';
  readonly connectionState: ConnectionState;

  getServices(): Promise<ServiceWithMeta[]>;
  getService(serviceId: string): Promise<ServiceWithMeta>;
  getQueueSnapshot(serviceId: string, locationId?: string): Promise<QueueSnapshot>;

  createTicket(serviceId: string, idempotencyKey: string, locationId?: string): Promise<Ticket>;
  getTicket(publicId: string): Promise<Ticket>;
  getMyTickets(): Promise<Ticket[]>;
  cancelTicket(publicId: string, idempotencyKey: string): Promise<Ticket>;

  getAdminDashboard(): Promise<AdminDashboard>;
  getAdminQueue(serviceId: string, locationId?: string): Promise<{ counters: Counter[]; tickets: Ticket[] }>;
  callNext(serviceId: string, counterId: string, idempotencyKey: string, locationId?: string): Promise<Ticket>;
  startTicket(ticketId: string, counterId: string): Promise<Ticket>;
  completeTicket(ticketId: string): Promise<Ticket>;
  skipTicket(ticketId: string): Promise<Ticket>;
  /** Recall the most recently completed visitor for this counter (prototype/mock only). */
  recallPrevious(serviceId: string, counterId: string, locationId?: string): Promise<Ticket>;
  adminCancelTicket(ticketId: string): Promise<Ticket>;
  updateCounter(counterId: string, patch: { status?: Counter['status'] }): Promise<Counter>;

  /** Proposed mock-only pause control; not part of the current shared backend contract. */
  pauseCounter(counterId: string): Promise<Counter>;
  resumeCounter(counterId: string): Promise<Counter>;

  subscribeQueue(serviceId: string, handler: (snapshot: QueueSnapshot) => void, locationId?: string): () => void;
  subscribeTicket(publicId: string, handler: (ticket: Ticket) => void, serviceId?: string, locationId?: string): () => void;
  subscribeCounter(serviceId: string, handler: (counter: Counter) => void, locationId?: string): () => void;

  resetDemoData(): Promise<void>;
}
