# SMART-Q SMC — RAG Reference Index

This file records the source materials used to make frontend decisions. It is intended as a compact retrieval map for developers and coding agents. When a feature is changed, retrieve the relevant source section first and record the decision here or in `implementation-notes.md`.

## Source set reviewed

| Source | Version / date | What it governs | Retrieval notes |
|---|---|---|---|
| `SMART_Q_SMC_FRONTEND_MASTER_PROMPT.md` (project root) | Latest owner-supplied SMC update | Updated citizen journey, three interfaces, three active queues, SMC-specific framing, no real authentication yet, frontend-only boundary, anti-vibe-coded visual direction | Product-owner requirements override older generic campus examples. |
| `README_SMART_Q_SMC_FRONTEND.md` (project root) | Supporting guide | Intended setup, architecture, implementation and handoff workflow | Read together with this application README; this file is project-root reference material. |
| `SMART-Q_Engineering_Playbook.pdf` | v1.0, 20 Nov 2026, 33 pages | Ownership, engine map, REST endpoints, queue lifecycle, multi-counter transactions, ETA, WebSockets, frontend route/API mapping, delivery gates | Relevant pages: 3–5 (architecture and ownership); 7–13 (auth, services, allocator, lifecycle, call-next, ETA, sockets); 17 (frontend admin console); 23–24 (REST and JSON examples); 27 (WebSocket choreography); 28 (ETA); 31–33 (delivery and acceptance). |
| `SMART-Q_Project_Guidebook_Earthy_Edition.pdf` | 18 Nov 2026, 25 pages | Product scope, audience journeys, frontend routing, role boundaries, architecture and prototype flow | Relevant pages: 2–5 (scope, roles, workflow, ecosystem); 6–8 (citizen, admin, display); 9–11 (architecture and frontend API map); 22–25 (optional enhancements and demo/roadmap). |
| `SMART-Q_JSON_Contract_Pack.zip` | v1.0 draft, 20 Nov 2026 | Machine-readable Draft 2020-12 JSON Schema and human-readable contract guide | Contains `README_FIRST.txt`, `SMART-Q_JSON_Contract_Guide.pdf`, `smartq_api_contract.schema.json`. The pack explicitly requires team approval before freeze. |
| `SMART-Q_JSON_Contract_Guide.pdf` | v1.0 engineering decision draft, 17 pages | Endpoint/payload model, enum rules, error envelope, three WebSocket channels, decision checklist | Relevant pages: 3–4 (endpoints and types); 10 (WebSocket channels); 11–12 (errors/retries and integration); 16–17 (contract freeze and approval). |
| SMC official website | Public directory and specific service/borough pages | Real-world names, descriptions, office locations and service-routing evidence | URLs are listed in `smc-service-catalog.md`; catalogue verification date in current source records is 20 Nov 2026. Recheck before any live deployment. |

## Key technical excerpts to retrieve

### Ownership and interface scope

- Engineering Playbook pp. 3–5: Sarbartha owns visitor, admin and display frontend plus REST/WebSocket client integration; Subhom owns architecture, database, authentication, queue correctness, APIs and integration; Saikat is backend support under Subhom.
- Project Guidebook pp. 3–5: the three audiences are Visitor, Administrator and Public Display; the browser must not decide which token is next; the backend is the source of truth.
- Engineering Playbook p. 17: admin route surfaces include login, dashboard, queue control, services and analytics. Every action must wait for API confirmation and refresh on conflict.

### Queue and token rules

- Engineering Playbook pp. 9–11: backend allocates token numbers transactionally, token numbers are unique within a daily service queue, public IDs are opaque/random, cancelled/skipped numbers are not reused, and invalid ticket transitions return HTTP 409.
- Project Guidebook pp. 15–18: token allocation, lifecycle and queue state belong to the backend.
- Contract Guide pp. 4–6: statuses are `WAITING`, `CALLED`, `SERVING`, `COMPLETED`, `SKIPPED`, `CANCELLED`; counters use `AVAILABLE`, `OCCUPIED`, `OFFLINE`; internal `ticket_id` and public `public_id` are different values.
- Owner's updated requirements: frontend demo allows up to three active queue tickets per citizen; only WAITING tickets can be left; backend enforcement and contract approval are still mandatory.

### ETA and queue snapshots

- Engineering Playbook p. 12 and p. 28: baseline ETA is `ceil(people_ahead * average_service_minutes / active_counters)`, with null when no active counter can serve. Count active counters as not OFFLINE; never present ETA as a guarantee.
- Project Guidebook pp. 18–20: queue position and ETA come from current backend state and change when queue/counter state changes.

### REST endpoints

The Engineering Playbook pp. 23–24 and Contract Guide pp. 3–4 define the proposed API set. Key paths include:

- `GET /api/services`
- `GET /api/services/{service_id}`
- `GET /api/services/{service_id}/queue-status`
- `POST /api/tickets` with `Idempotency-Key`
- `GET /api/tickets/{public_id}`
- `POST /api/auth/login`
- `GET /api/admin/dashboard`
- `GET/POST /api/admin/services`
- `PATCH /api/admin/services/{service_id}`
- `POST /api/admin/services/{service_id}/counters`
- `PATCH /api/admin/counters/{counter_id}`
- `GET /api/admin/queues/{service_id}`
- `POST /api/admin/queues/{service_id}/call-next` with `counter_id` and `Idempotency-Key`
- `POST /api/admin/tickets/{ticket_id}/start|complete|skip|cancel`
- `GET /api/admin/analytics/summary`

The exact response schemas are in `$defs` of `smartq_api_contract.schema.json`. Do not infer that a proposed route has been implemented by Subhom until it appears in the backend OpenAPI document.

### WebSocket contract — known difference requiring sign-off

The Engineering Playbook p. 27 and Contract Guide p. 10 define the public aggregate queue channel as `/ws/queue/{service_id}` and the admin channel as `/ws/admin/queues/{service_id}`. The Contract Guide additionally recommends a per-ticket channel `/ws/tickets/{public_id}` for one visitor's ticket notifications. The guide's p. 16–17 checklist explicitly calls for approval of this visitor-specific channel. The current HTTP adapter uses the service-scoped public queue channel and refreshes canonical ticket data after events. Confirm the exact visitor-ticket channel with Subhom before API integration.

### RAG retrieval workflow for future edits

1. Resolve the requested feature to its domain object (service, location, queue, ticket, counter, operator or display).
2. Retrieve relevant pages/sections from the sources above, not just this summary.
3. Check the JSON Schema `$defs` for payload fields and enum values.
4. Check whether the behavior is a confirmed requirement, a proposed contract extension or a mock-only decision.
5. Implement only after recording conflicts/gaps in `pending-contract-decisions.md`.
6. After Subhom publishes the approved OpenAPI, regenerate frontend API types from it. Do not maintain the JSON Schema and Pydantic models as separate competing sources.

## Source precedence

1. Latest explicit product-owner requirements for this SMC frontend.
2. Subhom-approved FastAPI/Pydantic/OpenAPI contract when published.
3. Approved joint team decisions and change log.
4. Engineering Playbook and Project Guidebook, respecting their stated scope.
5. JSON Contract Pack (a draft until the contract-freeze checklist is signed).
6. Official SMC pages for civic department/service/location facts.
7. Clearly labelled frontend-only demo decisions.

If sources conflict, do not silently choose one. Record the conflict and obtain the relevant owner decision.
