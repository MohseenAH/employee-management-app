# EmployeeHub production deployment report

Status on 6 December 2026 — release commit 647511e published on main. Hosted CI passed. Public application verification is pending.

| Item | Status |
| --- | --- |
| Frontend URL | [Existing Vercel domain](https://employee-management-app-mauve-ten.vercel.app) serves the prior application. The build for 647511e failed. |
| Backend URL | Pending Render deployment |
| Database | Dedicated EmployeeHub project, Cluster0, Atlas Free in AWS Mumbai. Database credential, network allowlist and live transaction verification pending. |
| GitHub and hosted CI | Pushed 647511e to [main](https://github.com/MohseenAH/employee-management-app). [Hosted CI passed](https://github.com/MohseenAH/employee-management-app/actions/runs/47612626763). |
| Public HTTPS verification | Existing domain returned 200 at / with the previous title and 404 at /app/reports and /api/openapi.json. The local audit results are recorded separately in FINAL_PORTFOLIO_AUDIT.md. |

## Hosting selection and cost controls

Use a personal Vercel Hobby project, a Render Free Node web service and an Atlas Free cluster using Atlas Core. Render Free provides 750 instance hours shared across the workspace, sleeps after 15 idle minutes and can take about a minute to wake. Usage beyond bandwidth/build allowances can incur charges when a payment method is present. For a zero-cost release, confirm the account has no payment method or enforce applicable zero spending controls before activation. Free service shells and one-off jobs are unavailable. [Render limits](https://render.com/docs/free)

Vercel Hobby provides the static frontend and has usage quotas. A personal repository is appropriate for its Git integration. Atlas Free provides a three-node replica set, which matches the application's transaction topology requirement. Its aggregation and resource limits must be respected. Actual attendance, leave and demo transactions still need testing on the selected cluster. Keep optional Atlas paid backups disabled. [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [Atlas backup pricing](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)

## Prepared configuration

The root render.yaml explicitly selects plan free, Node 24.14.0, root server, npm ci --omit=dev, npm start and readiness path /ready. Render generates the signing secret. Database connection, exact frontend origin and trusted proxy-hop count are supplied through dashboard prompts. Select an available region near the Atlas cluster. [Blueprint specification](https://render.com/docs/blueprint-spec)

| Backend environment | Value or source |
| --- | --- |
| NODE_ENV | production |
| NODE_VERSION | 24.14.0 |
| MONGO_URI | Atlas driver SRV URI with employeehub database name, entered privately in Render |
| JWT_SECRET | Render-generated 256-bit value |
| CLIENT_ORIGINS | Actual HTTPS Vercel production origin |
| ORG_TIMEZONE | Asia/Kolkata |
| DEMO_ENABLED | true |
| COOKIE_SAMESITE | none for direct requests across unrelated Vercel and Render domains |
| TRUST_PROXY_HOPS | Set after confirming the actual proxy path |
| PORT | Supplied by Render |

On Vercel select root client, framework Vite, Node 24, install npm ci, build npm run build and output dist. Set VITE_API_BASE_URL to the actual HTTPS backend URL ending in /api, VITE_API_TIMEOUT_MS=90000, VITE_DEMO_ENABLED=true and VITE_GITHUB_URL to the selected repository. The existing vercel.json handles SPA routes. Vite variables are public and require a rebuild.

Direct cross-site cookies may be blocked by browser privacy settings. If observed, use a same-origin /api rewrite through Vercel to the actual Render backend before the SPA rewrite, switch the frontend API address to /api and set SameSite=lax. Confirm forwarded Origin, client IP handling and Set-Cookie behavior on the actual route before releasing. The backend URL is required to finalize this routing. Vercel currently documents a 120-second proxy timeout. [Vercel limits](https://vercel.com/docs/limits)

In Atlas, use an application database user and allow the Render service's listed outbound addresses. The recruiter demo requires no production administrator. If needed later, run npm run bootstrap --prefix server from a trusted local terminal with the production database URI and temporary bootstrap variables. Temporarily allow that terminal IP in Atlas and remove it afterwards.

## Verification record

| Check | Result in this deployment phase |
| --- | --- |
| Existing release documents and deployment files | Reviewed |
| Credential environment/file check | No matching deployment credential environment variables. Only example environment files were present in client and server. |
| Secret-pattern check | No matches for checked GitHub/AWS tokens, private-key headers or credential-bearing MongoDB URIs in publishable source |
| Git exclusions | Local environments, Vercel metadata, cache and build output are ignored |
| Documentation images | All 12 screenshot files are present |
| Client production build and lint | Passed after configurable timeout change |
| Hosted workflow | GitHub Actions completed successfully for the release commit |
| Public workflows | Blocked by the failed Vercel build and pending Render/Atlas connection |

Before publishing live links, record the actual results for landing and deep links, all three demo roles, refresh restoration, cookie flags, CORS/CSRF rejection, employee create/edit, attendance corrections, employee leave submission and independent approval, transactional rollback, isolation, one-hour expiry and TTL cleanup, mobile layout, API errors and the first request after idle suspension. Preserve the distinction between provider documentation and measured cold-start latency.

## Maintenance and redeployment

Push reviewed commits to the chosen repository and inspect GitHub Actions. Redeploy the connected Vercel and Render services, then check API /ready and browser session restoration. Update Vite variables before rebuilding when public hostnames change. Update CLIENT_ORIGINS with the exact approved production origin. Keep signing material and the Atlas URI in provider secret storage.

Monitor free quotas, Atlas storage/connection usage and expired-demo cleanup. Rate limits reset when the API process restarts. Resume an Atlas cluster if the provider pauses it for inactivity. Rotate database credentials privately in Atlas and Render, then restart the API and check readiness. Signing-secret rotation invalidates existing access JWTs. Revert a faulty application commit and redeploy both services, preserving the database and its historical records.

## Remaining blockers

Render loaded the Blueprint from the public repository. The database connection string must be entered into the provider secret field. The service outbound addresses must be allowed in Atlas. Resolve the [Vercel build failure](https://vercel.com/mohsin743hawaldar-6100s-projects/employee-management-app/D6bJdMLV7PqkgBZXaZb6uKxNuoE4) and verify both services on their public domains before advertising the release.
