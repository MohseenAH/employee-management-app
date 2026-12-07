# EmployeeHub production deployment

**Release verification · 7 December 2026**

| Public endpoint | Purpose |
| --- | --- |
| [EmployeeHub](https://employee-management-app-by-mh.vercel.app) | Canonical recruiter frontend. Choose **Try demo** and select a role. |
| [API health](https://employeehub-api-a7su.onrender.com/health) | Express liveness |
| [Database readiness](https://employeehub-api-a7su.onrender.com/ready) | Express pings the live MongoDB database |
| [API reference](https://employee-management-app-by-mh.vercel.app/api/openapi.json) | OpenAPI JSON through the same-origin Vercel route |

The [application release commit](https://github.com/MohseenAH/employee-management-app/commit/e48eb7ddeb5aa96e2e1b15f91a74e8d97890bcf5) passed [hosted CI](https://github.com/MohseenAH/employee-management-app/actions/runs/47760777434) and [deployed to Vercel](https://vercel.com/mohsin743hawaldar-6100s-projects/employee-management-app/7EYWRZEgPcrwnHfk75zYmchtNpai). The Render Blueprint synchronized the canonical origin and cookie settings on the existing Free service.

## Deployment blockers and fixes

- Vercel originally ran Vite from the repository root, which has no npm manifest. During recovery, the project had the correct client root but a development-server build override. The project now builds the TypeScript/Vite client from its own lockfile with the settings below.
- Atlas lacked both Render outbound networks. The service reported a TLS alert and no selectable primary. After both ranges became active and Render redeployed, the existing database URI worked. Startup completed on Node 24.14.0 with MongoDB driver 7.9.1 and Mongoose 9.13.2. Readiness and transaction-backed demo seeding succeeded without a TLS or driver change.
- The former Vercel hostname returns HTTP 307 to the canonical hostname above. The browser sent the canonical origin, while Render trusted the former address. Initial public browser tests failed with an untrusted-origin response. A temporary forwarding function did not address the redirect and was removed. The release uses a same-origin external rewrite and a single exact canonical origin.

## Hosting configuration

| Component | Deployed configuration |
| --- | --- |
| Vercel | Root `client`, framework Vite, Node 24, install `npm ci --include=dev`, build `npm run build`, output `dist` |
| Browser API | `VITE_API_BASE_URL=/api`, `VITE_API_TIMEOUT_MS=90000`. The API rewrite targets the Render service before the SPA fallback. |
| Render | Free Node service in Oregon. Root `server`, build `npm ci --omit=dev`, start `npm start`, health path `/ready`, provider-assigned `PORT` |
| Express | `NODE_ENV=production`, `NODE_VERSION=24.14.0`, `CLIENT_ORIGINS=https://employee-management-app-by-mh.vercel.app`, `COOKIE_SAMESITE=lax`, `DEMO_ENABLED=true`, `ORG_TIMEZONE=Asia/Kolkata` |
| Secrets and proxy | Keep `MONGO_URI` and Render-generated `JWT_SECRET` in Render. Configure `TRUST_PROXY_HOPS` for the actual trusted path. Express uses process-local rate limits. |
| Atlas | Dedicated EmployeeHub project, Free Cluster0 in AWS Mumbai. The active database is `test`. Atlas Data Explorer showed all seven `hub_*` collections there. The service account uses SCRAM and currently has `readWriteAnyDatabase@admin`. |
| Network access | Atlas showed both service ranges as Active: `74.220.48.0/24` and `74.220.56.0/24`. These are shared Render egress ranges. Existing unrelated access entries were preserved. |

The database name in the setup example is for new installations. Pointing this deployment at a different database would switch the dataset. Narrow the database user's privileges to read/write on the actual application database before storing real workforce data. Connection, index initialization and transaction checks verified that the configured URI works. Its secret value was never copied into the release record.

## Public verification

| Check | Result |
| --- | --- |
| Express and Atlas | Direct HTTPS `/health` returned 200 with `ok`. `/ready` returned 200 with `ready`. Seed transactions created separate demo workspaces. |
| Browser API and CORS | Credentialed Render preflight from the canonical frontend returned 204, the exact allowed origin and credentials enabled. |
| Origin and CSRF checks | Two independent refresh requests returned 403, one missing the application header and one carrying a foreign origin. |
| Session cookie | Through the canonical frontend, the API issued an HttpOnly, Secure, SameSite=Lax refresh cookie restricted to `/api/auth`. Both observed initial cookies had a 60-minute lifetime. |
| Session restoration and logout | Two independent sessions returned 200 for their bearer profile and rotated the cookie on refresh. Logout returned 204. Refresh with the logged-out cookie returned 401. Cookie values and bearer tokens were kept out of verification output. |
| Demo isolation | Two independent workspaces each listed the four seeded departments with disjoint document IDs. |
| One-hour expiry and cleanup | A fresh Employee demo issued at 11:40 IST had a 12:40 IST expiry. Atlas returned its synthetic employee by exact ID before expiry. After the full hour, an explicit refresh with the original cookie returned 401. A later read of the same collection and ID showed zero records. This checks both session rejection and database cleanup. |
| Public pages and errors | Direct requests to the canonical landing page and `/app/reports` returned 200 with the EmployeeHub document title. The proxied OpenAPI document returned 200 with the EmployeeHub API title. An anonymous profile request returned JSON 401 and an unknown authentication route returned JSON 404. |
| Chromium workflows | All four tests in `client/e2e/workspace.spec.ts` and `operations.spec.ts` passed against the canonical public URL in 1.9 minutes, using the installed Chromium executable and a remote base URL with no local web server. |
| Admin workflows | Verified reload restored the session, employee creation/editing, department creation/editing, marking and correcting attendance with a reason, archiving, persistence of historical attendance, audit history and CSV downloads. |
| Employee and HR workflows | At 390px the employee submitted and cancelled personal leave and was routed back to the personal dashboard from a restricted URL. In a separate HR demo, the manager approved a seeded pending request and opened reports. Separate role demos intentionally use different data. |
| After an idle interval | After more than 15 minutes without verification traffic, a fresh 390px Chromium session received a demo sign-in response in 5.97 seconds and displayed the employee dashboard in 6.56 seconds from navigation. This is one end-to-end observation. The provider's instance suspension state was not measured. |
| Second idle interval | After approximately 40 additional minutes without verification traffic, a direct readiness request returned 200 and `{"status":"ready"}` in 23.66 seconds. |

## Maintenance and redeployment

1. Push reviewed changes to `main` and check GitHub Actions. Vercel builds from `client`. A frontend configuration change needs a new production build.
2. For a Blueprint change, open EmployeeHub in Render, sync the intended commit, review the proposed changes and apply them. Confirm the web service becomes Live and both public probes return 200. Use **Manual Deploy → Deploy latest commit** for an API redeploy if necessary.
3. When a hostname changes, follow redirects to identify the canonical production origin. Update the exact allowlist in `render.yaml` and the rewrite destination in `client/vercel.json` as applicable. Test a fresh demo, reload a protected page, then sign out.
4. If database connectivity fails, compare the service's **Connect → Outbound IP Addresses** with Atlas Network Access. Check cluster availability, the application database user's privileges and the private driver URI. Keep TLS certificate verification enabled. [Render outbound addresses](https://render.com/docs/outbound-ip-addresses)
5. Track Vercel, Render and Atlas free-tier quotas and connection usage. Render Free services can sleep after 15 idle minutes; the frontend allows 90 seconds for API requests. The Oregon-to-Mumbai route adds latency. [Render Free limits](https://render.com/docs/free)
6. Rotate credentials in the provider dashboards. For a rollback, revert the deployment change in Git and redeploy, retaining the existing database. No paid service was activated during this release.
