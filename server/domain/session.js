import { randomBytes, createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { User, Employee, RefreshSession } from "./models.js";
import { today, email, requireThat, objectId, secret } from "./policy.js";
import {
  admin,
  audit,
  lockEmployee,
  result,
  scope,
  stamp,
  tx,
} from "./context.js";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const issuer = "employeehub";
const cookie = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.COOKIE_SAMESITE === "none" ? "none" : "lax",
  path: "/api/auth",
});
export const authLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 35,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many authentication attempts. Try again later." },
});
export const dto = (user) => ({
  today: today(),
  id: user.id,
  fullName: user.fullName,
  role: user.role,
  employee: user.employee || null,
  demo: user.workspace !== "live",
});
async function active(user) {
  requireThat(
    user?.isActive && (!user.expiresAt || user.expiresAt > new Date()),
    401,
    "Session unavailable",
  );
  if (user.employee)
    requireThat(
      await Employee.exists({
        _id: user.employee,
        workspace: user.workspace,
        status: "Active",
      }),
      401,
      "Account unavailable",
    );
  else requireThat(user.role === "admin", 401, "Employee account unavailable");
  return user;
}
function respond(res, user, session, raw) {
  const accessToken = jwt.sign({ sid: session.id }, process.env.JWT_SECRET, {
    subject: user.id,
    issuer,
    audience: "workforce",
    algorithm: "HS256",
    expiresIn: "10m",
  });
  res.cookie("hub_refresh", session.id + "." + raw, {
    ...cookie(),
    expires: session.expiresAt,
  });
  return result(res, { accessToken, user: dto(user) });
}
export async function startSession(res, user) {
  const raw = randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Math.min(Date.now() + 7 * 86400000, user.expiresAt?.getTime() ?? Infinity),
  );
  const session = await RefreshSession.create({
    workspace: user.workspace,
    user: user.id,
    digest: digest(raw),
    expiresAt,
  });
  return respond(res, user, session, raw);
}
export async function protect(req, res, next) {
  let claims;
  try {
    claims = jwt.verify(
      (req.headers.authorization || "").replace(/^Bearer /, ""),
      process.env.JWT_SECRET,
      { issuer, audience: "workforce", algorithms: ["HS256"] },
    );
  } catch {
    return res.status(401).json({ message: "Sign in to continue" });
  }
  const session = await RefreshSession.exists({
    _id: claims.sid,
    user: claims.sub,
    expiresAt: { $gt: new Date() },
  });
  requireThat(session, 401, "Session expired");
  req.user = await active(await User.findById(claims.sub));
  next();
}
function cookieFilter(req) {
  const parts = /^([\da-f]{24})\.([\da-f]{64})$/.exec(
    req.cookies.hub_refresh || "",
  );
  return (
    parts && {
      _id: parts[1],
      digest: digest(parts[2]),
      expiresAt: { $gt: new Date() },
    }
  );
}
export const auth = Router();
auth.post("/login", authLimit, async (req, res) => {
  const input = z
    .object({ email, password: z.string().min(1).max(128) })
    .strict()
    .parse(req.body);
  const user = await User.findOne({
    workspace: "live",
    email: input.email,
  }).select("+password");
  const matched = await bcrypt.compare(
    input.password,
    user?.password ||
      "$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW",
  );
  requireThat(user && matched, 401, "Invalid credentials");
  await startSession(res, await active(user));
});
auth.post("/refresh", async (req, res) => {
  const filter = cookieFilter(req);
  requireThat(filter, 401, "Sign in to continue");
  const raw = randomBytes(32).toString("hex");
  const session = await RefreshSession.findOneAndUpdate(
    filter,
    { $set: { digest: digest(raw) } },
    { returnDocument: "after" },
  );
  requireThat(session, 401, "Session expired");
  respond(res, await active(await User.findById(session.user)), session, raw);
});
auth.post("/logout", async (req, res) => {
  const filter = cookieFilter(req);
  if (filter) await RefreshSession.deleteOne(filter);
  res.clearCookie("hub_refresh", cookie()).sendStatus(204);
});
auth.get("/profile", protect, (req, res) => result(res, dto(req.user)));
auth.post("/accounts", protect, admin, async (req, res) => {
  requireThat(
    req.user.workspace === "live",
    403,
    "Use the demo role selector for demo accounts",
  );
  const data = z
    .object({
      employee: objectId,
      password: secret,
      role: z.enum(["employee", "hr"]),
    })
    .strict()
    .parse(req.body);
  const password = await bcrypt.hash(data.password, 12);
  const account = await tx(async (session) => {
    const employee = await lockEmployee(req, data.employee, session);
    const [user] = await User.create(
      [
        {
          ...stamp(req),
          employee: employee.id,
          email: employee.email,
          fullName: employee.fullName,
          role: data.role,
          password,
        },
      ],
      { session },
    );
    await audit(
      req,
      session,
      "Account provisioned",
      user.id,
      employee.id,
      data.role,
    );
    return dto(user);
  });
  result(res, account, 201);
});
auth.patch("/accounts/:id", protect, admin, async (req, res) => {
  const id = objectId.parse(req.params.id);
  const { isActive } = z
    .object({ isActive: z.boolean() })
    .strict()
    .parse(req.body);
  requireThat(id !== req.user.id, 409, "Cannot disable your own account");
  await tx(async (session) => {
    const user = await User.findOneAndUpdate(
      { ...scope(req), _id: id },
      { isActive },
      { session, returnDocument: "after" },
    );
    requireThat(user, 404, "Account missing");
    await RefreshSession.deleteMany({ ...scope(req), user: id }, { session });
    await audit(
      req,
      session,
      isActive ? "Account enabled" : "Account disabled",
      id,
      user.employee,
    );
  });
  res.sendStatus(204);
});
