# EmployeeHub implementation plan

## Phase 0 • Baseline

The checkout contains two independent npm v3 lockfiles, a Vite/React client and an Express 5/Mongoose API. No repository metadata, application tests, root README or CI configuration shipped with the checkout. Node 24.14 and npm 11.9 are available. Initial client build and lint exited 1 because dependencies were absent. The server had neither check. Docker CLI exists but its engine is unavailable.

The login and signup screens maintain local accounts including plaintext passwords. ProtectedRoute reads currentUser while AuthContext reads user/token. The employee directory, attendance, leave and dashboard bypass the API and read browser storage. The unused Axios integration fixes its origin at localhost. Dummy records use numeric identifiers and different name, role and status fields from Mongoose. Analytics fixes the month to July 2026 and the dashboard displays a constant 12 percent increase.

The public signup controller accepts role. Signup and login serialize whole User documents including the bcrypt hash. Token middleware continues after a missing user and ignores isActive. Employees can read other employees and salaries. Attendance mutations and leave creation accept arbitrary bodies. Leave detail and attendance lack ownership checks. Physical employee deletion disconnects history. Attendance lacks a unique day index, leave ranges and transitions have no business validation, and the dashboard router is unreachable after the 404 handler.

## Delivery sequence and acceptance

1. Separate app and listener, validate inputs, provision accounts privately, scope every query, rotate sessions, preserve history, and enforce attendance and leave invariants with indexes and replica-set transactions. Verify service syntax and authorization.
2. Replace browser data stores with typed HTTP services, a single authentication lifecycle and query invalidation. Verify normal sign-in, restoration and mutation flows.
3. Deliver an accessible, responsive TypeScript workspace with theme controls and reusable forms, tables and status feedback. Verify build, type checking and lint.
4. Deliver role-sensitive dashboards, directory, personal profile, departments, attendance, leave, reports and audit history. Verify ownership, transitions, balances and aggregates.
5. Seed expiring isolated demo workspaces, add integration/browser tests, CI, deployment assets and operational documentation. Record actual command outcomes and unresolved work in the release report.

Retain React Router, Axios, Recharts, Tailwind, Lucide, Express, JWT, bcrypt and MongoDB. Use a single API with explicit request schemas. Scope production and demo documents by a server-derived workspace. Use organization-local ISO calendar dates for business records. Deploy to a fresh database with explicitly provisioned accounts; historical migration requires reconciliation of identities and dates.
Phase 1 implementation introduced workspace-scoped models, TTL refresh sessions, JWT validation, controlled accounts and serialized employee transactions. Node syntax checks passed for all domain modules and the app entry points. Database integration verification is scheduled in phase 5.
With dependencies installed, the original UI built and its lint check reported 13 errors. Phase 2 replaced browser data and credentials with typed Axios, memory-only access tokens, cookie restoration and TanStack Query. Phase 3 introduced TypeScript screens, accessible dialogs and a responsive theme. The first typecheck identified an unavailable brand icon export, now replaced with Code2.
Phase 3 production build and strict type checking passed after the icon fix. Lint identified one unused import, removed. Phase 4 added the daily register, monthly calendar, department controls, approval and cancellation, balances, role-scoped reports and audit events. Browser and transaction checks follow in phase 5.

## Phase 5 and acceptance results

The release includes expiring demo workspaces, fixed-date seeding, a single-command local demo host, a root README with browser captures, OpenAPI contracts, CI, Docker assets and the release report. Both clean lockfile installs succeeded. Dependency updates resolved the advisories reported during implementation, and the final install audit reported zero known vulnerabilities in each package.

Strict TypeScript, Vite production bundling and both ESLint checks passed. The final suites passed 23 Vitest/Supertest tests and three Playwright browser workflows. A separate smoke run verified administrator bootstrap, seeding, actual production startup, readiness and login. The production browser suite used separate loopback origins and the built frontend. Compose configuration parsed, while container startup, hosted CI and public deployment remain unverified. See EMPLOYEEHUB_RELEASE_REPORT.md for the test scope, remaining limits and deployment checklist.
