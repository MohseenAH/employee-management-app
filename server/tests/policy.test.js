import { describe, it, expect } from "vitest";
import {
  attendanceFields,
  batchFields,
  day,
  employeeFields,
  leaveFields,
  metrics,
  today,
  transition,
} from "../domain/policy.js";
const employee = "0123456789abcdef01234567";
describe("calendar and workforce policy", () => {
  it("resolves organization midnight independently of UTC", () =>
    expect(today("Asia/Kolkata", new Date("2025-12-31T19:00:00Z"))).toBe(
      "2026-01-01",
    ));
  it.each(["2025-02-29", "2026-04-31", "07/01/2026"])(
    "rejects impossible or ambiguous date %s",
    (date) => expect(day.safeParse(date).success).toBe(false),
  );
  it.each([
    { checkIn: "24:00" },
    { checkIn: "15:00", checkOut: "14:00" },
    { checkOut: "11:00" },
    { status: "Absent", checkIn: "10:00" },
  ])("rejects invalid attendance %o", (fields) =>
    expect(
      attendanceFields.safeParse({ employee, status: "Present", ...fields })
        .success,
    ).toBe(false),
  );
  it("rejects duplicates within a batch", () => {
    const row = { employee, status: "Present" };
    expect(
      batchFields.safeParse({ date: "2026-01-01", rows: [row, row] }).success,
    ).toBe(false);
  });
  it("rejects inverted leave dates and injected status fields", () => {
    const input = {
      leaveType: "Annual",
      reason: "Vacation",
      fromDate: "2026-03-02",
      toDate: "2026-03-01",
    };
    expect(leaveFields.safeParse(input).success).toBe(false);
    expect(
      leaveFields.safeParse({
        ...input,
        toDate: input.fromDate,
        status: "Approved",
      }).success,
    ).toBe(false);
  });
  it("distinguishes missing marks from an explicit absence", () =>
    expect(
      metrics(
        ["Present", "Absent", "Leave", "Unmarked", "Unmarked"].map(
          (status) => ({ status }),
        ),
      ),
    ).toEqual({ Active: 5, Present: 1, Absent: 1, Leave: 1, Unmarked: 2 }));
  it("restricts leave decisions and cancellation", () => {
    expect(() => transition("Pending", "Approved", true, true)).toThrow();
    expect(() => transition("Pending", "Approved", false, false)).toThrow();
    expect(() => transition("Pending", "Rejected", false, true, "")).toThrow();
    expect(() => transition("Cancelled", "Approved", false, true)).toThrow();
    expect(() =>
      transition("Approved", "Cancelled", true, false),
    ).not.toThrow();
  });
  it("validates salary and email", () =>
    expect(
      employeeFields.safeParse({
        employeeCode: "EH-1",
        fullName: "A",
        department: employee,
        designation: "Design",
        joiningDate: "2025-01-01",
        salary: -5,
        email: "bad",
      }).success,
    ).toBe(false));
});
