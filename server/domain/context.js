import mongoose from "mongoose";
import { Employee, AuditLog } from "./models.js";
import { requireThat, objectId } from "./policy.js";
export const scope = (req) => ({ workspace: req.user.workspace });
export const stamp = (req) => ({
  ...scope(req),
  ...(req.user.expiresAt && { expiresAt: req.user.expiresAt }),
});
export const isManager = (req) => ["admin", "hr"].includes(req.user.role);
export function management(req, res, next) {
  requireThat(isManager(req), 403, "Management access required");
  next();
}
export function admin(req, res, next) {
  requireThat(req.user.role === "admin", 403, "Administrator access required");
  next();
}
export function employeeScope(req, requested) {
  const id = requested === undefined ? undefined : objectId.parse(requested);
  if (isManager(req)) return id;
  requireThat(
    req.user.employee &&
      (!id || String(req.user.employee) === id),
    403,
    "Personal records only",
  );
  return String(req.user.employee);
}
export const tx = (callback) => mongoose.connection.transaction(callback);
export async function lockEmployee(req, employee, session, active = true) {
  const record = await Employee.findOneAndUpdate(
    { ...scope(req), _id: employee, ...(active && { status: "Active" }) },
    { $inc: { revision: 1 } },
    { returnDocument: "after", session },
  );
  requireThat(record, 404, "Employee unavailable");
  return record;
}
export async function audit(req, session, action, target, employee, detail) {
  await AuditLog.create(
    [
      {
        ...stamp(req),
        actor: req.user.fullName,
        actorId: req.user._id,
        action,
        target: String(target),
        employee,
        detail,
      },
    ],
    { session },
  );
}
export function publicEmployee(req, record) {
  const {
    workspace: _workspace,
    expiresAt: _expiresAt,
    revision: _revision,
    salary,
    ...fields
  } = record.toObject ? record.toObject() : record;
  if (
    req.user.role === "admin" ||
    String(req.user.employee) === String(fields._id)
  )
    fields.salary = salary;
  return fields;
}
export const result = (res, data, status = 200) =>
  res.status(status).json({ data });
