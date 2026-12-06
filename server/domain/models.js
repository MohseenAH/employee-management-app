import mongoose from "mongoose";

const { Schema } = mongoose;
const id = Schema.Types.ObjectId;
const reference = (name) => ({ type: id, ref: name });
function entity(name, fields, indexes = []) {
  const schema = new Schema(
    {
      workspace: { type: String, required: true },
      expiresAt: Date,
      ...fields,
    },
    {
      timestamps: true,
      versionKey: false,
      collection: "hub_" + name.toLowerCase(),
    },
  );
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  indexes.forEach(([keys, options]) =>
    schema.index({ workspace: 1, ...keys }, options),
  );
  return mongoose.model(name, schema);
}

export const Employee = entity(
  "Employee",
  {
    employeeCode: { type: String, required: true },
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    phone: String,
    designation: String,
    department: reference("Department"),
    manager: reference("Employee"),
    joiningDate: String,
    archivedOn: String,
    salary: Number,
    status: { type: String, enum: ["Active", "Archived"], default: "Active" },
    revision: { type: Number, default: 0 },
  },
  [
    [{ employeeCode: 1 }, { unique: true }],
    [{ email: 1 }, { unique: true }],
    [{ status: 1, department: 1, fullName: 1 }],
  ],
);
export const Department = entity(
  "Department",
  {
    name: { type: String, required: true },
    manager: reference("Employee"),
    revision: { type: Number, default: 0 },
  },
  [[{ name: 1 }, { unique: true }]],
);
export const User = entity(
  "User",
  {
    fullName: String,
    email: String,
    password: { type: String, select: false },
    employee: reference("Employee"),
    role: { type: String, enum: ["admin", "hr", "employee"], required: true },
    isActive: { type: Boolean, default: true },
  },
  [
    [{ email: 1 }, { unique: true }],
    [
      { employee: 1 },
      {
        unique: true,
        partialFilterExpression: { employee: { $type: "objectId" } },
      },
    ],
  ],
);
export const Attendance = entity(
  "Attendance",
  {
    employee: { ...reference("Employee"), required: true },
    date: { type: String, required: true },
    status: { type: String, enum: ["Present", "Absent"], required: true },
    checkIn: String,
    checkOut: String,
  },
  [[{ employee: 1, date: 1 }, { unique: true }], [{ date: 1 }]],
);
export const Leave = entity(
  "Leave",
  {
    employee: reference("Employee"),
    leaveType: { type: String, enum: ["Annual", "Casual", "Sick"] },
    fromDate: String,
    toDate: String,
    reason: String,
    decisionReason: String,
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected", "Cancelled"],
      default: "Pending",
    },
  },
  [[{ employee: 1, status: 1, fromDate: 1 }], [{ status: 1, toDate: 1 }]],
);
export const AuditLog = entity(
  "AuditLog",
  {
    actor: String,
    actorId: reference("User"),
    action: String,
    target: String,
    employee: reference("Employee"),
    detail: String,
  },
  [[{ createdAt: -1 }], [{ employee: 1, createdAt: -1 }]],
);
export const RefreshSession = entity(
  "RefreshSession",
  {
    user: reference("User"),
    digest: { type: String, select: false },
  },
  [[{ user: 1 }]],
);
export const initializeModels = () =>
  Promise.all(Object.values(mongoose.models).map((model) => model.init()));
