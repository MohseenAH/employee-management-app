import { z } from "zod";
import {
  batchFields,
  employeeFields,
  leaveFields,
  objectId,
  name,
  email,
  secret,
} from "./domain/policy.js";
const department = z
  .object({ name, manager: objectId.nullable().optional() })
  .strict();
const login = z
  .object({ email, password: z.string().min(1).max(128) })
  .strict();
const decision = z
  .object({
    status: z.enum(["Approved", "Rejected", "Cancelled"]),
    reason: z.string().max(250).optional(),
  })
  .strict();
const models = {
  EmployeeInput: employeeFields,
  DepartmentInput: department,
  LeaveInput: leaveFields,
  AttendanceBatch: batchFields,
  Login: login,
  Demo: z.object({ role: z.enum(["admin", "hr", "employee"]) }).strict(),
  Decision: decision,
  Account: z
    .object({
      employee: objectId,
      password: secret,
      role: z.enum(["employee", "hr"]),
    })
    .strict(),
  AccountStatus: z.object({ isActive: z.boolean() }).strict(),
};
export function describeContracts(spec) {
  spec.components.schemas = Object.fromEntries(
    Object.entries(models).map(([key, schema]) => {
      const json = z.toJSONSchema(schema, {
        io: "input",
        unrepresentable: "any",
      });
      delete json.$schema;
      return [key, json];
    }),
  );
  for (const [method, path, schema] of [
    ["post", "/auth/login", "Login"],
    ["post", "/auth/demo", "Demo"],
    ["post", "/auth/accounts", "Account"],
    ["patch", "/auth/accounts/{id}", "AccountStatus"],
    ["post", "/employees", "EmployeeInput"],
    ["put", "/employees/{id}", "EmployeeInput"],
    ["post", "/departments", "DepartmentInput"],
    ["put", "/departments/{id}", "DepartmentInput"],
    ["post", "/attendance", "AttendanceBatch"],
    ["post", "/leaves", "LeaveInput"],
    ["patch", "/leaves/{id}", "Decision"],
  ]) {
    spec.paths[path][method].requestBody = {
      required: true,
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/" + schema },
        },
      },
    };
  }
  for (const [path, names] of Object.entries({
    "/employees": [
      "search",
      "department",
      "status",
      "sort",
      "order",
      "page",
      "limit",
    ],
    "/attendance": ["date", "department", "employee"],
    "/calendar": ["employee", "month"],
    "/dashboard": ["from", "to", "department"],
    "/balances": ["employee", "year"],
    "/activity": ["employee"],
    "/leaves": ["employee", "department", "status"],
  })) {
    spec.paths[path].get.parameters.push(
      ...names.map((name) => ({
        name,
        in: "query",
        schema: {
          type: ["page", "limit"].includes(name) ? "integer" : "string",
        },
      })),
    );
  }
  spec.components.schemas.Error = {
    type: "object",
    required: ["message"],
    properties: { message: { type: "string" } },
  };
  for (const operations of Object.values(spec.paths))
    for (const operation of Object.values(operations)) {
      for (const code of ["401", "403", "409", "422"])
        operation.responses[code].content = {
          "application/json": {
            schema: { $ref: "#/components/schemas/Error" },
          },
        };
    }
}
