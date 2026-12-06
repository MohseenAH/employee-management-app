import type { Role } from "./types";
export type LoginRequest = { email: string; password: string };
export type DemoRequest = { role: Role };
export type EmployeeInput = {
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  joiningDate: string;
  department: string;
  manager: string | null;
  salary?: number;
};
export type AttendanceMark = {
  employee: string;
  status: string;
  checkIn?: string;
  checkOut?: string;
  reason?: string;
};
export type AttendanceBatch = { date: string; rows: AttendanceMark[] };
