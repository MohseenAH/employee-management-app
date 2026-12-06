import { request, useResource } from "./api";
import type { DashboardData, Dept, Directory, Params } from "./types";
export const useDepartments = (enabled = true) =>
  useResource<Dept[]>("/departments", undefined, enabled);
export const useDashboard = (filters?: Params) =>
  useResource<DashboardData>("/dashboard", filters);
export const useDirectory = (filters: Params, enabled = true) =>
  useResource<Directory>("/employees", filters, enabled);
export const fetchDirectory = (filters: Params) =>
  request<Directory>("/employees", "get", undefined, filters);
