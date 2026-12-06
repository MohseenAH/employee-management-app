import { Router } from "express";
import { z } from "zod";
import {
  Employee,
  Department,
  User,
  AuditLog,
  Attendance,
  Leave,
} from "./models.js";
import {
  today,
  employeeFields,
  name,
  objectId,
  requireThat,
} from "./policy.js";
import {
  admin,
  management,
  scope,
  stamp,
  tx,
  lockEmployee,
  audit,
  employeeScope,
  publicEmployee,
  result,
} from "./context.js";
export const org = Router();
const listOptions = z
  .object({
    search: z.string().trim().max(100).optional(),
    department: objectId.optional(),
    status: z.enum(["Active", "Archived"]).optional(),
    sort: z
      .enum(["fullName", "employeeCode", "joiningDate", "designation"])
      .default("fullName"),
    order: z.enum(["asc", "desc"]).default("asc"),
    page: z.coerce.number().int().min(1).max(100000).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(20),
  })
  .strict();
org.get("/employees", management, async (req, res) => {
  const q = listOptions.parse(req.query);
  const filter = { ...scope(req) };
  if (q.search) {
    const pattern = new RegExp(
      q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    filter.$or = ["fullName", "email", "employeeCode"].map((field) => ({
      [field]: pattern,
    }));
  }
  if (q.department) filter.department = q.department;
  if (q.status) filter.status = q.status;
  const [rows, total] = await Promise.all([
    Employee.find(filter)
      .populate("department", "name")
      .sort({ [q.sort]: q.order === "desc" ? -1 : 1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
    Employee.countDocuments(filter),
  ]);
  result(res, {
    items: rows.map((row) => publicEmployee(req, row)),
    total,
    page: q.page,
  });
});
org.get("/employees/:id", async (req, res) => {
  const id = employeeScope(req, req.params.id);
  const row = await Employee.findOne({ ...scope(req), _id: id })
    .populate("department", "name")
    .populate("manager", "fullName");
  requireThat(row, 404, "Employee missing");
  result(res, publicEmployee(req, row));
});
async function saveEmployee(req, res) {
  const id = req.params.id && objectId.parse(req.params.id);
  const data = employeeFields.parse(req.body);
  requireThat(
    data.salary === undefined || req.user.role === "admin",
    403,
    "Salary requires administrator access",
  );
  const employee = await tx(async (session) => {
    const dept = await Department.findOneAndUpdate(
      { ...scope(req), _id: data.department },
      { $inc: { revision: 1 } },
      { session },
    );
    requireThat(dept, 422, "Select an existing department");
    if (data.manager) {
      requireThat(data.manager !== id, 422, "Select a different manager");
      await lockEmployee(req, data.manager, session);
      let manager = data.manager;
      const seen = new Set();
      while (manager) {
        requireThat(
          String(manager) !== id && !seen.has(String(manager)),
          409,
          "Reporting lines must be acyclic",
        );
        seen.add(String(manager));
        manager = (
          await Employee.findById(manager).select("manager").session(session)
        )?.manager;
      }
    }
    let row;
    if (id) {
      row = await lockEmployee(req, id, session);
      if (data.joiningDate > row.joiningDate) {
        const foreignKey = { ...scope(req), employee: row._id };
        const earlyMark = await Attendance.exists({
          ...foreignKey,
          date: { $lt: data.joiningDate },
        }).session(session);
        const earlyLeave = await Leave.exists({
          ...foreignKey,
          fromDate: { $lt: data.joiningDate },
        }).session(session);
        requireThat(
          !earlyMark && !earlyLeave,
          409,
          "Joining date conflicts with employee history",
        );
      }
      Object.assign(row, data);
      await row.save({ session });
      await User.updateOne(
        { ...scope(req), employee: id },
        { $set: { email: row.email, fullName: row.fullName } },
        { session },
      );
    } else
      [row] = await Employee.create([{ ...stamp(req), ...data }], { session });
    await audit(
      req,
      session,
      id ? "Employee updated" : "Employee created",
      row.id,
      row.id,
    );
    return publicEmployee(req, row);
  });
  result(res, employee, id ? 200 : 201);
}
org.post("/employees", management, saveEmployee);
org.put("/employees/:id", management, saveEmployee);
org.delete("/employees/:id", management, async (req, res) => {
  const id = objectId.parse(req.params.id);
  requireThat(String(req.user.employee) !== id, 409, "Cannot archive yourself");
  await tx(async (session) => {
    const row = await lockEmployee(req, id, session);
    const account = await User.findOne({ ...scope(req), employee: id }).session(
      session,
    );
    requireThat(
      !account || req.user.role === "admin" || account.role === "employee",
      403,
      "Administrator access required",
    );
    row.status = "Archived";
    row.archivedOn = today();
    await row.save({ session });
    await Employee.updateMany(
      { ...scope(req), manager: id },
      { $unset: { manager: 1 } },
      { session },
    );
    await Department.updateMany(
      { ...scope(req), manager: id },
      { $unset: { manager: 1 } },
      { session },
    );
    if (account) {
      account.isActive = false;
      await account.save({ session });
    }
    await audit(req, session, "Employee archived", id, id);
  });
  res.sendStatus(204);
});
org.get("/departments", management, async (req, res) =>
  result(
    res,
    await Department.find(scope(req))
      .select("name manager")
      .sort({ name: 1 })
      .lean(),
  ),
);
const departmentFields = z
  .object({ name, manager: objectId.nullable().optional() })
  .strict();
async function saveDepartment(req, res) {
  const data = departmentFields.parse(req.body);
  const id = req.params.id && objectId.parse(req.params.id);
  const row = await tx(async (session) => {
    if (data.manager) await lockEmployee(req, data.manager, session);
    const dept = id
      ? await Department.findOneAndUpdate(
          { ...scope(req), _id: id },
          { $set: data },
          { session, returnDocument: "after" },
        )
      : (await Department.create([{ ...stamp(req), ...data }], { session }))[0];
    requireThat(dept, 404, "Department missing");
    await audit(
      req,
      session,
      id ? "Department updated" : "Department created",
      dept.id,
      null,
      dept.name,
    );
    return { _id: dept.id, name: dept.name, manager: dept.manager };
  });
  result(res, row, id ? 200 : 201);
}
org.post("/departments", admin, saveDepartment);
org.put("/departments/:id", admin, saveDepartment);
org.delete("/departments/:id", admin, async (req, res) => {
  const id = objectId.parse(req.params.id);
  await tx(async (session) => {
    requireThat(
      !(await Employee.exists({ ...scope(req), department: id }).session(
        session,
      )),
      409,
      "Department has employee history",
    );
    const dept = await Department.findOneAndDelete(
      { ...scope(req), _id: id },
      { session },
    );
    requireThat(dept, 404, "Department missing");
    await audit(req, session, "Department deleted", id, null, dept.name);
  });
  res.sendStatus(204);
});
org.get("/activity", async (req, res) => {
  const employee = employeeScope(req, req.query.employee);
  result(
    res,
    await AuditLog.find({ ...scope(req), ...(employee && { employee }) })
      .select("actor action target employee detail createdAt")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
  );
});
