# EmployeeHub

EmployeeHub is a single-organization workforce management application built with React, TypeScript, Express and MongoDB. A reviewer can mark attendance, approve leave and follow a change into the audit log using the same application and database rules as a live team.

**[Open the live EmployeeHub demo](https://employee-management-app-by-mh.vercel.app)** and choose **Try demo** for an Admin, HR Manager or Employee workspace. Each session has its own synthetic data and expires after one hour. The first request after an idle period can take longer while the free API wakes up.

**Verified locally** · 26 API and policy tests, seven Chromium tests, both themes and six viewport widths. See the [final audit](FINAL_PORTFOLIO_AUDIT.md) for the evidence and limits.

**Verified in production on 7 December 2026** · Four Chromium workflows passed against the public deployment, including a 390px employee session. The API also passed checks for database readiness, credentialed CORS, refresh-cookie rotation, logout and demo isolation. [Production deployment report](PRODUCTION_DEPLOYMENT_REPORT.md)

![Administrator dashboard with live headcount, attendance trends and pending requests](docs/screenshots/overview.png)

## Explore the product

- **Overview and reports** show the current workforce, explicit absences, approved leave, outstanding marks, department distribution, recent employees and administrative activity. Date and department filters drive the attendance trend and leave-utilization report.
- **Employees** supports server-side name, code and email search, sorting, department/status filters, pagination, CSV export, manager assignment and linked login provisioning. Profiles group employment details, the monthly calendar, leave history and audit events.
- **Attendance** supports individual and atomic bulk marks, in/out times, reasoned corrections, CSV download and approved-leave overlays.
- **Time away** supports personal requests, independent review, rejection reasons, cancellation and annual balances. The employee portal scopes requests, activity and attendance to the signed-in person.
- **Departments** have optional managers, daily headcounts and attendance statistics. Empty departments can be removed. Archiving a person preserves history and disables access.

![Daily register and attendance actions](docs/screenshots/attendance.png)

### Screenshot gallery

| People and operations | Reporting and access |
| --- | --- |
| [Employee directory](docs/screenshots/directory.png) · [Profile](docs/screenshots/profile.png) | [Workforce reports](docs/screenshots/reports.png) · [Activity log](docs/screenshots/activity.png) |
| [Monthly calendar](docs/screenshots/calendar.png) · [Leave requests](docs/screenshots/leaves.png) | [Departments](docs/screenshots/departments.png) · [Mobile dark theme](docs/screenshots/overview-mobile-dark.png) |
| [Public landing page](docs/screenshots/landing.png) | [Login](docs/screenshots/login.png) |

## Run the recruiter demo locally

After installing both lockfiles, run `npm run build --prefix client` and `npm run demo:local --prefix server` from the repository root. Open [the local demo](http://127.0.0.1:4173) and select **Try demo**. This command serves the built app and creates a disposable MongoDB replica set. It needs a MongoDB binary on first run and ignores live database credentials. Stop it with Ctrl+C. For a local binary, set `MONGOMS_SYSTEM_BINARY` to the absolute mongod executable path.

## Run locally

Use Node 24, npm and a MongoDB replica set. Run each npm command from its package directory unless a prefix is shown. The API creates its indexes before accepting traffic.

1. Install with `npm ci --prefix server` and `npm ci --prefix client`.
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env.local`. Set a random server-only JWT secret. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.
3. With Docker running, execute `docker compose up --build -d` from the root. This starts an internal single-node replica set and publishes the API to loopback port 5000. Alternatively set `MONGO_URI` to your own replica set or Atlas database, then run `npm run dev` inside `server`.
4. Run `npm run dev` inside `client`. Open [the local workspace](http://localhost:5173). Vite proxies requests under `/api` to port 5000.
5. Choose **Try demo** and a role. Each launch seeds twelve synthetic employees, four departments, four weeks of attendance and past/pending leave into a new workspace. The seed values and relative calendar offsets are deterministic. IDs and expiration are fresh each time. Demo access expires after an hour. MongoDB removes expired records asynchronously. For fixture inspection, `npm run seed:demo -- admin 2026-06-15` inside `server` creates a separate expiring workspace.

### Provision the live organization

Set `BOOTSTRAP_EMAIL` and `BOOTSTRAP_PASSWORD` in the bootstrap process environment. Use a password of at least 12 characters and at most 72 UTF-8 bytes. Run `npm run bootstrap` inside `server` or `docker compose run --rm -e BOOTSTRAP_EMAIL -e BOOTSTRAP_PASSWORD api npm run bootstrap`. Remove the provisioning variables after use. A duplicate email fails without resetting the existing account.

Log in, create a department, add an employee, then choose **Provision account** on their profile. The live bootstrap administrator has organization access. HR and employee accounts link to an employee; their work email serves as the login identifier. An administrator can disable or enable a provisioned account using the account API. Archiving the employee also disables access.

## Architecture

React Router renders public pages and an authenticated TypeScript workspace. Axios sends JWT access tokens from memory. TanStack Query caches API responses and invalidates them after writes. Tables use TanStack Table, forms use React Hook Form/Zod and native constraints, charts use Recharts, and Tailwind plus CSS variables provide the responsive themes. Status badges use shadcn/ui and accessible dialogs use Radix primitives.

Express owns authentication, access decisions, request validation and writes. Mongoose uses dedicated `hub_*` collections. Resource routes scope business records to the workspace derived from the authenticated user. Session lookup uses the signed JWT subject and session ID. The live organization and each recruiter sandbox have separate workspace identifiers. Expiration is enforced during authentication independently of the asynchronous MongoDB TTL sweep.

```text
Browser → static Vite build
   └── Axios → Express middleware → session + active user → scoped resource router
                                                             └── MongoDB replica set
Department  1 ─── * Employee   (optional manager → Employee)
Employee    1 ─── 0..1 User    (bootstrap administrator can be unlinked)
Employee    1 ─── * Attendance (unique workspace + employee + calendar date)
Employee    1 ─── * Leave
User        1 ─── * RefreshSession
User/target ────── AuditLog    (actor, resource ID, action, safe metadata, time)
```

The main uniqueness boundaries are workspace plus employee code, workspace plus employee email, workspace plus linked employee account (when present), and workspace plus employee plus attendance day. All seven collection types carry a TTL index on `expiresAt`. Live business records omit that field. Live refresh sessions expire.

### Sessions and permissions

Login validates bcrypt credentials and returns a ten-minute JWT plus a rotating HttpOnly refresh cookie. The database stores the refresh secret's SHA-256 digest. Refresh atomically consumes the current digest, sets a new cookie and returns a new JWT. Reload restores the session from the cookie. Each protected call verifies the JWT, live session, user and linked employee. Logout revokes the session and clears the cookie. Production cookies use Secure. Every API write, including login, requires the custom header. When a request includes an Origin, the server also checks it against the exact allowlist. The API applies Helmet, credentialed CORS, body-size limits, login/demo rate limits and centralized safe errors.

| Capability | Admin | HR manager | Employee |
| --- | --- | --- | --- |
| Directory, employee edits and CSV | Organization | Organization | Own profile |
| Salary | Read and edit | Read own | Read own |
| Attendance register and export | Organization | Organization | Own |
| Mark, correct or clear attendance | Yes | Yes | — |
| Request or cancel leave | Linked self | Self | Self |
| Approve and reject | Other employees | Other employees | — |
| Departments | Manage | Read | Own assignment |
| Account provisioning and disabling | Yes | — | — |
| Reports and audit | Organization | Organization | Personal activity |

### Business rules

- Calendar keys use validated `YYYY-MM-DD` in `ORG_TIMEZONE`. Check-in and check-out use local 24-hour time. Overnight shifts require a different policy. Check-out requires a strictly earlier check-in. An absence carries no times.
- The daily denominator includes people whose employment covers the selected day. Archiving is effective on its local calendar date. Each eligible person is present, explicitly absent, on approved leave, or unmarked. An unmarked employee never increases absent headcount. Recent-employee ordering uses joining date. Current department assignments group historical reports.
- Today’s cards describe the organization-local day. Date-range controls affect trend rows and leave utilization. Trend points count recorded present/absent marks and each approved leave day. Headcount and department distribution are point-in-time figures.
- Demonstration allowances are 20 annual, 8 casual and 10 sick **calendar days** per calendar year. Ranges are inclusive and must fit one year. Approved requests consume allowance. Pending requests block overlapping dates. Approval checks available balance again. Cancellation releases balance automatically.
- Approval conflicts with any attendance mark in the interval. An approved leave generates the register's Leave state. Correct a mistaken attendance mark to Unmarked with a reason before approving a conflicting request.
- Attendance and leave transactions first write the employee's revision. Concurrent operations on the same employee contend on one document, so retried transactions observe updated balances, overlaps and marks. Compound unique indexes catch duplicate identifiers and day records. Audit events commit in the same transaction as the business change.

## API

Open [the local OpenAPI description](http://localhost:5000/api/openapi.json) in an OpenAPI-compatible viewer. Successful resource responses use `{ "data": ... }`. Errors use `{ "message": ... }`; deletes and logout can return 204. Protected routes require `Authorization: Bearer <access token>`. Send `X-EmployeeHub: 1` on all writes.

| Route group under /api | Operations |
| --- | --- |
| auth | POST login, refresh, logout, demo, accounts. PATCH accounts/{id}. GET profile. |
| employees | GET with search, department, status, sort, order, page, limit. POST create. GET, PUT or DELETE /{id}. |
| departments | GET, POST, PUT /{id}, DELETE /{id}. |
| attendance, calendar | GET daily register by date, department and/or employee. POST attendance with date and rows. GET calendar by employee and month. |
| leaves, balances | GET scoped history by status, department or employee. POST personal request. PATCH /leaves/{id} with status and optional reason. GET balances by employee/year. |
| dashboard, activity | GET dashboard with optional from, to and department. GET activity with optional employee. |

Liveness is `GET /health`. Readiness is `GET /ready` and returns 503 on failed database ping.

## Deployment

The [production deployment report](PRODUCTION_DEPLOYMENT_REPORT.md) records the public endpoints and release checks. The root `render.yaml` selects the Free instance plan.

Vercel serves the static frontend and forwards same-origin `/api` requests to Express on Render. Render connects to an Atlas replica set. Database credentials and the JWT signing secret belong on Render.

1. **Prepare Atlas.** Create a cluster supporting transactions and a database user with read/write privileges on the application database. Allow the API service's outbound IP addresses in the project network access list. Copy the Node driver SRV URI, percent-encode credentials as needed, and include the application database name before the query string, for example `mongodb+srv://<user>:<password>@<cluster>/employeehub?retryWrites=true&w=majority`. The application creates collections and indexes during startup. [Atlas connection guide](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/)
2. **Create the API service.** Connect this repository to a Node web service. Select root directory `server`, Node 24, build command `npm ci --omit=dev`, start command `npm start` and health-check path `/ready`. Let the host supply `PORT`. Configure the backend environment below. Use the actual proxy topology to set `TRUST_PROXY_HOPS` so the demo/login quotas apply to the intended client IP. [Express on Render](https://render.com/docs/deploy-node-express-app)
3. **Set backend variables.** Set `MONGO_URI`, `JWT_SECRET` (generate at least 32 random bytes), `NODE_ENV=production`, `CLIENT_ORIGINS=https://<frontend-domain>`, `ORG_TIMEZONE=Asia/Kolkata` or your IANA zone, and `DEMO_ENABLED=true` for a public recruiter demo. Set `COOKIE_SAMESITE=lax` for same-site subdomains. If the frontend and API use unrelated domains, use `none` over HTTPS and test in browsers that restrict third-party cookies. Use exact approved origins, without paths or trailing slashes.
4. **Deploy the frontend.** Import the repository in Vercel with root directory `client`, Vite preset and Node 24. The checked-in `client/vercel.json` installs the locked build dependencies with `npm ci --include=dev`, runs `npm run build` and publishes `dist`. It sets `VITE_API_BASE_URL=/api`, allows 90 seconds for the API to wake and routes API requests before the SPA fallback. When deploying a fork, update the Render rewrite destination and set `CLIENT_ORIGINS` in the Blueprint to the canonical production origin after all redirects. Redeploy after changing Vite variables. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
5. **Provision the live organization if needed.** Render Free has no service shell. Run `npm run bootstrap --prefix server` from a trusted local terminal with the production `MONGO_URI` and temporary `BOOTSTRAP_EMAIL` and `BOOTSTRAP_PASSWORD`. Allow the terminal IP in Atlas for this operation. Remove the provisioning variables afterwards. The role-based recruiter demo needs no bootstrap credentials.
6. **Verify the deployed pair.** Check the API's `/health`, `/ready` and `/api/openapi.json`. Open a nested frontend route directly, sign in or launch a demo, reload, then sign out. In browser network tools verify the exact allowlisted origin, credentialed response and an HttpOnly, Secure refresh cookie at `/api/auth`. Open a second private browser context and check demo isolation. Publish the public URL in this README after those checks pass.

| Variable | Purpose |
| --- | --- |
| MONGO_URI, JWT_SECRET | Required server database connection and signing material |
| NODE_ENV, PORT | Use production on the HTTPS backend, default port 5000 |
| CLIENT_ORIGINS | Comma-separated exact browser origins, including scheme and port |
| COOKIE_SAMESITE | lax for same-site deployments, none for cross-site HTTPS |
| TRUST_PROXY_HOPS | Number of trusted proxy hops on a fixed network path; default direct connection |
| ORG_TIMEZONE | IANA zone, default Asia/Kolkata |
| DEMO_ENABLED | Explicitly set true to enable isolated demo creation |
| VITE_API_BASE_URL | Browser API address, defaults to /api |
| VITE_API_TIMEOUT_MS | Request timeout in milliseconds, default 20000. Set 90000 for Render Free cold starts. |
| VITE_DEMO_ENABLED, VITE_GITHUB_URL | Set false to hide demo entry, optional repository link |

Prefer same-site frontend and API hostnames for reliable cookie restoration. Unrelated sites require `SameSite=None; Secure`; browser third-party-cookie restrictions can affect that layout. Configure secrets on the backend host. Vite variables are public build inputs.

## Verification

```sh
npm run lint --prefix server
npm test --prefix server
npm run lint --prefix client
npm run typecheck --prefix client
npm run build --prefix client
cd client
npx playwright install chromium
npm run e2e
```

Vitest and Supertest use a disposable MongoDB replica set. The first run needs access to MongoDB's binary distribution or a compatible local `MONGOMS_SYSTEM_BINARY`. Playwright starts its own database, API and frontend on loopback ports 5001 and 5174. It exercises cross-origin session restoration, administrative editing, HR approval, personal leave and mobile navigation. Set `CAPTURE_SCREENSHOTS=1` to refresh the documentation images. GitHub Actions runs these checks for pushes and pull requests.

## Tradeoffs

This release targets one small organization per live deployment. The daily register loads the eligible roster, bulk writes accept up to 200 people, report intervals are limited to 366 days, leave history returns the latest 500 matching requests and the audit list shows 100 events. Large deployments would need streamed exports, deeper history pagination and shared rate limiting across API instances. Notifications, payroll, public signup and account recovery are outside this release.

New collections protect legacy data. Deployment onto an existing installation requires reconciliation of browser identities, old employee identifiers, departments and calendar dates before importing historical records. Previous browser passwords should be retired by the operator. The app reads only the theme preference from browser storage.

The [interview guide](INTERVIEW_PREPARATION.md) contains 40 implementation-specific questions and answers. See [the final portfolio audit](FINAL_PORTFOLIO_AUDIT.md), [the implementation plan](IMPLEMENTATION_PLAN.md) and [the release report](EMPLOYEEHUB_RELEASE_REPORT.md) for the source audit, verification results and deployment checklist.
