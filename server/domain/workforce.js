import { Router } from "express";
import { z } from "zod";
import { Employee, Leave, Attendance, Department, AuditLog } from "./models.js";
import {
  allowance,
  batchFields,
  calendarDays,
  day,
  daysBetween,
  leaveFields,
  metrics,
  objectId,
  requireThat,
  shiftDay,
  today,
  transition,
} from "./policy.js";
import {
  audit,
  employeeScope,
  isManager,
  lockEmployee,
  management,
  result,
  scope,
  stamp,
  tx,
} from "./context.js";
export const workforce = Router();
const year = (date) => date.slice(0, 4);
export async function balances(req, employee, calendarYear, session = null) {
  const leaves = await Leave.find({
    ...scope(req),
    employee,
    status: "Approved",
    fromDate: { $gte: calendarYear + "-01-01", $lte: calendarYear + "-12-31" },
  })
    .session(session)
    .lean();
  const remaining = { ...allowance };
  for (const item of leaves)
    remaining[item.leaveType] -= daysBetween(item.fromDate, item.toDate);
  return remaining;
}
workforce.get("/balances", async (req, res) => {
  const employee = employeeScope(req, req.query.employee) || req.user.employee;
  requireThat(employee, 422, "Select an employee");
  const calendarYear = z
    .string()
    .regex(/^\d{4}$/)
    .parse(req.query.year || year(today()));
  requireThat(
    await Employee.exists({ ...scope(req), _id: employee }),
    404,
    "Employee missing",
  );
  result(res, await balances(req, employee, calendarYear));
});
workforce.get("/leaves", async (req, res) => {
  const employee = employeeScope(req, req.query.employee);
  const filter = { ...scope(req), ...(employee && { employee }) };
  if (req.query.department) {
    const ids = await Employee.distinct("_id", {
      ...scope(req),
      department: objectId.parse(req.query.department),
      ...(employee && { _id: employee }),
    });
    filter.employee = { $in: ids };
  }
  if (req.query.status)
    filter.status = z
      .enum(["Pending", "Approved", "Rejected", "Cancelled"])
      .parse(req.query.status);
  result(
    res,
    await Leave.find(filter)
      .populate("employee", "fullName employeeCode")
      .select("-workspace -expiresAt")
      .sort({ createdAt: -1 })
      .limit(500)
      .lean(),
  );
});
workforce.post("/leaves", async (req, res) => {
  const data = leaveFields.parse(req.body);
  requireThat(req.user.employee, 403, "An employee profile is required");
  const employee = req.user.employee;
  const row = await tx(async (session) => {
    const person = await lockEmployee(req, employee, session);
    requireThat(
      data.fromDate >= person.joiningDate,
      422,
      "Leave predates employment",
    );
    const overlaps = await Leave.exists({
      ...scope(req),
      employee,
      status: { $in: ["Approved", "Pending"] },
      fromDate: { $lte: data.toDate },
      toDate: { $gte: data.fromDate },
    }).session(session);
    requireThat(!overlaps, 409, "This request overlaps existing leave");
    requireThat(
      daysBetween(data.fromDate, data.toDate) <=
        (await balances(req, employee, year(data.fromDate), session))[
          data.leaveType
        ],
      409,
      "Insufficient leave balance",
    );
    const [item] = await Leave.create([{ ...stamp(req), ...data, employee }], {
      session,
    });
    await audit(
      req,
      session,
      "Leave requested",
      item.id,
      employee,
      data.leaveType,
    );
    return item;
  });
  result(res, { _id: row.id, status: row.status }, 201);
});
workforce.patch("/leaves/:id", async (req, res) => {
  const id = objectId.parse(req.params.id);
  const { status, reason } = z
    .object({
      status: z.enum(["Approved", "Rejected", "Cancelled"]),
      reason: z.string().trim().max(250).optional(),
    })
    .strict()
    .parse(req.body);
  const state = await tx(async (session) => {
    const item = await Leave.findOne({ ...scope(req), _id: id }).session(
      session,
    );
    requireThat(item, 404, "Leave request missing");
    transition(
      item.status,
      status,
      String(req.user.employee) === String(item.employee),
      isManager(req),
      reason,
    );
    await lockEmployee(req, item.employee, session, status === "Approved");
    if (status === "Approved") {
      const available = await balances(
        req,
        item.employee,
        year(item.fromDate),
        session,
      );
      requireThat(
        available[item.leaveType] >= daysBetween(item.fromDate, item.toDate),
        409,
        "Insufficient leave balance",
      );
      requireThat(
        !(await Attendance.exists({
          ...scope(req),
          employee: item.employee,
          date: { $gte: item.fromDate, $lte: item.toDate },
        }).session(session)),
        409,
        "Attendance already recorded in this interval",
      );
    }
    item.status = status;
    item.decisionReason = reason;
    await item.save({ session });
    await audit(
      req,
      session,
      "Leave " + status.toLowerCase(),
      id,
      item.employee,
      item.leaveType,
    );
    return { _id: id, status };
  });
  result(res, state);
});
workforce.post("/attendance", management, async (req, res) => {
  const { date, rows } = batchFields.parse(req.body);
  requireThat(date <= today(), 422, "Future attendance cannot be marked");
  await tx(async (session) => {
    for (const row of [...rows].sort((a, b) =>
      a.employee.localeCompare(b.employee),
    )) {
      const person = await lockEmployee(req, row.employee, session);
      requireThat(
        person.joiningDate <= date,
        422,
        "Attendance predates employment",
      );
      requireThat(
        !(await Leave.exists({
          ...scope(req),
          employee: row.employee,
          status: "Approved",
          fromDate: { $lte: date },
          toDate: { $gte: date },
        }).session(session)),
        409,
        "Approved leave covers this day",
      );
      const filter = { ...scope(req), employee: row.employee, date };
      const previous = await Attendance.findOne(filter).session(session);
      requireThat(
        !previous || row.reason,
        409,
        "A correction reason is required",
      );
      if (row.status === "Unmarked") {
        requireThat(previous, 409, "Attendance is already unmarked");
        await previous.deleteOne({ session });
        await audit(
          req,
          session,
          "Attendance cleared",
          previous.id,
          row.employee,
          [date, previous.status, row.reason].join(" · "),
        );
        continue;
      }
      const previousStatus = previous?.status;
      const item = previous || new Attendance({ ...stamp(req), ...filter });
      item.status = row.status;
      item.checkIn = row.checkIn;
      item.checkOut = row.checkOut;
      await item.save({ session });
      await audit(
        req,
        session,
        previous ? "Attendance corrected" : "Attendance marked",
        item.id,
        row.employee,
        [date, previousStatus, row.status, row.reason]
          .filter(Boolean)
          .join(" · "),
      );
    }
  });
  result(res, { count: rows.length });
});
async function people(req, employee, department) {
  return Employee.find({
    ...scope(req),
    ...(employee && { _id: employee }),
    ...(department && { department: objectId.parse(department) }),
  })
    .select("fullName employeeCode department status joiningDate archivedOn")
    .populate("department", "name")
    .sort({ fullName: 1 })
    .lean();
}
export async function register(req, date, employee, department) {
  const roster = (await people(req, employee, department)).filter(
    (p) =>
      p.joiningDate <= date && (p.status === "Active" || p.archivedOn > date),
  );
  const filter = { ...scope(req), employee: { $in: roster.map((p) => p._id) } };
  const [records, leaves] = await Promise.all([
    Attendance.find({ ...filter, date }).lean(),
    Leave.find({
      ...filter,
      status: "Approved",
      fromDate: { $lte: date },
      toDate: { $gte: date },
    }).lean(),
  ]);
  const byId = new Map(records.map((row) => [String(row.employee), row]));
  const away = new Set(leaves.map((l) => String(l.employee)));
  return roster.map((person) => {
    const row = byId.get(String(person._id));
    return {
      employee: person._id,
      fullName: person.fullName,
      employeeCode: person.employeeCode,
      department: person.department?.name,
      status: away.has(String(person._id))
        ? "Leave"
        : row?.status || "Unmarked",
      checkIn: row?.checkIn,
      checkOut: row?.checkOut,
    };
  });
}
workforce.get("/attendance", async (req, res) =>
  result(
    res,
    await register(
      req,
      day.parse(req.query.date || today()),
      employeeScope(req, req.query.employee),
      req.query.department,
    ),
  ),
);
workforce.get("/calendar", async (req, res) => {
  const employee = employeeScope(req, req.query.employee) || req.user.employee;
  requireThat(employee, 422, "Select an employee");
  const month = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .parse(req.query.month || today().slice(0, 7));
  const filter = { ...scope(req), employee };
  const start = month + "-01",
    end = month + "-31";
  const person = await Employee.findOne({
    ...scope(req),
    _id: employee,
  }).lean();
  requireThat(person, 404, "Employee missing");
  const [rows, leaves] = await Promise.all([
    Attendance.find({ ...filter, date: { $gte: start, $lte: end } }).lean(),
    Leave.find({
      ...filter,
      status: "Approved",
      fromDate: { $lte: end },
      toDate: { $gte: start },
    }).lean(),
  ]);
  const dates = [];
  for (let date = start; date.startsWith(month); date = shiftDay(date, 1)) {
    const row = rows.find((a) => a.date === date);
    dates.push({
      date,
      status: row
        ? row.status
        : date < person.joiningDate || person.archivedOn <= date
          ? "Outside employment"
          : leaves.some((l) => l.fromDate <= date && l.toDate >= date)
            ? "Leave"
            : "Unmarked",
      checkIn: row?.checkIn,
      checkOut: row?.checkOut,
    });
  }
  result(res, dates);
});
workforce.get("/dashboard", async (req, res) => {
  const date = today(),
    from = day.parse(req.query.from || shiftDay(date, -13)),
    to = day.parse(req.query.to || date);
  requireThat(
    from <= to && daysBetween(from, to) <= 366,
    422,
    "Select up to 366 days",
  );
  const employee = employeeScope(req);
  const dep = objectId.optional().parse(req.query.department);
  const all = await people(req, employee, dep);
  const ids = all.map((p) => p._id);
  const filter = { ...scope(req), employee: { $in: ids } };
  const [daily, groups, leaves, pending, activity, depts] = await Promise.all([
    register(req, date, employee, dep),
    Attendance.aggregate([
      { $match: { ...filter, date: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: { date: "$date", status: "$status" },
          count: { $sum: 1 },
        },
      },
    ]),
    Leave.find({
      ...filter,
      status: "Approved",
      fromDate: { $lte: to },
      toDate: { $gte: from },
    }).lean(),
    Leave.countDocuments({ ...filter, status: "Pending" }),
    AuditLog.find({
      ...scope(req),
      ...(employee || dep ? { employee: { $in: ids } } : {}),
    })
      .select("actor action createdAt")
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
    isManager(req)
      ? Department.find(scope(req)).select("name").sort({ name: 1 }).lean()
      : [],
  ]);
  const byDay = new Map();
  for (const d of calendarDays(from, to))
    byDay.set(d, { date: d, Present: 0, Absent: 0, Leave: 0 });
  for (const row of groups) byDay.get(row._id.date)[row._id.status] = row.count;
  const utilization = { Annual: 0, Sick: 0, Casual: 0 };
  const archived = new Map(
    all.map((person) => [String(person._id), person.archivedOn]),
  );
  for (const leave of leaves) {
    const first = leave.fromDate < from ? from : leave.fromDate;
    const last = leave.toDate > to ? to : leave.toDate;
    for (const d of calendarDays(first, last)) {
      const archivedOn = archived.get(String(leave.employee));
      if (archivedOn && d >= archivedOn) break;
      byDay.get(d).Leave++;
      utilization[leave.leaveType]++;
    }
  }
  const departments = depts
    .filter((d) => !dep || String(d._id) === dep)
    .map((d) => ({
      name: d.name,
      ...metrics(daily.filter((r) => r.department === d.name)),
    }));
  result(res, {
    date,
    from,
    to,
    metrics: metrics(daily),
    pending,
    departments,
    trend: [...byDay.values()],
    utilization,
    recent: all
      .filter((p) => p.status === "Active")
      .sort((a, b) => b.joiningDate.localeCompare(a.joiningDate))
      .slice(0, 5),
    activity,
  });
});
