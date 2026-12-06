# EmployeeHub release report

**Release verification date:** 5 December 2026. The deliverable is a locally verified MERN application with a production build, isolated recruiter demo, reproducible npm lockfiles and deployment configuration.

The [final portfolio audit](FINAL_PORTFOLIO_AUDIT.md) records subsequent fixes and expanded verification on 6 December. The counts below describe the original release run.

## Initial problems

Source inspection confirmed all sixteen issues listed in the brief. Account records and plaintext passwords lived in browser storage. The route guard and authentication context used different keys. Business screens read independent local arrays, and Axios fixed its backend to localhost. Numeric browser employee IDs and inconsistent field names did not match Mongoose references.

The public API accepted a requested role, returned full user documents including password hashes and issued seven-day bearer tokens. Authentication could continue after a missing user and ignored disabled accounts. Attendance and leave endpoints accepted uncontrolled fields, and employee deletion orphaned history. The dashboard was mounted after the 404 handler. Attendance analytics fixed the report month to July 2026 and the employee card showed fabricated growth. The checkout lacked application tests, CI and a root operating guide.

## Delivered functionality

| Area | Implemented behavior |
| --- | --- |
| Recruiter experience | Public product page, optional GitHub link, login and three selectable demo roles. Every demo entry creates a one-hour workspace with synthetic records. The local demo command serves the built app and a temporary replica set on loopback. |
| Authentication | Live administrator bootstrap, employee/HR account provisioning, bcrypt login, memory-only access token, HttpOnly refresh, rotation, restoration, logout and account disabling. |
| Workforce overview | Active headcount, present, explicit absence, approved leave, unmarked attendance, pending requests, department distribution, daily trends, action links, recent hires and audit activity. |
| Directory and portal | Server-side search, filters, sorting, pagination, employee creation/editing, reporting managers, profiles with four tabs, salary projection, archival and filtered CSV. Employees have personal dashboards, calendars and balances. |
| Attendance | Dated and department-filtered register, validated times, bulk marking, audited correction/clearing, monthly calendars and CSV. Approved time away contributes to the register automatically. |
| Leave | Three leave types, yearly balance calculation, overlap checks, independent approval, explained rejection, cancellation, department filtering and history. |
| Organization and reports | Department creation/editing, manager assignment, counts, daily attendance and guarded removal. A report combines date-range trends, headcount, department distribution and leave utilization. |
| Interface | Responsive navigation, mobile drawer, profile menu, employee search, light/dark themes, accessible Radix dialogs, shadcn/ui status badges, validated forms, confirmations, toasts and retry states. |

## Architecture and security decisions

- Express startup validates the database topology and creates indexes before listening. The app factory can run under Supertest without opening a production listener.
- A single live workspace shares an application schema with private demo workspaces. The authenticated user supplies the workspace internally. New documents inherit the workspace and any demo expiration. TTL indexes reclaim expired data. Authentication rejects expired sessions immediately.
- An access JWT expires in ten minutes and identifies a revocable session. Protected routes read session, account and linked employee state. A seven-day refresh cookie contains a random secret, and MongoDB stores its digest. Demo expiration bounds both credentials. Exact browser origins, a required custom request header, SameSite configuration and Secure cookies protect browser writes.
- Strict Zod schemas and explicit field selection govern writes. Unique indexes protect employee codes, employee emails, linked accounts and daily attendance. Salary is returned only to an administrator or the employee themselves.
- Transactions acquire a write on the relevant employee before evaluating attendance and leave invariants. Business changes and audit events commit together. This requires a replica set or sharded cluster.
- Leave balances derive from approved intervals. Approved leave produces an effective attendance state. Separating unmarked from absent prevents missing input from being reported as an absence. Date ranges use organization-local calendar keys.
- Archival preserves employee references. Empty-department deletion checks historical as well as active references. CSV generation quotes cells and neutralizes formula prefixes.

## Files changed

The checkout had no Git metadata. This inventory groups the implemented files by responsibility.

| Files | Responsibility |
| --- | --- |
| `server/app.js`, `server/server.js`, `server/config/db.js` | Middleware, router order, application factory, probes, startup and shutdown |
| `server/domain/models.js`, `policy.js`, `context.js` | Models, indexes, validation, workspace boundaries, transactions and audit events |
| `server/domain/session.js`, `organization.js`, `workforce.js`, `demo.js` | Sessions, directory, departments, attendance, leave, aggregation and demo isolation |
| `server/openapi.js`, `server/openapi-schemas.js` | OpenAPI paths, security schemes, parameters and input schemas |
| `server/scripts/bootstrap.js`, `seed-demo.js`, `sandbox.js` | Live account provisioning, date-anchored demo seeding, local preview and browser-test backend |
| `client/src/main.tsx`, `ui.tsx`, `index.css`, `components/ui/*` | Routing, session restoration, design tokens, shared components and upstream component license |
| `client/src/lib/*` | Typed contracts, Axios transport, session lifecycle, feature query hooks and CSV handling |
| `client/src/features/Public.tsx`, `Shell.tsx`, `Dashboard.tsx`, `Employees.tsx`, `Operations.tsx` | Public entry, workspace shell, overview, employee portal, directory and management screens |
| `client/index.html`, `vite.config.js`, `tsconfig.json`, both packages' manifests, lockfiles and ESLint configs | Reproducible installs, TypeScript, production bundling and static checks |
| `server/tests/*`, `client/e2e/workspace.spec.ts`, `client/playwright.config.ts`, `.github/workflows/verify.yml` | API, business-policy and end-to-end verification |
| `compose.yaml`, `server/Dockerfile`, `server/.dockerignore`, both `.env.example` files and root `.gitignore` | Deployment and local operations |
| `README.md`, `IMPLEMENTATION_PLAN.md`, this report, `docs/screenshots/*`, `client/public/workspace-preview.png` | Setup, design decisions, release evidence and screenshots |

Removed obsolete browser stores, placeholder datasets, disconnected screens, unused starter assets and superseded server controllers, routes, middleware and token helper. The Vercel SPA fallback remains available.

## Verification executed

| Check | Observed result |
| --- | --- |
| Original client build and lint | Initially missing dependencies. After installation the original build passed and ESLint reported 13 errors. |
| Clean npm installs | Both final lockfiles installed successfully. The npm advisory checks accompanying those installs reported zero known vulnerabilities for the resolved client and server dependencies. |
| Type checking and client production build | Strict TypeScript and Vite passed. The final build split the React runtime and route bundles. |
| Client and server ESLint | Both passed. The final lint pass included session-error causes and the updated API modules. |
| Vitest and Supertest | **23 passed** across two files, including tests against MongoDB 8.2.6 running as a real disposable replica set. |
| Playwright | **3 passed** using Chromium, the production Vite build and an API on a separate origin. Covered reload restoration, directory create/edit, CSV download, HR approval and reports, mobile navigation, personal leave submission/cancellation and role guards. |
| Production startup smoke check | The live bootstrap command, fixed-date seed command, real server entry point, database readiness, admin login and Secure session cookie all passed against a temporary replica set. |
| Deployment configuration | Docker Compose configuration parsed successfully. The local machine lacked a running Docker engine, so container startup was not exercised. |
| Local recruiter preview | Opened the loopback demo in Chromium. Readiness, the landing image, admin dashboard, persisted dark theme, logout and a protected deep link all passed without browser exceptions. |
| Documentation media | Captured the overview and attendance register from real browser sessions using isolated demo data. |

The API suite exercises failed and successful login, denial of public role assignment, cookie rotation and reuse rejection, role/ownership checks, disabled/deleted accounts, duplicate identifiers, invalid attendance times, concurrent duplicate marks, corrections, leave overlaps, unauthorized decisions, final states, cancellation/balance restoration, derived register metrics and isolation of independent demo sessions. It also checks readiness, CORS preflight, OpenAPI and production cookie attributes. Browser tests used the locally available Chromium executable. CI installs the version paired with Playwright.

## Deploy and verify

1. Provide an authenticated MongoDB replica set or Atlas database. Set the API environment using `server/.env.example`, including a strong signing secret, organization timezone, trusted client origins, the database URI and production mode.
2. Install the server lockfile with production dependencies and run `npm start` from `server`, or deploy the included Dockerfile. Check `/ready` before sending traffic. Bootstrap the live administrator once.
3. Build the client with its public HTTPS API address ending in `/api`. Serve `client/dist` with SPA fallback. Use same-site frontend/API domains or configure cross-site secure cookies as described in the README.
4. Enable the demo explicitly on the API and expose the demo button in the frontend build. Verify each role on the deployed origins. The GitHub Actions workflow is supplied for the destination repository.

### Manual acceptance checklist

- [ ] On the intended deployment, open a nested employee route directly, sign in, reload, switch theme and sign out.
- [ ] Confirm production cookie attributes, the configured frontend origin, database readiness and the behavior of an expired or disabled account.
- [ ] Start two demo sessions in independent browser contexts. Edit one directory and verify the other retains its own records.
- [ ] Create a department, assign an employee, set a manager, edit the profile and confirm an HR account cannot edit salary or provision accounts.
- [ ] Mark a daily register, correct a mark with a reason, export the register and inspect the audit event.
- [ ] Submit leave, approve it as another user and verify the register and balance. Cancel as the applicant and verify the balance returns.
- [ ] Archive an employee with history, inspect their calendar and leave history, and verify access is disabled.
- [ ] Check the mobile drawer, keyboard navigation, dialog dismissal and chart/table readability on the target browser and screen size.

## Remaining limitations

The software and production frontend were exercised locally. A public HTTPS deployment, hosted GitHub Actions run, container runtime test and real organization data migration remain deployment work. The release introduces new MongoDB collections. Existing installations need a reviewed mapping of old identifiers, departments, statuses and local dates. Retire old browser credentials and provision fresh linked accounts.

The demonstration policy counts calendar days, requires requests to fit one year and supports same-day shifts. Historical reports group by current department. The audit and leave lists cap their recent results, and the daily register loads the eligible roster. Rate-limit counters are process-local. Load testing, multi-instance deployment and an independent security or accessibility assessment were outside the verification performed.

## Engineering interview discussion

1. **How does a race become a database conflict?** Two approvals can see the same balance in separate snapshots. Writing the same employee revision forces contention, giving the retried transaction an up-to-date view before it approves.
2. **Why retain server state with JWTs?** A short expiry bounds exposure, while a session lookup and account check allow immediate revocation on logout or disabling.
3. **Why derive leave balances and register states?** A single approved interval drives both. A failed write or cancellation cannot leave a separately maintained counter out of sync.
4. **How can a public reviewer safely have administrator privileges?** The server creates an expiring identity scoped to a new synthetic workspace. The same authorization and data paths used by the live application enforce that boundary.
5. **What do the tests establish?** Unit tests pin down calendar and validation rules. A replica set exercises indexes and transactions under contention. Browser tests verify forms, packaging, routing and cross-origin session restoration through the same entry points reviewers use.

