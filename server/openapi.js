import { describeContracts } from "./openapi-schemas.js";
const entries = [
  ["post", "/auth/login", "Sign in", "Email and password"],
  ["post", "/auth/refresh", "Rotate refresh cookie"],
  ["post", "/auth/logout", "Revoke session"],
  ["post", "/auth/demo", "Start an expiring sandbox", "Role"],
  ["get", "/auth/profile", "Current account"],
  ["post", "/auth/accounts", "Provision linked employee or HR account"],
  ["patch", "/auth/accounts/{id}", "Enable or disable an account"],
  ["get", "/employees", "Search and paginate directory"],
  ["post", "/employees", "Create employee"],
  ["get", "/employees/{id}", "Employee profile"],
  ["put", "/employees/{id}", "Update employee"],
  ["delete", "/employees/{id}", "Archive employee"],
  ["get", "/departments", "List departments"],
  ["post", "/departments", "Create department"],
  ["put", "/departments/{id}", "Update department"],
  ["delete", "/departments/{id}", "Delete empty department"],
  ["get", "/attendance", "Effective daily register"],
  ["post", "/attendance", "Mark or correct a batch"],
  ["get", "/calendar", "Employee monthly attendance"],
  ["get", "/leaves", "Scoped leave history"],
  ["post", "/leaves", "Apply for personal leave"],
  ["patch", "/leaves/{id}", "Decide or cancel leave"],
  ["get", "/balances", "Yearly leave balances"],
  ["get", "/dashboard", "Workforce metrics and date-range report"],
  ["get", "/activity", "Recent scoped audit events"],
];
export const spec = {
  openapi: "3.1.0",
  info: { title: "EmployeeHub API", version: "1.0.0" },
  servers: [{ url: "/api" }],
  components: {
    securitySchemes: {
      access: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      refresh: { type: "apiKey", in: "cookie", name: "hub_refresh" },
    },
  },
  paths: {},
};
for (const [method, path, summary] of entries) {
  const operation = {
    summary,
    security: [{ access: [] }],
    parameters: [],
    responses: {
      "2XX": { description: "Success" },
      401: { description: "Session unavailable" },
      403: { description: "Permission denied" },
      409: { description: "Business conflict" },
      422: { description: "Validation failed" },
    },
  };
  if (["/auth/login", "/auth/demo"].includes(path)) operation.security = [];
  if (["/auth/logout", "/auth/refresh"].includes(path))
    operation.security = [{ refresh: [] }];
  if (path.includes("{id}"))
    operation.parameters.push({
      name: "id",
      in: "path",
      required: true,
      schema: { type: "string", pattern: "^[0-9a-f]{24}$" },
    });
  if (method !== "get")
    operation.parameters.push({
      name: "X-EmployeeHub",
      in: "header",
      required: true,
      schema: { type: "string", enum: ["1"] },
    });
  (spec.paths[path] ??= {})[method] = operation;
}

describeContracts(spec);
