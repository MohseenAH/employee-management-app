export type Role = "admin" | "hr" | "employee";
export type Account = {
  id: string;
  fullName: string;
  role: Role;
  employee: string | null;
  demo: boolean;
  today: string;
};
export type Dept = { _id: string; name: string; manager?: string };
export type Person = {
  _id: string;
  fullName: string;
  employeeCode: string;
  email: string;
  phone: string;
  designation: string;
  department: Dept;
  manager?: { _id: string; fullName: string };
  joiningDate: string;
  salary?: number;
  status: "Active" | "Archived";
};
export type Directory = { items: Person[]; total: number; page: number };
export type RegisterRow = {
  employee: string;
  fullName: string;
  employeeCode: string;
  department: string;
  status: string;
  checkIn?: string;
  checkOut?: string;
};
export type CalendarDay = {
  date: string;
  status: string;
  checkIn?: string;
  checkOut?: string;
};
export type RequestRow = {
  _id: string;
  employee: Pick<Person, "_id" | "fullName" | "employeeCode">;
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
  decisionReason?: string;
  status: string;
};
export type EventRow = {
  _id: string;
  actor: string;
  action: string;
  createdAt: string;
  detail?: string;
};
export type Counts = {
  Active: number;
  Present: number;
  Absent: number;
  Leave: number;
  Unmarked: number;
};
export type DashboardData = {
  date: string;
  from: string;
  to: string;
  metrics: Counts;
  pending: number;
  departments: (Counts & { name: string })[];
  trend: { date: string; Present: number; Absent: number; Leave: number }[];
  recent: Person[];
  utilization: Record<string, number>;
  activity: EventRow[];
};
export const roleNames: Record<Role, string> = {
  admin: "Administrator",
  hr: "HR Manager",
  employee: "Employee",
};
export type Params = Record<string, string | number | undefined>;
