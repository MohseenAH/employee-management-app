import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { cache, refresh, unauthorized } from "./lib/api";
import type { Account } from "./lib/types";
import { SessionContext } from "./lib/session";
import { Public } from "./features/Public";
import { Shell } from "./features/Shell";
const Dashboard = lazy(() =>
  import("./features/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Employees = lazy(() =>
  import("./features/Employees").then((module) => ({
    default: module.Employees,
  })),
);
const Profile = lazy(() =>
  import("./features/Employees").then((module) => ({
    default: module.Profile,
  })),
);
const Attendance = lazy(() =>
  import("./features/Operations").then((module) => ({
    default: module.Attendance,
  })),
);
const Leaves = lazy(() =>
  import("./features/Operations").then((module) => ({
    default: module.Leaves,
  })),
);
const Departments = lazy(() =>
  import("./features/Operations").then((module) => ({
    default: module.Departments,
  })),
);
const Activity = lazy(() =>
  import("./features/Operations").then((module) => ({
    default: module.Activity,
  })),
);
import { Button, ErrorBox } from "./ui";
import "./index.css";
document.documentElement.dataset.theme =
  localStorage.getItem("hub-theme") === "dark" ? "dark" : "light";
function App() {
  const [user, setUser] = useState<Account | null>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState<unknown>(null),
    [toast, setToast] = useState("");
  async function restore() {
    setError(null);
    try {
      setUser(await refresh());
    } catch (e) {
      if (!unauthorized(e)) setError(e);
    } finally {
      setReady(true);
    }
  }
  useEffect(() => {
    void restore();
    const expire = () => setUser(null);
    let timer: ReturnType<typeof setTimeout>;
    const notify = (e: Event) => {
      setToast((e as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(""), 3000);
    };
    window.addEventListener("hub-expired", expire);
    window.addEventListener("hub-toast", notify);
    return () => {
      window.removeEventListener("hub-expired", expire);
      window.removeEventListener("hub-toast", notify);
      clearTimeout(timer);
    };
  }, []);
  const manager = user && user.role !== "employee";
  return (
    <SessionContext.Provider value={{ user, setUser }}>
      <Routes>
        <Route path="/" element={<Public />} />
        <Route path="/login" element={<Public login />} />
        <Route
          path="/app"
          element={
            !ready ? (
              <p className="state">Restoring session…</p>
            ) : user ? (
              <Shell />
            ) : error ? (
              <div className="state">
                <ErrorBox error={error} />
                <Button onClick={restore}>Retry session</Button>
                <Link to="/login">Sign in</Link>
              </div>
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route index element={<Dashboard />} />
          <Route
            path="employees"
            element={manager ? <Employees /> : <Navigate to="/app" replace />}
          />
          <Route path="employees/:id" element={<Profile />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="leaves" element={<Leaves />} />
          <Route
            path="departments"
            element={manager ? <Departments /> : <Navigate to="/app" replace />}
          />
          <Route
            path="reports"
            element={
              manager ? <Dashboard reports /> : <Navigate to="/app" replace />
            }
          />
          <Route
            path="activity"
            element={manager ? <Activity /> : <Navigate to="/app" replace />}
          />
        </Route>
        <Route
          path="*"
          element={
            <div className="state">
              <h1>Page unavailable</h1>
              <Link to="/">Return home</Link>
            </div>
          }
        />
      </Routes>
      <div role="status" className={toast ? "toast" : ""}>
        {toast}
      </div>
    </SessionContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}>
    <BrowserRouter>
      <Suspense fallback={<div className="state">Loading workspace…</div>}>
        <App />
      </Suspense>
    </BrowserRouter>
  </QueryClientProvider>,
);
