import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { createApp } from "../app.js";
import { User, Attendance, initializeModels } from "../domain/models.js";
import { today, shiftDay } from "../domain/policy.js";

let db, app, token, dept, employee, worker, leaveId, other, adminCookie;
const date = today(),
  future = shiftDay(date, 4);
const person = {
  fullName: "Taylor Green",
  employeeCode: "EH-100",
  email: "taylor@example.test",
  designation: "Designer",
  joiningDate: shiftDay(date, -30),
  salary: 85000,
};
const password = "Temporary-test-only-2026";
function call(method, path, access, body) {
  const agent = request(app);
  let r = agent[method]("/api" + path).set("X-EmployeeHub", "1");
  if (access) r = r.set("Authorization", "Bearer " + access);
  return body ? r.send(body) : r;
}
beforeAll(async () => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.DEMO_ENABLED = "true";
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(db.getUri());
  await initializeModels();
  app = createApp();
  await User.create({
    workspace: "live",
    fullName: "Admin",
    email: "admin@example.test",
    password: await bcrypt.hash(password, 4),
    role: "admin",
  });
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
}, 30000);
describe("authenticated organization API", () => {
  it("rejects public registration, bad credentials, untrusted origins and missing CSRF header", async () => {
    await call("post", "/auth/signup", null, { role: "admin" }).expect(404);
    await call("post", "/auth/login", null, {
      email: "admin@example.test",
      password: "wrong",
    }).expect(401);
    await call("post", "/auth/login", null, {
      email: "admin@example.test",
      password,
      role: "admin",
    }).expect(422);
    await request(app).post("/api/auth/login").expect(403);
    await call("post", "/auth/refresh")
      .set("Origin", "https://untrusted.example")
      .expect(403);
  });
  it("publishes API contracts, readiness and credentialed CORS for the configured frontend", async () => {
    await request(app).get("/health").expect(200);
    await request(app).get("/ready").expect(200);
    const specification = (
      await request(app).get("/api/openapi.json").expect(200)
    ).body;
    expect(
      specification.components.schemas.EmployeeInput.properties.employeeCode,
    ).toBeDefined();
    const preflight = await request(app)
      .options("/api/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "x-employeehub")
      .expect(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
  });
  it("sets Secure, HttpOnly and SameSite=None for cross-site production cookies", async () => {
    const previousMode = process.env.NODE_ENV,
      previousSite = process.env.COOKIE_SAMESITE;
    try {
      process.env.NODE_ENV = "production";
      process.env.COOKIE_SAMESITE = "none";
      const response = await call("post", "/auth/login", null, {
        email: "admin@example.test",
        password,
      }).expect(200);
      const cookie = response.headers["set-cookie"][0];
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=None");
    } finally {
      if (previousMode === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousMode;
      if (previousSite === undefined) delete process.env.COOKIE_SAMESITE;
      else process.env.COOKIE_SAMESITE = previousSite;
    }
  });
  it("issues a protected refresh cookie, rotates and rejects reuse", async () => {
    const r = await call("post", "/auth/login", null, {
      email: "admin@example.test",
      password,
    }).expect(200);
    const cookie = r.headers["set-cookie"][0];
    expect(cookie).toContain("HttpOnly");
    expect(r.body.data.user).not.toHaveProperty("password");
    const next = await call("post", "/auth/refresh")
      .set("Cookie", cookie.split(";")[0])
      .expect(200);
    await call("post", "/auth/refresh")
      .set("Cookie", cookie.split(";")[0])
      .expect(401);
    token = next.body.data.accessToken;
    adminCookie = next.headers["set-cookie"][0].split(";")[0];
  });
  it("creates employees, rejects duplicate identifiers and persists edits", async () => {
    dept = (
      await call("post", "/departments", token, { name: "Design" }).expect(201)
    ).body.data._id;
    const input = { ...person, department: dept };
    employee = (await call("post", "/employees", token, input).expect(201)).body
      .data._id;
    await call("post", "/employees", token, {
      ...input,
      email: "different@example.test",
    }).expect(409);
    await call("put", "/employees/" + employee, token, {
      ...input,
      designation: "Senior designer",
    }).expect(200);
    expect(
      (await call("get", "/employees/" + employee, token)).body.data
        .designation,
    ).toBe("Senior designer");
    other = (
      await call("post", "/employees", token, {
        ...input,
        employeeCode: "EH-101",
        email: "other@example.test",
      })
    ).body.data._id;
    await call("post", "/auth/accounts", token, {
      employee,
      password,
      role: "admin",
    }).expect(422);
    await call("post", "/auth/accounts", token, {
      employee,
      password,
      role: "employee",
    }).expect(201);
    worker = (
      await call("post", "/auth/login", null, { email: person.email, password })
    ).body.data.accessToken;
  });
  it("enforces ownership and role checks for profiles, register, activity and directory", async () => {
    for (const path of [
      "/employees",
      "/employees/" + other,
      "/attendance?employee=" + other,
      "/activity?employee=" + other,
    ])
      await call("get", path, worker).expect(403);
    await call("get", "/employees/" + employee, worker).expect(200);
    await call("get", "/employees/" + employee.toUpperCase(), worker).expect(200);
    await call("get", "/balances?employee=" + new mongoose.Types.ObjectId(), token).expect(404);
    await call("post", "/attendance", worker, {}).expect(403);
    await call("delete", "/departments/" + dept, token).expect(409);
  });
  it("serializes concurrent marks and records corrections", async () => {
    const row = { employee, status: "Present", checkIn: "09:00" };
    await call("post", "/attendance", token, {
      date,
      rows: [{ ...row, checkOut: "08:00" }],
    }).expect(422);
    const results = await Promise.all(
      [1, 2].map(() =>
        call("post", "/attendance", token, { date, rows: [row] }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    await call("post", "/attendance", token, {
      date,
      rows: [{ employee, status: "Absent", reason: "Supervisor correction" }],
    }).expect(200);
    expect(
      await Attendance.countDocuments({ workspace: "live", employee, date }),
    ).toBe(1);
    const report = (await call("get", "/dashboard", token)).body.data;
    expect(report.metrics).toEqual({
      Active: 2,
      Present: 0,
      Absent: 1,
      Unmarked: 1,
      Leave: 0,
    });
    expect(
      (
        await call("get", "/activity?employee=" + employee, token)
      ).body.data.some((x) => x.action === "Attendance corrected"),
    ).toBe(true);
  });
  it("guards overlap, ownership, decisions and derived leave balances", async () => {
    const body = {
      fromDate: future,
      toDate: future,
      leaveType: "Annual",
      reason: "Family visit",
    };
    await call("post", "/leaves", worker, { ...body, employee: other }).expect(
      422,
    );
    await call("post", "/leaves", worker, {
      ...body,
      toDate: shiftDay(future, -1),
    }).expect(422);
    const responses = await Promise.all(
      [1, 2].map(() => call("post", "/leaves", worker, body)),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    leaveId = responses.find((r) => r.status === 201).body.data._id;
    await call("patch", "/leaves/" + leaveId, worker, {
      status: "Approved",
    }).expect(403);
    await call("patch", "/leaves/" + leaveId, token, {
      status: "Rejected",
    }).expect(422);
    await call("patch", "/leaves/" + leaveId, token, {
      status: "Approved",
    }).expect(200);
    expect(
      (await call("get", "/balances?year=" + future.slice(0, 4), worker)).body
        .data.Annual,
    ).toBe(19);
    expect(
      (await call("get", "/attendance?date=" + future, worker)).body.data[0]
        .status,
    ).toBe("Leave");
    await call("patch", "/leaves/" + leaveId, token, {
      status: "Approved",
    }).expect(409);
    await call("patch", "/leaves/" + leaveId, worker, {
      status: "Cancelled",
    }).expect(200);
    expect(
      (await call("get", "/balances?year=" + future.slice(0, 4), worker)).body
        .data.Annual,
    ).toBe(20);
  });
  it("isolates demo writes and privileges across independent sessions", async () => {
    const first = (
      await call("post", "/auth/demo", null, { role: "admin" }).expect(200)
    ).body.data;
    const second = (
      await call("post", "/auth/demo", null, { role: "hr" }).expect(200)
    ).body.data;
    await call("get", "/employees/" + employee, first.accessToken).expect(404);
    await call(
      "get",
      "/employees/" + first.user.employee,
      second.accessToken,
    ).expect(404);
    await call("post", "/departments", second.accessToken, {
      name: "Private",
    }).expect(403);
    expect(
      (
        await call("get", "/employees", second.accessToken)
      ).body.data.items.every(
        (p) => p.salary === undefined || p._id === second.user.employee,
      ),
    ).toBe(true);
    await call("post", "/departments", first.accessToken, {
      name: "Demo edits",
    }).expect(201);
    const names = async (t) =>
      (await call("get", "/departments", t)).body.data.map((d) => d.name);
    expect(await names(second.accessToken)).not.toContain("Demo edits");
    expect(await names(token)).not.toContain("Demo edits");
  });
  it("denies disabled and deleted users, preserves archived history and revokes logout", async () => {
    const user = await User.findOne({ workspace: "live", employee });
    await call("patch", "/auth/accounts/" + user.id, token, {
      isActive: false,
    }).expect(204);
    await call("get", "/auth/profile", worker).expect(401);
    await call("patch", "/auth/accounts/" + user.id, token, {
      isActive: true,
    }).expect(204);
    const fresh = (
      await call("post", "/auth/login", null, { email: person.email, password })
    ).body.data.accessToken;
    await User.deleteOne({ _id: user.id });
    await call("get", "/auth/profile", fresh).expect(401);
    await call("delete", "/employees/" + employee, token).expect(204);
    expect(await Attendance.countDocuments({ employee })).toBe(1);
    await call("post", "/auth/logout").set("Cookie", adminCookie).expect(204);
    await call("get", "/dashboard", token).expect(401);
  });
});
