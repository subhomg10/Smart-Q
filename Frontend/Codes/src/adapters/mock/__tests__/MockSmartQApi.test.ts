import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MockSmartQApi } from '@/adapters/mock/MockSmartQApi';
import { smcCatalog } from '@/data/smc-catalog';


describe('MockSmartQApi', () => {
  let api: MockSmartQApi;
  beforeEach(async () => {
    localStorage.clear();
    api = new MockSmartQApi();
    await api.resetDemoData();
  });

  it('limits the prototype catalogue to SMC Head Office services', () => {
    expect(smcCatalog.locations.map((location) => location.id)).toEqual(['head-office']);
    const services = smcCatalog.departments.flatMap((department) => department.citizenServices);
    expect(services.length).toBeGreaterThan(0);
    expect(services.every((service) => service.locationIds.length === 1 && service.locationIds[0] === 'head-office')).toBe(true);
    expect(smcCatalog.departments.some((department) => department.name === "Commissioner's Office")).toBe(false);
  });

  it('creates a waiting ticket with a unique token and records a public reference', async () => {
    const service = (await api.getServices()).find((entry) => entry.service.id === 'property-tax')!;
    const locationId = service.service.locationIds[0];
    const ticket = await api.createTicket(service.service.id, 'create-001', locationId);
    expect(ticket.tokenLabel).toMatch(/^[A-Z]{1,3}-\d{3,6}$/);
    expect(ticket.status).toBe('WAITING');
    expect(ticket.position).toBe(1);
    expect(ticket.peopleAhead).toBe(0);
    expect(localStorage.getItem('smartq:demo:ticketRefs:v2')).toContain(ticket.publicId);
  });

  it('returns the same ticket for a repeated idempotency key', async () => {
    const serviceId = 'property-tax';
    const locationId = 'head-office';
    const first = await api.createTicket(serviceId, 'same-request-key', locationId);
    const retry = await api.createTicket(serviceId, 'same-request-key', locationId);
    expect(retry.publicId).toBe(first.publicId);
    expect(retry.tokenLabel).toBe(first.tokenLabel);
  });

  it('enforces a maximum of three simultaneous active tickets', async () => {
    const services = (await api.getServices()).filter((entry) => entry.service.queueEnabled);
    const firstThree = services.slice(0, 3);
    for (const [index, entry] of firstThree.entries()) {
      await api.createTicket(entry.service.id, `cap-${index}`, entry.service.locationIds[0]);
    }
    const fourth = services[3];
    await expect(api.createTicket(fourth.service.id, 'cap-four', fourth.service.locationIds[0]))
      .rejects.toMatchObject({ code: 'MAX_ACTIVE_TICKETS_REACHED' });
  });

  it('dispatches a state-change event so the My Queues badge updates immediately', async () => {
    const handler = vi.fn();
    window.addEventListener('smartq:ticket-state-changed', handler);
    try {
      await api.createTicket('property-tax', 'badge-state-create', 'head-office');
      expect(handler).toHaveBeenCalled();
    } finally {
      window.removeEventListener('smartq:ticket-state-changed', handler);
    }
  });

  it('allows another ticket after a waiting ticket is cancelled without reusing its token', async () => {
    const first = await api.createTicket('property-tax', 'leave-first', 'head-office');
    const cancelled = await api.cancelTicket(first.publicId, 'leave-once');
    expect(cancelled.status).toBe('CANCELLED');
    const next = await api.createTicket('property-tax', 'join-after-leave', 'head-office');
    expect(next.status).toBe('WAITING');
    expect(first.tokenLabel).toBe('TX-001');
    expect(next.tokenLabel).toBe('TX-002');
  });

  it('recomputes the remaining waiting positions after a visitor leaves', async () => {
    const first = await api.createTicket('property-tax', 'leave-position-1', 'head-office');
    const second = await api.createTicket('property-tax', 'leave-position-2', 'head-office');
    const third = await api.createTicket('property-tax', 'leave-position-3', 'head-office');
    await api.cancelTicket(first.publicId, 'leave-position-cancel');
    expect((await api.getTicket(second.publicId)).position).toBe(1);
    expect((await api.getTicket(third.publicId)).position).toBe(2);
    expect((await api.getQueueSnapshot('property-tax', 'head-office')).waitingCount).toBe(2);
  });

  it('retains ticket and queue data after a new adapter instance is created', async () => {
    const first = await api.createTicket('property-tax', 'persist-ticket', 'head-office');
    const newInstance = new MockSmartQApi();
    const restored = await newInstance.getTicket(first.publicId);
    expect(restored.tokenLabel).toBe(first.tokenLabel);
    const next = await newInstance.createTicket('property-tax', 'persist-next', 'head-office');
    expect(next.tokenLabel).not.toBe(first.tokenLabel);
    expect(Number(next.tokenLabel.split('-')[1])).toBe(Number(first.tokenLabel.split('-')[1]) + 1);
  });

  it('does not create or expose queues for borough offices in the Head Office prototype', async () => {
    await api.createTicket('property-tax', 'location-head', 'head-office');
    await expect(api.createTicket('property-tax', 'location-b1', 'borough-i'))
      .rejects.toMatchObject({ code: 'SERVICE_NOT_AT_LOCATION' });
    await expect(api.getQueueSnapshot('property-tax', 'borough-i'))
      .rejects.toMatchObject({ code: 'SERVICE_NOT_AT_LOCATION' });
    expect((await api.getQueueSnapshot('property-tax', 'head-office')).waitingCount).toBe(1);
  });

  it('uses the playbook ETA formula and counts active (not offline) counters', async () => {
    const service = (await api.getServices()).find((entry) => entry.service.id === 'property-tax')!;
    const locationId = 'head-office';
    const ticket1 = await api.createTicket(service.service.id, 'eta-1', locationId);
    const ticket2 = await api.createTicket(service.service.id, 'eta-2', locationId);
    const ticket3 = await api.createTicket(service.service.id, 'eta-3', locationId);
    const queue = await api.getAdminQueue(service.service.id, locationId);
    const activeCounters = queue.counters.filter((counter) => counter.status !== 'OFFLINE').length;
    const snapshot = await api.getQueueSnapshot(service.service.id, locationId);
    const third = await api.getTicket(ticket3.publicId);
    const avg = service.service.avgServiceMinutes ?? 5;
    expect(snapshot.activeCounters).toBe(activeCounters);
    expect(third.position).toBe(3);
    expect(third.peopleAhead).toBe(2);
    expect(third.etaMinutes).toBe(Math.ceil((2 * avg) / activeCounters));
    expect(ticket1.position).toBe(1);
    expect(ticket2.position).toBe(2);
  });

  it('moves the next waiting ticket to position one after call-next', async () => {
    await api.createTicket('property-tax', 'position-1', 'head-office');
    const second = await api.createTicket('property-tax', 'position-2', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    await api.callNext('property-tax', counter.counterId, 'call-first', 'head-office');
    const refreshed = await api.getTicket(second.publicId);
    expect(refreshed.position).toBe(1);
    expect(refreshed.peopleAhead).toBe(0);
  });

  it('follows the CALLED → SERVING → COMPLETED lifecycle and releases the counter', async () => {
    const ticket = await api.createTicket('property-tax', 'lifecycle-create', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    const called = await api.callNext('property-tax', counter.counterId, 'lifecycle-call', 'head-office');
    expect(called.ticketId).toBeTruthy();
    const serving = await api.startTicket(called.ticketId!, counter.counterId);
    expect(serving.status).toBe('SERVING');
    const completed = await api.completeTicket(serving.ticketId!);
    expect(completed.status).toBe('COMPLETED');
    const after = await api.getAdminQueue('property-tax', 'head-office');
    expect(after.counters.find((item) => item.counterId === counter.counterId)?.status).toBe('AVAILABLE');
    expect((await api.getTicket(ticket.publicId)).status).toBe('COMPLETED');
  });


  it('recalls the most recently completed visitor to the same counter', async () => {
    const first = await api.createTicket('property-tax', 'previous-first', 'head-office');
    await api.createTicket('property-tax', 'previous-second', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    const called = await api.callNext('property-tax', counter.counterId, 'previous-call-first', 'head-office');
    const serving = await api.startTicket(called.ticketId!, counter.counterId);
    await api.completeTicket(serving.ticketId!);

    // Calling the next visitor does not block Previous: that new CALLED
    // visitor is returned to WAITING while the last completed ticket is recalled.
    const nextCall = await api.callNext('property-tax', counter.counterId, 'previous-call-second', 'head-office');
    expect(nextCall.publicId).toBeTruthy();
    const recalled = await api.recallPrevious('property-tax', counter.counterId, 'head-office');
    expect(recalled.publicId).toBe(first.publicId);
    expect(recalled.status).toBe('CALLED');
    const returnedToQueue = await api.getTicket(nextCall.publicId);
    expect(returnedToQueue.status).toBe('WAITING');
    expect(returnedToQueue.counter).toBeNull();
    const after = await api.getAdminQueue('property-tax', 'head-office');
    expect(after.counters.find((item) => item.counterId === counter.counterId)?.status).toBe('OCCUPIED');
  });

  it('does not permit a visitor to leave after the ticket has been called', async () => {
    const ticket = await api.createTicket('property-tax', 'no-leave-create', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    await api.callNext('property-tax', counter.counterId, 'no-leave-call', 'head-office');
    await expect(api.cancelTicket(ticket.publicId, 'no-leave-attempt'))
      .rejects.toMatchObject({ code: 'INVALID_TICKET_TRANSITION' });
  });


  it('returns the original called ticket when the same Call Next request is retried', async () => {
    await api.createTicket('property-tax', 'retry-call-create', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    const first = await api.callNext('property-tax', counter.counterId, 'retry-call-key', 'head-office');
    const retry = await api.callNext('property-tax', counter.counterId, 'retry-call-key', 'head-office');
    expect(retry.publicId).toBe(first.publicId);
    expect(retry.status).toBe('CALLED');
  });

  it("starts a new daily token sequence and closes yesterday's still-active tickets", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-21T04:00:00.000Z'));
      const dayOneApi = new MockSmartQApi();
      const first = dayOneApi.createTicket('property-tax', 'day-one-first', 'head-office');
      await vi.advanceTimersByTimeAsync(250);
      const dayOneTicket = await first;
      expect(dayOneTicket.tokenLabel).toBe('TX-001');

      vi.setSystemTime(new Date('2026-11-22T04:00:00.000Z'));
      const dayTwoApi = new MockSmartQApi();
      const previousDayLookup = dayTwoApi.getTicket(dayOneTicket.publicId);
      await vi.advanceTimersByTimeAsync(250);
      const closedYesterday = await previousDayLookup;
      expect(closedYesterday.status).toBe('CANCELLED');
      const dayTwoCreate = dayTwoApi.createTicket('property-tax', 'day-two-first', 'head-office');
      await vi.advanceTimersByTimeAsync(250);
      const dayTwoTicket = await dayTwoCreate;
      expect(dayTwoTicket.tokenLabel).toBe('TX-001');
      expect(dayTwoTicket.queueDate).not.toBe(dayOneTicket.queueDate);
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows an idle counter to go OFFLINE and return to AVAILABLE', async () => {
    const before = await api.getAdminQueue('property-tax', 'head-office');
    const counter = before.counters.find((item) => item.status === 'AVAILABLE')!;
    const offline = await api.updateCounter(counter.counterId, { status: 'OFFLINE' });
    expect(offline.status).toBe('OFFLINE');
    const unavailableSnapshot = await api.getQueueSnapshot('property-tax', 'head-office');
    expect(unavailableSnapshot.activeCounters).toBe(before.counters.length - 1);
    const available = await api.updateCounter(counter.counterId, { status: 'AVAILABLE' });
    expect(available.status).toBe('AVAILABLE');
    const restoredSnapshot = await api.getQueueSnapshot('property-tax', 'head-office');
    expect(restoredSnapshot.activeCounters).toBe(before.counters.length);
  });

  it('does not allow an occupied counter to be taken OFFLINE', async () => {
    await api.createTicket('property-tax', 'counter-offline-create', 'head-office');
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters.find((item) => item.status === 'AVAILABLE')!;
    await api.callNext('property-tax', counter.counterId, 'counter-offline-call', 'head-office');
    await expect(api.updateCounter(counter.counterId, { status: 'OFFLINE' })).rejects.toThrow(/Complete or skip/);
  });

  it('pauses a counter without misusing the OFFLINE state', async () => {
    const { counters } = await api.getAdminQueue('property-tax', 'head-office');
    const counter = counters[0];
    const paused = await api.pauseCounter(counter.counterId);
    expect(paused.status).toBe('AVAILABLE');
    expect(paused.isPaused).toBe(true);
    const snapshot = await api.getQueueSnapshot('property-tax', 'head-office');
    expect(snapshot.availableCounters).toBe(counters.length - 1);
    await expect(api.callNext('property-tax', counter.counterId, 'paused-call', 'head-office'))
      .rejects.toMatchObject({ code: 'COUNTER_BUSY' });
    const resumed = await api.resumeCounter(counter.counterId);
    expect(resumed.status).toBe('AVAILABLE');
    expect(resumed.isPaused).toBe(false);
  });
});
