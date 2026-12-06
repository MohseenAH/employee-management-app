import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { auth, protect } from "./domain/session.js";
import { org } from "./domain/organization.js";
import { workforce } from "./domain/workforce.js";
import { demoLogin } from "./domain/demo.js";
import { Problem } from "./domain/policy.js";
import { spec } from "./openapi.js";

export function createApp({ staticRoot } = {}) {
  const app = express();
  const allowed = (process.env.CLIENT_ORIGINS || "http://localhost:5173")
    .split(",")
    .map((s) => s.trim());
  if (process.env.TRUST_PROXY_HOPS)
    app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, done) => done(null, !origin || allowed.includes(origin)),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "64kb" }), cookieParser());
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/ready", async (_req, res) => {
    try {
      await mongoose.connection.db.admin().ping();
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.get("/api/openapi.json", (_req, res) => res.json(spec));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (req.get("X-EmployeeHub") !== "1" ||
        (req.get("origin") && !allowed.includes(req.get("origin"))))
    )
      throw new Problem(403, "Untrusted request origin");
    next();
  });
  if (process.env.DEMO_ENABLED === "true")
    app.post(
      "/api/auth/demo",
      rateLimit({
        windowMs: 3600000,
        limit: 18,
        message: { message: "Demo limit reached. Try again later." },
      }),
      demoLogin,
    );
  app.use("/api/auth", auth);
  app.use("/api/auth", (_req, res) =>
    res.status(404).json({ message: "Authentication route unavailable" }),
  );
  app.use("/api", protect, org, workforce);
  if (staticRoot) {
    app.use("/api", (_req, res) =>
      res.status(404).json({ message: "Route unavailable" }),
    );
    app.use(express.static(staticRoot));
    app.get(["/", "/login", "/app", "/app/{*route}"], (_req, res) =>
      res.sendFile("index.html", { root: staticRoot }),
    );
  }
  app.use((_req, res) =>
    res.status(404).json({ message: "Route unavailable" }),
  );
  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError)
      return res.status(422).json({
        message: err.issues
          .map((i) => [i.path.join("."), i.message].filter(Boolean).join(" — "))
          .join(". "),
      });
    if (err.code === 11000)
      return res
        .status(409)
        .json({ message: "A record with this identifier already exists" });
    if (err instanceof Problem)
      return res.status(err.status).json({ message: err.message });
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ message: "Malformed JSON" });
    if (err.type === "entity.too.large")
      return res.status(413).json({ message: "Request too large" });
    console.error("Request failed", err.name, err.code ?? "");
    res.status(500).json({ message: "Unable to complete this request" });
  });
  return app;
}
