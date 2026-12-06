import { z } from "zod";

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireThat(condition, status, message) {
  if (!condition) throw new Problem(status, message);
}
export const objectId = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid record identifier")
  .toLowerCase();
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(value + "T00:00:00Z");
    return (
      Number.isFinite(date.valueOf()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Enter a valid calendar date");
export const today = (
  zone = process.env.ORG_TIMEZONE || "Asia/Kolkata",
  instant = new Date(),
) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
export const shiftDay = (date, offset) =>
  new Date(Date.parse(date + "T00:00:00Z") + offset * 86400000)
    .toISOString()
    .slice(0, 10);
export function* calendarDays(from, to) {
  const end = Date.parse(to);
  for (let time = Date.parse(from); time <= end; time += 86400000) {
    yield new Date(time).toISOString().slice(0, 10);
  }
}
export const daysBetween = (from, to) =>
  1 + (Date.parse(to) - Date.parse(from)) / 86400000;
export const allowance = { Annual: 20, Casual: 8, Sick: 10 };
export const name = z.string().trim().min(1).max(100);
export const email = z.string().trim().email().max(254).toLowerCase();
export const secret = z
  .string()
  .min(12)
  .refine(
    (s) => Buffer.byteLength(s) <= 72,
    "Maximum password length is 72 bytes",
  );
export const employeeFields = z
  .object({
    fullName: name,
    employeeCode: z
      .string()
      .trim()
      .regex(/^[A-Z0-9-]{2,24}$/),
    email,
    phone: z.string().trim().max(40).default(""),
    designation: name,
    department: objectId,
    manager: objectId.nullable().optional(),
    salary: z.number().finite().min(0).max(1e10).optional(),
    joiningDate: day,
  })
  .strict();
export const leaveFields = z
  .object({
    leaveType: z.enum(["Sick", "Casual", "Annual"]),
    fromDate: day,
    toDate: day,
    reason: z.string().trim().min(3).max(500),
  })
  .strict()
  .refine(
    (v) =>
      v.fromDate <= v.toDate && v.fromDate.slice(0, 4) === v.toDate.slice(0, 4),
    "Select an ordered date range within one calendar year",
  );
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const attendanceFields = z
  .object({
    employee: objectId,
    status: z.enum(["Present", "Absent", "Unmarked"]),
    checkIn: clock.optional(),
    checkOut: clock.optional(),
    reason: z.string().trim().min(3).max(250).optional(),
  })
  .strict()
  .refine(
    (v) =>
      (!v.checkOut || (v.checkIn && v.checkOut > v.checkIn)) &&
      (v.status === "Present" || (!v.checkIn && !v.checkOut)),
    "Invalid check-in or check-out",
  );
export const batchFields = z
  .object({ date: day, rows: z.array(attendanceFields).min(1).max(200) })
  .strict()
  .refine(
    (v) => new Set(v.rows.map((row) => row.employee)).size === v.rows.length,
    "Duplicate employee in register",
  );
export function transition(current, next, owner, manager, reason) {
  if (next === "Cancelled") {
    requireThat(owner, 403, "Only the applicant may cancel");
    requireThat(
      ["Pending", "Approved"].includes(current),
      409,
      "This request is already closed",
    );
  } else {
    requireThat(
      manager && !owner,
      403,
      "Independent management approval required",
    );
    requireThat(current === "Pending", 409, "This decision is final");
    requireThat(
      next === "Approved" ||
        (next === "Rejected" && reason?.trim().length >= 3),
      422,
      "Supply a rejection reason",
    );
  }
}
export function metrics(rows) {
  const counts = {
    Active: rows.length,
    Present: 0,
    Absent: 0,
    Leave: 0,
    Unmarked: 0,
  };
  for (const row of rows) counts[row.status]++;
  return counts;
}
