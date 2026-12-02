/* SMART-Q domain types — frontend view-model layer.
   These are NOT backend Pydantic models. API response DTOs are currently kept
   adapter-local; move or generate them into a dedicated types/api.ts only after
   Subhom publishes and approves the OpenAPI contract. Translate at the
   adapter / view-model boundary. */

export type DepartmentVisibility =
  | 'QUEUE_ENABLED'
  | 'INFORMATION_ONLY'
  | 'INTERNAL_OR_STAFF'
  | 'LOCATION_DEPENDENT';

export type ServiceMode = 'QUEUE' | 'INFORMATION' | 'ONLINE_GUIDANCE';

export type LocationType = 'HEAD_OFFICE' | 'BOROUGH_OFFICE' | 'HEALTH_FACILITY';

export interface SMCOfficeLocation {
  id: string;
  slug: string;
  name: string;
  type: LocationType;
  wards?: number[];
  sourceUrls: string[];
}

export interface SMCCitizenService {
  id: string;
  slug: string;
  departmentId: string;
  name: string;
  description: string;
  mode: ServiceMode;
  queueEnabled: boolean;
  locationIds: string[];
  apiServiceRef?: string;
  requiredDocuments?: string[];
  guidanceNote?: string;
  sourceUrls: string[];
  isDemoConfiguration?: boolean;
  /** Display-only estimate; not an official SMC service-level commitment. */
  avgServiceMinutes?: number;
}

export interface SMCDepartment {
  id: string;
  slug: string;
  name: string;
  shortDescription: string;
  visibility: DepartmentVisibility;
  sourceUrls: string[];
  sourceVerifiedAt: string;
  citizenServices: SMCCitizenService[];
}

export interface SMCCatalog {
  departments: SMCDepartment[];
  locations: SMCOfficeLocation[];
}

export interface QueueSnapshot {
  serviceId: string;
  locationId: string;
  queueDate: string;
  queueVersion: number;
  waitingCount: number;
  activeCounters: number;
  availableCounters: number;
  currentlyServing: ServingToken[];
  nextTokens: TokenPreview[];
}

export interface ServingToken {
  tokenLabel: string;
  counterName: string;
  status: 'CALLED' | 'SERVING';
}

export interface TokenPreview {
  tokenLabel: string;
  status: Ticket['status'];
}

export interface Ticket {
  /** Internal database identifier; present in authenticated admin queue responses. */
  ticketId?: string;
  /** Opaque public visitor reference used in citizen URLs. */
  publicId: string;
  serviceId: string;
  locationId: string;
  serviceName?: string;
  departmentName?: string;
  queueDate: string;
  tokenLabel: string;
  status: 'WAITING' | 'CALLED' | 'SERVING' | 'COMPLETED' | 'SKIPPED' | 'CANCELLED';
  position: number | null;
  peopleAhead: number | null;
  etaMinutes: number | null;
  counter: { counterId: string; counterName: string } | null;
  createdAt: string;
  updatedAt: string;
  calledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  skippedAt: string | null;
  cancelledAt: string | null;
  queueVersion: number;
}

export interface Counter {
  counterId: string;
  serviceId: string;
  locationId?: string;
  /** Mock-only pause flag until Subhom approves a matching backend contract. */
  isPaused?: boolean;
  name: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'OFFLINE';
  createdAt: string;
  updatedAt: string;
}

export interface AdminDashboard {
  generatedAt: string;
  servicesCount: number;
  waitingCount: number;
  servingCount: number;
  completedToday: number;
  activeCounters: number;
  services: DashboardServiceSummary[];
}

export interface DashboardServiceSummary {
  serviceId: string;
  serviceName: string;
  waitingCount: number;
  activeCounters: number;
  availableCounters: number;
}

export interface ServiceWithMeta {
  service: SMCCitizenService;
  department: SMCDepartment;
  location: SMCOfficeLocation | null;
  locations: SMCOfficeLocation[];
  snapshot: QueueSnapshot | null;
}

export interface WorkstationSelection {
  locationId: string;
  departmentId: string;
  serviceId: string;
  counterId: string;
  apiServiceId?: string;
}

export type DataMode = 'mock' | 'api';

export type ConnectionState = 'live' | 'reconnecting' | 'stale' | 'offline';

export type TicketStatus = Ticket['status'];

export interface ApiError {
  code: string;
  message: string;
  details: Record<string, unknown>;
  requestId: string;
}

export interface QueueActionResult {
  ok: boolean;
  error?: ApiError;
  queueVersion?: number;
}
