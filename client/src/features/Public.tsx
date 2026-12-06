import type { LoginRequest, DemoRequest } from "../lib/mutation-types";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  UsersRound,
  CalendarDays,
  ShieldCheck,
  Code2,
  Layers3,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Brand, Button, ErrorBox, Modal } from "../ui";
import { signIn } from "../lib/api";
import { useSession } from "../lib/session";
import { roleNames, type Role } from "../lib/types";
const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
});
export function Public({ login = false }: { login?: boolean }) {
  const { user, setUser } = useSession(),
    navigate = useNavigate();
  const [demo, setDemo] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<unknown>(null);
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  async function enter(
    path: "demo" | "login",
    data: LoginRequest | DemoRequest,
  ) {
    setBusy(true);
    setError(null);
    try {
      setUser(await signIn("/auth/" + path, data));
      navigate("/app");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  const enabled = import.meta.env.VITE_DEMO_ENABLED !== "false";
  const demoButton = (
    <Button
      className="primary"
      onClick={() => {
        setDemo(true);
        setError(null);
      }}
    >
      Try demo <ArrowRight size={17} />
    </Button>
  );
  return (
    <div className="public">
      <header className="publicNav">
        <Link to="/">
          <Brand />
        </Link>
        <div className="row">
          {import.meta.env.VITE_GITHUB_URL && (
            <a href={import.meta.env.VITE_GITHUB_URL}>
              <Code2 size={17} /> GitHub
            </a>
          )}
          <Link className="button" to={user ? "/app" : "/login"}>
            {user ? "Open workspace" : "Log in"} <ArrowRight size={15} />
          </Link>
        </div>
      </header>
      {login ? (
        <main className="authCard card">
          <Layers3 className="accent" />
          <h1>Welcome back</h1>
          <p>Sign in with your EmployeeHub work account.</p>
          <form onSubmit={form.handleSubmit((data) => enter("login", data))}>
            <label>
              Work email
              <input
                type="email"
                autoComplete="username"
                {...form.register("email")}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                {...form.register("password")}
              />
            </label>
            <p role="alert">
              {Object.values(form.formState.errors)[0]?.message}
            </p>
            <ErrorBox error={error} />
            <Button className="primary" disabled={busy}>
              Sign in <ArrowRight size={16} />
            </Button>
          </form>
          {enabled && (
            <button className="textButton" onClick={() => setDemo(true)}>
              Explore a demo workspace
            </button>
          )}
        </main>
      ) : (
        <main className="landing">
          <div className="hero">
            <section className="heroCopy">
              <div className="eyebrow">
                <span className="rule" /> Workforce management
              </div>
              <h1>
                Your people.
                <br />
                <em>One workspace.</em>
              </h1>
              <p>
                Bring employee records, daily attendance and time away together
                in one place.
              </p>
              <div className="row">
                {enabled && demoButton}
                <Link className="button" to={user ? "/app" : "/login"}>
                  {user ? "Open workspace" : "Log in"}
                </Link>
              </div>
            </section>
            <div className="preview">
              <img
                src="/workspace-preview.png"
                alt="EmployeeHub workforce dashboard with attendance trends, headcount and leave requests"
              />
            </div>
          </div>
          <section className="featureGrid">
            {[
              [
                UsersRound,
                "People directory",
                "Find your team, manage profiles and keep reporting lines current.",
              ],
              [
                CalendarCheck,
                "Attendance",
                "Mark the daily register and review corrections with a full history.",
              ],
              [
                CalendarDays,
                "Leave management",
                "Request time away, review balances and approve team requests.",
              ],
            ].map(([Icon, title, copy]) => {
              const I = Icon as typeof UsersRound;
              return (
                <article key={String(title)}>
                  <I size={23} />
                  <h2>{String(title)}</h2>
                  <p>{String(copy)}</p>
                </article>
              );
            })}
          </section>
          <footer>
            <span>
              <ShieldCheck size={16} /> Role-based access
            </span>
            React · TypeScript · Express · MongoDB
          </footer>
        </main>
      )}
      <Modal
        open={demo}
        close={() => setDemo(false)}
        title="Choose a demo role"
      >
        <p>
          Explore a private workspace with sample employees. Your changes expire
          in one hour.
        </p>
        {(Object.keys(roleNames) as Role[]).map((role) => (
          <button
            className="roleOption"
            key={role}
            disabled={busy}
            onClick={() => enter("demo", { role })}
          >
            <strong>{roleNames[role]}</strong>
            <span>
              {role === "admin"
                ? "Organization, accounts and reports"
                : role === "hr"
                  ? "People operations and approvals"
                  : "Personal profile and time away"}
            </span>
            <ArrowRight size={18} />
          </button>
        ))}
        <ErrorBox error={error} />
        {busy && <p role="status">Opening workspace…</p>}
      </Modal>
    </div>
  );
}

