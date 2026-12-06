import axios from "axios";
import { QueryClient, useQuery, useMutation } from "@tanstack/react-query";
import type { Account, Params } from "./types";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15000 } },
});
const transport = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  withCredentials: true,
  timeout: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 20000,
  headers: { "X-EmployeeHub": "1" },
});
transport.interceptors.response.use((response) => {
  if (
    response.status !== 204 &&
    !String(response.headers["content-type"] || "").includes("application/json")
  ) {
    throw new Error(
      "The API returned an unexpected response. Check the configured API address.",
    );
  }
  return response;
});
let token = "";
let subject = "";
type Session = { user: Account; accessToken: string };
let refreshing: Promise<Account> | null = null;
let generation = 0;
function accept(data: Session) {
  token = data.accessToken;
  subject = data.user.id;
  return data.user;
}
export function refresh() {
  const current = generation;
  const rotate = () => transport.post<{ data: Session }>("/auth/refresh");
  refreshing ??= (
    navigator.locks
      ? navigator.locks.request("employeehub-session", rotate)
      : rotate()
  )
    .then((r) => {
      if (current !== generation) throw new Error("Session changed");
      return accept(r.data.data);
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}
export async function signIn(path: string, body: unknown) {
  const response = await transport.post<{ data: Session }>(path, body);
  generation++;
  cache.clear();
  return accept(response.data.data);
}
export async function logout() {
  await transport.post("/auth/logout");
  generation++;
  token = "";
  cache.clear();
}
export const describe = (e: unknown) =>
  axios.isAxiosError(e)
    ? String(e.response?.data?.message || e.message)
    : e instanceof Error
      ? e.message
      : "Request failed";
export const unauthorized = (e: unknown) =>
  axios.isAxiosError(e) && e.response?.status === 401;
export async function request<T>(
  path: string,
  method = "get",
  data?: unknown,
  params?: Params,
): Promise<T> {
  const requestedBy = subject;
  const requestedGeneration = generation;
  const run = () =>
    transport.request<{ data: T }>({
      url: path,
      method,
      data,
      params,
      headers: { Authorization: "Bearer " + token },
    });
  try {
    return (await run()).data.data;
  } catch (e) {
    if (!unauthorized(e)) throw e;
    try {
      if (requestedGeneration !== generation)
        throw new Error("Session changed. Reload the workspace.", { cause: e });
      const renewed = await refresh();
      if (renewed.id !== requestedBy) {
        token = "";
        subject = "";
        generation++;
        cache.clear();
        window.dispatchEvent(new Event("hub-expired"));
        throw new Error("Account changed. Sign in again.", { cause: e });
      }
    } catch (error) {
      if (unauthorized(error)) {
        token = "";
        cache.clear();
        window.dispatchEvent(new Event("hub-expired"));
      }
      throw error;
    }
    return (await run()).data.data;
  }
}
export function useResource<T>(path: string, params?: Params, enabled = true) {
  return useQuery({
    queryKey: [path, params],
    queryFn: () => request<T>(path, "get", undefined, params),
    enabled,
  });
}
export function useWrite<T = unknown>(done?: () => void) {
  return useMutation({
    mutationFn: (input: { path: string; method?: string; body?: unknown }) =>
      request<T>(input.path, input.method || "post", input.body),
    onSuccess: async () => {
      await cache.invalidateQueries();
      done?.();
      window.dispatchEvent(
        new CustomEvent("hub-toast", { detail: "Changes saved" }),
      );
    },
  });
}
export function csv(filename: string, headers: string[], rows: unknown[][]) {
  const cell = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(
    new Blob(
      [
        "\uFEFF" +
          [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

