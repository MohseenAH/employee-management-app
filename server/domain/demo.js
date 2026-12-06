import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  Employee,
  Department,
  Attendance,
  Leave,
  User,
  AuditLog,
} from "./models.js";
import { shiftDay, today } from "./policy.js";
import { tx } from "./context.js";
import { startSession } from "./session.js";

const teams = ["Engineering", "Operations", "People", "Design"];
const names = [
  "Maya Rao",
  "Theo Brooks",
  "Asha Patel",
  "Alex Morgan",
  "Nora Chen",
  "Eli Santos",
  "Ines Silva",
  "Kai Reed",
  "Sam Ellis",
  "Mila Park",
  "Ravi Shah",
  "Zoe Bell",
];
const titles = [
  "Software Engineer",
  "Operations Analyst",
  "People Partner",
  "Product Designer",
];
function sampleStart(date, start, end) {
  const first = shiftDay(date, start);
  const yearStart = shiftDay(date, end).slice(0, 4) + "-01-01";
  return first < yearStart ? yearStart : first;
}
export async function seedDemo(role, date = today()) {
  const workspace = "demo-" + randomUUID();
  const base = { workspace, expiresAt: new Date(Date.now() + 60 * 60000) };
  return tx(async (session) => {
    const departments = await Department.insertMany(
      teams.map((name) => ({ ...base, name })),
      { session },
    );
    const staff = await Employee.insertMany(
      names.map((fullName, i) => ({
        ...base,
        fullName,
        employeeCode: "EH-" + (1001 + i),
        email: "person" + (i + 1) + "@example.test",
        designation: titles[i % 4],
        salary: 60000 + i * 2000,
        department: departments[i % 4]._id,
        joiningDate: shiftDay(date, -240 + i * 13),
        phone: "",
      })),
      { session },
    );
    const records = [];
    for (let offset = -27; offset <= 0; offset++) {
      const d = shiftDay(date, offset);
      for (let i = 0; i < staff.length; i++) {
        if (
          (offset === 0 && i >= 9) ||
          (i === 10 && offset >= -2) ||
          (i === 6 && offset === -10)
        )
          continue;
        const absent = (i - offset) % 11 === 0;
        records.push({
          ...base,
          employee: staff[i]._id,
          date: d,
          status: absent ? "Absent" : "Present",
          ...(!absent && {
            checkIn: "09:00",
            checkOut: offset < 0 ? "17:30" : undefined,
          }),
        });
      }
    }
    await Attendance.insertMany(records, { session });
    await Leave.insertMany(
      [
        [10, "Annual", -2, 0, "Approved"],
        [6, "Sick", -10, -10, "Approved"],
        [4, "Casual", 2, 3, "Pending"],
        [8, "Annual", 5, 7, "Pending"],
      ].map(([index, leaveType, start, end, status]) => ({
        ...base,
        employee: staff[index]._id,
        leaveType,
        fromDate: sampleStart(date, start, end),
        toDate: shiftDay(date, end),
        status,
        reason:
          leaveType === "Sick" ? "Medical appointment" : "Personal time away",
      })),
      { session },
    );
    const person = staff[{ admin: 0, hr: 2, employee: 4 }[role]];
    const [user] = await User.create(
      [
        {
          ...base,
          role,
          employee: person._id,
          email: person.email,
          fullName: person.fullName,
        },
      ],
      { session },
    );
    await AuditLog.insertMany(
      staff.slice(-4).map((p) => ({
        ...base,
        actor: "People team",
        action: "Employee created",
        target: p.id,
        employee: p._id,
      })),
      { session },
    );
    return user;
  });
}
export async function demoLogin(req, res) {
  const { role } = z
    .object({ role: z.enum(["admin", "hr", "employee"]) })
    .strict()
    .parse(req.body);
  await startSession(res, await seedDemo(role));
}
