import { it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

import { today, shiftDay } from "../domain/policy.js";
import {
  Employee,
  User,
  Attendance,
  Leave,
  AuditLog,
  RefreshSession,
} from "../domain/models.js";
import { seedDemo } from "../domain/demo.js";

let db, server, origin;
const pass = randomBytes(20).toString("hex");
const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: "0",
  ORG_TIMEZONE: "Asia/Kolkata",
  CLIENT_ORIGINS: "https://people.example.test",
  JWT_SECRET: randomBytes(40).toString("hex"),
  DEMO_ENABLED: "true",
  BOOTSTRAP_EMAIL: "admin@example.test",
  BOOTSTRAP_PASSWORD: pass,
};
async function start() {
  server = spawn(process.execPath, ["server.js"], {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  for await (const line of createInterface({ input: server.stdout })) {
    const port = /EmployeeHub listening on (\d+)/.exec(line);
    if (port) {
      origin = "http://127.0.0.1:" + port[1];
      return;
    }
  }
  throw Error("API startup failed");
}
async function stop() {
  if (server && server.exitCode === null) {
    const ended = once(server, "exit");
    server.kill();
    await ended;
  }
  server = null;
}
async function api(method, path, token, body, status = 200, cookie) {
  const response = await fetch(origin + "/api" + path, {
    method,
    headers: {
      "X-EmployeeHub": "1",
      "Content-Type": "application/json",
      Origin: env.CLIENT_ORIGINS,
      ...(token && { Authorization: "Bearer " + token }),
      ...(cookie && { Cookie: cookie }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  expect(response.status, method + " " + path).toBe(status);
  return {
    data: response.status === 204 ? null : (await response.json()).data,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const login = (email) =>
  api("POST", "/auth/login", null, { email, password: pass });
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({
    replSet: { count: 1, args: ["--setParameter", "ttlMonitorSleepSecs=1"] },
  });
  env.MONGO_URI = db.getUri("audit");
  await mongoose.connect(env.MONGO_URI);
  const bootstrap = spawn(process.execPath, ["scripts/bootstrap.js"], {
    env,
    stdio: "ignore",
  });
  expect((await once(bootstrap, "exit"))[0]).toBe(0);
  await start();
}, 180000);
afterAll(async () => {
  await stop();
  await mongoose.disconnect();
  await db?.stop();
}, 30000);

it("persists employee changes and sessions across an API process restart, then reconciles attendance, leave, archive and audit", async () => {
  const date = today(env.ORG_TIMEZONE),
    yesterday = shiftDay(date, -1);
  const admin = await login(env.BOOTSTRAP_EMAIL),
    token = admin.data.accessToken;
  const department = (
    await api("POST", "/departments", token, { name: "Field services" }, 201)
  ).data._id;
  const input = {
    department,
    joiningDate: shiftDay(date, -80),
    designation: "Analyst",
    fullName: "River Moss",
    employeeCode: "QA-01",
    email: "river@example.test",
    salary: 73000,
  };
  const worker = (await api("POST", "/employees", token, input, 201)).data._id;
  const manager = (
    await api(
      "POST",
      "/employees",
      token,
      {
        ...input,
        fullName: "Dana Lee",
        employeeCode: "QA-02",
        email: "dana@example.test",
      },
      201,
    )
  ).data._id;
  for (const [employee, role] of [
    [worker, "employee"],
    [manager, "hr"],
  ])
    await api(
      "POST",
      "/auth/accounts",
      token,
      { employee, role, password: pass },
      201,
    );
  await api("PUT", "/employees/" + worker, token, {
    ...input,
    designation: "Field lead",
    manager,
  });
  await stop();
  await start();
  const restored = await api(
    "POST",
    "/auth/refresh",
    null,
    null,
    200,
    admin.cookie,
  );
  expect(restored.data.user.id).toBe(admin.data.user.id);
  expect(
    (await api("GET", "/employees/" + worker, token)).data.manager.fullName,
  ).toBe("Dana Lee");
  expect((await Employee.findById(worker)).designation).toBe("Field lead");
  const employeeToken = (await login(input.email)).data.accessToken,
    hr = (await login("dana@example.test")).data.accessToken;
  await api("POST", "/attendance", hr, {
    date: yesterday,
    rows: [{ employee: worker, status: "Absent" }],
  });
  await api("POST", "/attendance", hr, {
    date: yesterday,
    rows: [
      {
        employee: worker,
        status: "Present",
        checkIn: "09:15",
        checkOut: "17:00",
        reason: "Supervisor verified arrival",
      },
    ],
  });
  expect(
    (await Attendance.findOne({ employee: worker, date: yesterday })).status,
  ).toBe("Present");
  const leave = (
    await api(
      "POST",
      "/leaves",
      employeeToken,
      {
        fromDate: date,
        toDate: date,
        leaveType: "Annual",
        reason: "Personal time",
      },
      201,
    )
  ).data._id;
  await api("PATCH", "/leaves/" + leave, hr, { status: "Approved" });
  expect((await api("GET", "/dashboard", token)).data.metrics).toEqual({
    Active: 2,
    Leave: 1,
    Unmarked: 1,
    Present: 0,
    Absent: 0,
  });
  expect(
    (await api("GET", "/attendance?date=" + date, employeeToken)).data[0]
      .status,
  ).toBe("Leave");
  await api(
    "POST",
    "/attendance",
    hr,
    {
      date,
      rows: [
        { employee: manager, status: "Present" },
        { employee: worker, status: "Absent" },
      ],
    },
    409,
  );
  expect(await Attendance.countDocuments({ date })).toBe(0);
  await api("PATCH", "/leaves/" + leave, employeeToken, {
    status: "Cancelled",
  });
  expect((await api("GET", "/balances", employeeToken)).data.Annual).toBe(20);
  await api("POST", "/attendance", hr, {
    date,
    rows: [{ employee: worker, status: "Present" }],
  });
  await api("DELETE", "/employees/" + worker, token, null, 204);
  expect((await api("GET", "/employees/" + worker, token)).data.status).toBe(
    "Archived",
  );
  expect(
    (
      await api(
        "GET",
        "/calendar?employee=" + worker + "&month=" + date.slice(0, 7),
        token,
      )
    ).data.find((r) => r.date === date).status,
  ).toBe("Present");
  await api("GET", "/auth/profile", employeeToken, null, 401);
  const actions = await AuditLog.find({ employee: worker })
    .sort({ createdAt: 1 })
    .lean();
  expect(actions.map((a) => a.action)).toEqual(
    expect.arrayContaining([
      "Employee created",
      "Employee updated",
      "Leave approved",
      "Leave cancelled",
      "Attendance corrected",
      "Employee archived",
    ]),
  );
  expect(actions.every((a) => a.actorId && a.target && a.createdAt)).toBe(true);
  expect(JSON.stringify(actions)).not.toContain(pass);
  expect((await Leave.findById(leave)).status).toBe("Cancelled");
}, 45000);

it("expires access before MongoDB TTL physically removes all seven sandbox collections", async () => {
  const session = await api("POST", "/auth/demo", null, { role: "admin" });
  const user = await User.findById(session.data.user.id);
  const models = Object.values(mongoose.models),
    scope = { workspace: user.workspace };
  expect(models).toHaveLength(7);
  for (const model of models) {
    const rows = await model.find(scope).select("expiresAt").lean();
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows.every((r) => r.expiresAt.getTime() === user.expiresAt.getTime()),
    ).toBe(true);
    expect(
      (await model.collection.indexes()).some(
        (i) => i.expireAfterSeconds === 0 && i.key.expiresAt === 1,
      ),
    ).toBe(true);
  }
  const expiry = new Date(Date.now() - 1000);
  await RefreshSession.updateMany(scope, { expiresAt: expiry });
  await api("GET", "/auth/profile", session.data.accessToken, null, 401);
  await api("POST", "/auth/refresh", null, null, 401, session.cookie);
  for (const model of models)
    await model.updateMany(scope, { expiresAt: expiry });
  await expect
    .poll(
      async () =>
        (await Promise.all(models.map((m) => m.countDocuments(scope)))).reduce(
          (a, b) => a + b,
          0,
        ),
      { timeout: 20000 },
    )
    .toBe(0);
  expect(
    await User.exists({ workspace: "live", email: env.BOOTSTRAP_EMAIL }),
  ).toBeTruthy();
}, 30000);

it("bounds repeated demo creation and preserves demo leave policy at New Year", async () => {
  await stop();
  await start();
  const sample = await seedDemo("employee", "2026-01-01");
  for (const l of await Leave.find({ workspace: sample.workspace }))
    expect(l.fromDate.slice(0, 4)).toBe(l.toDate.slice(0, 4));
  for (let i = 0; i < 18; i++)
    await api("POST", "/auth/demo", null, { role: "employee" });
  await api("POST", "/auth/demo", null, { role: "employee" }, 429);
}, 45000);
