/* SMART-Q browser persistence. Contains demo-only queue state and opaque ticket references.
   Do not store real identity documents, passwords, JWT signing secrets or production PII here. */

const TICKET_REFS_KEY = 'smartq:demo:ticketRefs:v2';
const TICKET_LOCATIONS_KEY = 'smartq:demo:ticketLocations:v1';
const IDENTITY_KEY = 'smartq:demo:identity:v2';
const WORKSTATION_KEY = 'smartq:demo:workstation:v2';
const MOCK_STATE_KEY = 'smartq:demo:mockState:v3';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Quota/private-mode errors should be visible during debugging, but must not crash the app.
    console.warn(`SMART-Q could not persist ${key}.`, error);
  }
}

export function getDemoTicketRefs(): string[] {
  const value = readJson<unknown>(TICKET_REFS_KEY, []);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
export function saveDemoTicketRefs(refs: string[]): void {
  writeJson(TICKET_REFS_KEY, [...new Set(refs)]);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('smartq:ticket-refs-changed'));
}
export function addDemoTicketRef(ref: string): void { saveDemoTicketRefs([...getDemoTicketRefs(), ref]); }
export function removeDemoTicketRef(ref: string): void { saveDemoTicketRefs(getDemoTicketRefs().filter((item) => item !== ref)); }
export function clearDemoTicketRefs(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(TICKET_REFS_KEY);
    window.localStorage.removeItem(TICKET_LOCATIONS_KEY);
    window.dispatchEvent(new CustomEvent('smartq:ticket-refs-changed'));
  }
}
export function rememberTicketLocation(publicId: string, locationId: string): void {
  const locations = readJson<Record<string, string>>(TICKET_LOCATIONS_KEY, {});
  writeJson(TICKET_LOCATIONS_KEY, { ...locations, [publicId]: locationId });
}
export function getTicketLocation(publicId: string): string | undefined {
  const locations = readJson<Record<string, string>>(TICKET_LOCATIONS_KEY, {});
  return locations[publicId];
}

export interface DemoIdentity { id: string; label: string; createdAt: string; role?: 'citizen' | 'admin'; }
export function getDemoIdentity(): DemoIdentity | null { return readJson<DemoIdentity | null>(IDENTITY_KEY, null); }
export function saveDemoIdentity(identity: DemoIdentity): void { writeJson(IDENTITY_KEY, identity); }
export function clearDemoIdentity(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(IDENTITY_KEY);
}

export interface DemoWorkstation { locationId: string; departmentId: string; serviceId: string; counterId: string; apiServiceId?: string; }
export function getDemoWorkstation(): DemoWorkstation | null { return readJson<DemoWorkstation | null>(WORKSTATION_KEY, null); }
export function saveDemoWorkstation(workstation: DemoWorkstation): void { writeJson(WORKSTATION_KEY, workstation); }
export function clearDemoWorkstation(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(WORKSTATION_KEY);
}

export function getPersistedMockState<T>(): T | null { return readJson<T | null>(MOCK_STATE_KEY, null); }
export function savePersistedMockState<T>(state: T): void { writeJson(MOCK_STATE_KEY, state); }

/** Notify in-app badges and queue summaries after a ticket or queue state changes. */
export function notifyTicketStateChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('smartq:ticket-state-changed'));
}
export function clearPersistedMockState(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(MOCK_STATE_KEY);
}
