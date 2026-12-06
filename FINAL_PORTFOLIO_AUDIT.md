# EmployeeHub final portfolio audit

**6 December 2026 · Ready for local recruiter evaluation and a staging deployment.** The production client build, real Express entry point and a transaction-capable MongoDB database were exercised locally. Public availability, hosted cookie behavior and the destination CI run still require deployment. The [README](README.md) includes the recruiter walkthrough and the [interview guide](INTERVIEW_PREPARATION.md) contains 40 project-specific questions and answers.

## Release claims and evidence

| Claim | Audit finding |
| --- | --- |
| React/TypeScript client uses the API for business data | Traced the router, session provider, Axios transport, query hooks, forms and resource screens. Browser storage is used for theme preference. Live counts come from scoped queries and an attendance aggregation. The landing preview is a static screenshot, and the synthetic data generator runs on explicit demo creation. |
| Role-based workforce application | Ran Admin, HR Manager and Employee journeys. The directory, employee profile and tabs, attendance, leave, departments, reports and activity views have working routes. The personal portal uses the same APIs with server-enforced ownership. Theme and account controls live in the shell. There is no standalone Settings screen. |
| Persistent authentication and private demo data | Exercised real login, refresh, logout, account state checks, workspace isolation and expiration. The production-entry-point test restarted the API against the same database, restored the cookie session and read the edited employee. |
| Database and audit consistency | Inspected the seven models and their indexes. Ran duplicate and concurrent write cases plus a conflicting attendance batch on a replica set. Read the resulting employee, attendance, leave and audit documents independently of the UI. |
| Build, dependencies and deployment | Reviewed both manifests and locks, build/lint/test configuration, Dockerfile, Compose, CI workflow, Vercel rewrite and environment examples. Rebuilt the client and ran the suites. Runtime packages have identifiable source or build uses. Prettier is a development tool and has no CI gate. |
| Historical baseline and removed code | The checkout contains the updated source without Git history. The original 16 findings, old lint count and deleted files in the [release report](EMPLOYEEHUB_RELEASE_REPORT.md) describe the earlier audit. The current implementation was available for independent verification. |

## Security and data integrity

| Boundary | Verification |
| --- | --- |
| Sessions and credentials | Login requires a live, active account. Account responses are explicitly shaped. The password and refresh digest are excluded by default from model reads. The access JWT has a ten-minute validity and protected routes check the backing session. Refresh rotates the digest atomically and preserves the original expiry. Tested old-cookie rejection, disabled/deleted users, logout and process restart. |
| Role and ownership | Direct HTTP tests used ordinary provisioned identities. An employee was denied the directory, another employee's information and attendance writes. Privileged account provisioning is restricted to the live administrator and accepts HR or Employee. HR salary visibility and department-write restrictions were checked independently of the navigation. |
| Demo lifetime and limits | A write in one sandbox stayed out of a second sandbox and the live workspace. The TTL test inspected a common expiration and a TTL index in each of the seven collections. It advanced the test records' expiry, observed access and refresh denial, and polled until MongoDB physically deleted the records. A live user survived. The local test accelerated the TTL monitor. A fresh API process accepted 18 demo launches from one client and returned 429 on the 19th. |
| Attendance and leave | Verified local calendar dates, time ordering, uniqueness, concurrent marks, overlapping requests, self-approval denial and allowed transitions. A batch containing a conflict with approved leave returned 409 and committed zero marks. Cancelling approved annual leave restored the allowance to 20. |
| Audit and export | Verified the actor, target, timestamp and expected change events in the workflow. The audit write shares the business transaction. Seeded demo history uses a synthetic actor label. Audit records are ordinary MongoDB documents accessible to a database operator. The browser downloaded a CSV containing a leading formula prefix, comma and embedded quotes. The exported field had the protective apostrophe and escaped quotes. |
| Web deployment boundary | Tested credentialed CORS preflight, untrusted-origin and missing-header rejection, and production HttpOnly, Secure and SameSite=None cookie attributes. The Chromium run used distinct loopback origins. Real TLS termination, proxy hops and third-party-cookie policy depend on the chosen hostnames. |

## Problems found and corrected

- A calendar could hide a recorded mark made on the day an employee was archived. The profile now displays the stored mark, and the eligible daily roster continues to apply the documented archive date. Leave-utilization reporting also stops counting dates after employment ends.
- The balance route returned a full allowance for a nonexistent employee. It now checks for a matching profile in the authenticated workspace and returns 404. Identifier comparisons now use normalized ObjectIds, including personal-profile lookup and department filtering.
- A demo seeded around New Year could contain leave spanning two policy years. Sample ranges now stay within the applicable year. The report date iterator also has a numeric end bound.
- A public-page reload could lose the selected dark theme. The client applies the preference before React mounts. At 1024px the desktop sidebar now collapses correctly, and the account menu dismisses on outside click or Escape.
- Resizing a report from desktop to mobile could make the page 552px wider than the viewport. The plot now contains its chart and tooltip. An earlier 360px calendar showed 26 clipped day labels in the test month. The small-screen calendar uses short labels and a visible key. Long profile values can wrap.
- The landing preview overfilled its frame. Its dimensions are now bounded, and the secondary action takes signed-in reviewers back to their workspace. An API address pointed at an HTML frontend now produces a configuration error in the client.

## Browser review

Chromium exercised 14 Admin, 11 HR and seven Employee route or tab states in each theme at **360, 390, 768, 1024, 1440 and 1920px**. That is 384 combinations within three layout tests. The sweep checked the expected path and theme, uncaught page exceptions, visible main-content errors, document overflow and narrow calendar cells. Wide tables retain their own horizontal scroll areas. Interactive tests exercised the drawer, sidebar, dialogs, menus, forms, employee search and downloads.

| Screens captured from the running app | Review focus |
| --- | --- |
| [Public landing](docs/screenshots/landing.png) · [Login](docs/screenshots/login.png) | Navigation, preview framing, access to login and the role selector |
| [Overview](docs/screenshots/overview.png) · [Mobile dark overview](docs/screenshots/overview-mobile-dark.png) | KPI hierarchy, chart labels, date controls and stacked cards |
| [Directory](docs/screenshots/directory.png) · [Profile](docs/screenshots/profile.png) · [Calendar](docs/screenshots/calendar.png) | Search and filters, readable employment details, calendar status labels |
| [Attendance](docs/screenshots/attendance.png) · [Leave](docs/screenshots/leaves.png) · [Departments](docs/screenshots/departments.png) | Register actions, approval states, cards and dialogs |
| [Reports](docs/screenshots/reports.png) · [Activity](docs/screenshots/activity.png) | Department and range controls, sortable data, export and traceable changes |

## End-to-end workflow results

| Step | Observed outcome |
| --- | --- |
| 1. Create an employee | Admin created a department and an employee. The profile existed in MongoDB and was searchable in the browser. |
| 2. Edit and restart | The edited designation and reporting manager remained available after an actual Node API restart. The original cookie restored the same administrator. |
| 3. Mark and correct attendance | HR corrected an absent mark to present with in/out times and a reason. A browser workflow also corrected a present mark to absent. |
| 4–5. Request and approve leave | A provisioned employee submitted annual leave. A separate HR account approved it in the same organization. Browser tests exercised personal submission/cancellation and the HR approval control. |
| 6. Check metrics and balances | The register showed Leave. With two active employees, the overview contained one on leave, one unmarked and zero absent. Cancellation restored the balance. |
| 7. Inspect audit history | Database records included create, edit, correction, approval, cancellation and archive events. The profile activity tab displayed the correction and archive after reload. |
| 8. Export | Chromium downloaded actual directory and report CSVs. Tests inspected the quoted employee field and the report columns. |
| 9. Archive | The active roster and account state changed. Earlier events, the same-day attendance mark and the cancelled leave record remained accessible to authorized management. |
| 10. Isolate demos | Separate demo launches produced different workspaces. A department created in one stayed out of the other and the live organization. |

## Verification results

| Local command or check | Actual result |
| --- | --- |
| `npm test --prefix server` | 26 passed across three Vitest files. Includes Supertest, database reads, a real API restart and TTL cleanup. |
| `npm run e2e --prefix client` | Seven Chromium tests passed. The screenshot-enabled run completed in 2.3 minutes. A final rerun against the updated API passed in 1.7 minutes. |
| `npm run lint --prefix server` and `npm run lint --prefix client` | Both passed. |
| `npm run typecheck --prefix client` and `npm run build --prefix client` | Both passed with Node 24.14.0. Vite emitted the production assets. |
| npm advisory checks for client and server | Both returned zero known vulnerabilities at the time of the check. |
| `docker compose --env-file server/.env.example config --no-env-resolution --quiet` | Configuration parsed. The Docker engine was unavailable for a container startup test. |

Reproduction commands and local MongoDB binary configuration are in the [README verification section](README.md#verification). Test source is available in [the API suite](server/tests/api.test.js), [policy cases](server/tests/policy.test.js), [persistence and expiry suite](server/tests/portfolio.test.js), [layout matrix](client/e2e/layout.spec.ts), [operations workflow](client/e2e/operations.spec.ts) and [role journeys](client/e2e/workspace.spec.ts).

## Deployment and release decision

1. Create an Atlas replica set, an application database user and a network allowlist for the API host. The server checks transaction support and initializes indexes before it listens.
2. On the Express host use root `server`, Node 24, `npm ci --omit=dev`, `npm start` and readiness path `/ready`. Set the database URI, server-only signing secret, production environment, exact frontend origins, timezone, demo flag, cookie mode and verified proxy settings.
3. On Vercel use root `client`, the Vite preset, `npm ci`, `npm run build` and output `dist`. Set the HTTPS API address ending in `/api` and enable the demo entry. The rewrite supports direct navigation to SPA routes.
4. On the deployed domains, verify readiness, a nested route, a demo for each role, cookie restoration after reload, logout and two independent browser sessions. The public link in the README is pending these checks. Full commands, variable names, example values and provisioning instructions are in the [deployment guide](README.md#deployment).

**Remaining limits.** Hosted CI, a public HTTPS pair, Docker startup and Safari/Firefox behavior have no run evidence in this audit. The small-organization design uses per-process rate limits, materializes the daily roster, caps history and groups historical reports using current department assignments. Settings are environment-managed and account recovery requires operator intervention. OpenAPI describes inputs and operations in more detail than successful response bodies. Capacity under load, accessibility conformance, disaster recovery and migration of legacy identities or records require separate verification before use with real employee data.

