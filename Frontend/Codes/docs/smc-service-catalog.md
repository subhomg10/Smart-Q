# SMC Service and Location Catalogue — Prototype Source Notes

**Verification snapshot:** 22 November 2026.  
**Primary source:** [SMC Departments](https://www.siligurismc.in/departments.php), plus individual official SMC department and Borough pages linked below.

> This is a frontend catalogue and proposed queue-demo configuration. It is not a current official SMC counter list, approved service workflow or proof that SMC has live digital queues. **Current prototype scope:** only SMC Head Office services are exposed in the UI and mock queues. Borough and health-facility sections below remain source-research context only; they are not selectable locations in this edition. `queueEnabled: true` in `src/data/smc-catalog.ts` means that SMART-Q has a simulated queue configured for demonstration only. Confirm office, operating hours, required documents, fees, eligibility, counter assignment and authority with SMC before any public deployment.

## 1. Official department directory

The official SMC department page lists 24 department entries. The frontend retains these directory entries but classifies them so that internal or informational departments are not automatically shown as bookable citizen counters.

| # | Official directory entry | Frontend classification | Citizen queue treatment |
|---:|---|---|---|
| 1 | Birth & Death Registration | `QUEUE_ENABLED` | Proposed help queues for birth/death certificates, record search and correction at Head Office. Online/state workflows may apply. |
| 2 | Tax Department | `QUEUE_ENABLED` | Property-tax demand/arrears and holding-record enquiry; Head Office and borough locations I–IV in the demo catalogue. |
| 3 | Public Works Department (PWD) | `QUEUE_ENABLED` | Borough complaint/intake queues for road and drainage issues; not instant repair bookings. |
| 4 | Trade License | `QUEUE_ENABLED` | New/renewal assistance proposed at Head Office. Borough V trade-licence enquiry is information-only; not issuance/renewal. |
| 5 | Education and Culture | `INFORMATION_ONLY` | Department directory entry; no citizen queue configured. |
| 6 | Assessment and Mutation | `QUEUE_ENABLED` | Proposed Head Office assistance for mutation, new holding and record correction; assessment guidance may remain information-only. |
| 7 | Electricity Department | `LOCATION_DEPENDENT` | Borough street-light fault/maintenance complaint queues are proposed demo intake. |
| 8 | Accounts Department | `INTERNAL_OR_STAFF` | No citizen queue configured. |
| 9 | Water Supply Department | `LOCATION_DEPENDENT` | Domestic/commercial connection application-form assistance is configured for Head Office and Boroughs I, II, IV and V. Water service-charge guidance is information-only and its exact counter mapping needs confirmation. |
| 10 | Law Department | `INTERNAL_OR_STAFF` | No general citizen queue confirmed. |
| 11 | Sports Department | `INFORMATION_ONLY` | Department entry only; no sports-registration counter or library queue created. |
| 12 | Building Department | `QUEUE_ENABLED` | Proposed plan/site enquiry and submission-assistance queues; physical routing depends on building category. |
| 13 | Purchase Department | `INTERNAL_OR_STAFF` | Procurement/internal work; no citizen queue configured. |
| 14 | General Department | `QUEUE_ENABLED` | Residential, income and NOC certificate enquiry/assistance at Head Office, subject to current eligibility and authorised officer decisions. |
| 15 | Public Health & Hospitals | `LOCATION_DEPENDENT` | Facility-specific demo queues for Matrisadan, Dabgram and Srinivas Seva Sadan; no generic Head Office medical counter. |
| 16 | Establishment | `INTERNAL_OR_STAFF` | Employee records and staff administration; no citizen queue. |
| 17 | U.P.E. Department | `QUEUE_ENABLED` | Proposed Head Office enquiries for pension, social assistance and Rupashree. Confirm actual service desk/location. |
| 18 | Vehicles Department | `INTERNAL_OR_STAFF` | Internal vehicle/transport administration; no citizen queue. |
| 19 | Market Department | `QUEUE_ENABLED` | Proposed Head Office assistance for market rent and stall mutation; confirm whether a public counter is appropriate. |
| 20 | Conservancy Environment | `QUEUE_ENABLED` | Borough-level cleanliness/solid-waste and cesspool complaint/request assistance. This is intake, not a promise of service completion or vehicle dispatch. |
| 21 | Cash Department | `QUEUE_ENABLED` | Proposed Head Office municipal-fee payment assistance. The actual payment location/process must be confirmed for each fee type. |
| 22 | Guesthouse Booking Cell | `QUEUE_ENABLED` | Head Office booking enquiry/help only; this queue does not check room availability or confirm a booking. |
| 23 | IT Department | `INFORMATION_ONLY` | Online citizen-service portal help; underlying tax, mutation, guesthouse or trade-license process remains owned by its department. |
| 24 | Commissioner's Office | `INTERNAL_OR_STAFF` | Official communications/administrative office; no general service queue configured. |

## 2. Borough offices and ward coverage

SMC's official Borough Offices pages describe five Borough Committees. The current frontend location IDs are `borough-i` through `borough-v`.

| Location ID | Name | Wards covered (as listed by SMC) | Source |
|---|---|---|---|
| `borough-i` | Borough Office I | 1–5, 45–47 | [Borough I](https://www.siligurismc.in/borough-i.php) |
| `borough-ii` | Borough Office II | 6–15 | [Borough II](https://www.siligurismc.in/borough---ii.php) |
| `borough-iii` | Borough Office III | 16–24, 28 | [Borough III](https://www.siligurismc.in/borough---iii.php) |
| `borough-iv` | Borough Office IV | 25–27, 29–35 | [Borough IV](https://www.siligurismc.in/borough---iv.php) |
| `borough-v` | Borough Office V | 36–44 | [Borough V](https://www.siligurismc.in/borough---v.php) |

Other locations in the frontend catalogue:

- `head-office` — SMC Head Office, Baghajatin Road, Siliguri.
- `matrisadan-dabgram` — Matrisadan, Dabgram.
- `srinivas-seva-sadan` — Srinivas Seva Sadan Health Centre, Desbandhupara, Ward 30.

The two health-facility locations are distinct from borough offices and must not be displayed as generic municipal service counters.

## 3. Service mapping details and constraints

### Birth & Death Registration

The current demo catalogue offers:

- Birth Certificate Issue Assistance.
- Death Certificate Issue Assistance.
- Birth / Death Record Search.
- Certificate Detail Correction.

The demo location is Head Office. The official SMC department page and online-services page should be checked for the current registration route and state portal requirements. Do not promise an in-person certificate issuance where the public workflow requires online/state application.

Sources: [Birth & Death Registration](https://www.siligurismc.in/birth--death-registration.php), [Online Services](https://www.siligurismc.in/online-services.php).

### Tax Department and Assessment & Mutation

Property-tax demand/arrears and holding-record assistance are separate from assessment/mutation workflows. The mock service catalogue currently proposes Tax Department queues at Head Office and Boroughs I–IV; Borough V is not included in the property-tax mapping. Assessment and mutation assistance is provisionally routed to Head Office. Verify counter-by-counter routing with SMC.

Sources: [Tax Department](https://www.siligurismc.in/tax-department.php), [Assessment and Mutation](https://www.siligurismc.in/assessment-and-mutation.php), and borough pages above.

### Trade License

The SMC Trade License page documents issuance and renewal of Certificate of Enlistment (Trade License), parking/advertisement licence work and cycle-rickshaw/cycle-rickshaw-van work. The current demo proposes new/renewal queue assistance at Head Office. Borough V's Conservancy section lists trade-licence enquiry; the catalogue therefore adds an information-only Borough V enquiry record, not a licence issuance or renewal counter.

Sources: [Trade License](https://www.siligurismc.in/trade-license.php), [Borough V](https://www.siligurismc.in/borough---v.php).

### General Department certificates

The official SMC General Department page lists residential, income and no-objection certificates. The frontend uses the SMC term **Residential Certificate**. It must not be relabelled as a domicile certificate without an official SMC source. Certificate issuance is subject to current SMC rules and approval by authorised officers; the demo queue only represents an enquiry/application-assistance visit.

Source: [General Department](https://www.siligurismc.in/general-department.php).

### Building Department — conditional routing

SMC's Building Department page states that site plans for residential buildings up to parking plus three storeys and up to five tenements are submitted to the respective Borough Offices. Larger residential buildings (above the stated size/tenement criteria), all commercial buildings and mixed-use buildings are submitted at the Building Cell of the SMC Head Office.

The frontend currently lists Head Office and Borough I–V as possible locations for site/plan enquiry, with this category-routing rule displayed as guidance. Do not imply that every building type can be processed at every borough. The actual application process may also be online through the linked SWS-OBPAS / e-Grihanaksha workflow; confirm the latest notices.

Sources: [Building Department](https://www.siligurismc.in/building-department.php), [Online Services](https://www.siligurismc.in/online-services.php).

### Public Works, Conservancy and Street Lights

Borough pages describe local sections for public works, drainage/roads, conservancy, cesspool and streetlight work. The demo catalogue offers location-specific complaint/enquiry intake at Borough I–V. These are not bookings that guarantee repair, waste removal or vehicle dispatch. The correct ward and exact section should be selected before an enquiry is routed.

Sources: [PWD](https://www.siligurismc.in/public-works-department-pwd.php), [Conservancy & Environment](https://www.siligurismc.in/conservancy-environment.php), [Borough I](https://www.siligurismc.in/borough-i.php), [Borough II](https://www.siligurismc.in/borough---ii.php), [Borough III](https://www.siligurismc.in/borough---iii.php), [Borough IV](https://www.siligurismc.in/borough---iv.php), [Borough V](https://www.siligurismc.in/borough---v.php).

### Electricity / Street-light section

Street-light fault and maintenance enquiry is represented as a borough-local demo intake. The official borough pages identify local electricity/light sections, but queue counters and live complaint status are proposed configuration only.

Sources: borough pages above and [Electricity Department](https://www.siligurismc.in/electricity-department.php).

### Water Supply

The current official Water Supply page states that registration forms for domestic/commercial water connection are available at the SMC Water Supply Department and Borough Offices I, II, IV and V. Borough III is not included in that form-availability list. The page also describes submitting the completed registration form and payment slip through named banks during specified hours; do not represent the SMC service queue as a bank payment counter.

Separate borough pages describe local water-tax or water-service-charge activities. The current `water-service-charge` catalogue item is information-only and provisional; its location mapping must be confirmed with the relevant SMC office before enabling queue registration.

Source: [Water Supply Department](https://www.siligurismc.in/water-supply-department.php), plus borough pages above.

### Public Health & Hospitals

The demo associates health queues with Matrisadan, Dabgram and Srinivas Seva Sadan Health Centre, not a generic Head Office medical counter. OPD availability, timings and services are demonstration values and must be confirmed with the facility before any public use.

Source: [Public Health & Hospitals](https://www.siligurismc.in/public-health--hospitals.php).

### U.P.E. Department

The catalogue includes pension, social-assistance and Rupashree enquiry/assistance records at Head Office as proposed demo queues. Confirm whether those services are handled at the selected office, the correct desk, eligibility, required documents and any state/department workflow before representing them as real counter availability.

Source: [U.P.E. Department](https://www.siligurismc.in/upe-department.php).

### Cash, Market and Guesthouse Booking

Cash fee assistance and market rent/stall mutation are shown as provisional Head Office demo queues. The Guesthouse Booking Cell route is enquiry/help only; room availability and booking confirmation must come from the official booking system. Do not imply that a SMART-Q token reserves a room or processes payment.

Sources: [Cash Department](https://www.siligurismc.in/cash-department.php), [Market Department](https://www.siligurismc.in/market-department.php), [SMC Guesthouse Booking](https://www.smcguesthouse.com/).

## 4. Explicit exclusions / naming safeguards

Do not add these as SMC departments or SMC queue services without a verified official basis:

- SDO or BDO offices/services (separate administrative structures).
- NSC / National Savings Certificate counter.
- Domicile Certificate (use the documented SMC name Residential Certificate where appropriate).
- A generic municipal library counter.
- A generic medical counter at SMC Head Office.

## 5. Catalogue implementation rules

- Keep the directory's 24 departments even when a department has no public queue service.
- Keep internal/staff departments visible only as information where appropriate; never expose them as joinable citizen counters.
- `queueEnabled` means a proposed frontend demo queue only. In API mode, actual join availability must be confirmed by the backend's `is_active`/`accepts_tokens` (or their approved equivalent).
- Use `locationIds` to control physical availability. A service at Borough I and the same service at Borough II must resolve to separate location-scoped queues.
- Every service record should contain one or more official `sourceUrls` and, where needed, a `guidanceNote` describing conditional routing or uncertainty.
- Recheck official pages and notices before public launch; website information can change.
