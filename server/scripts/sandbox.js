import { fileURLToPath } from "node:url";
import { access } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { initializeModels } from "../domain/models.js";
import { createApp } from "../app.js";
const browserTests = process.argv.includes("--api-only");
const staticRoot = browserTests
  ? undefined
  : fileURLToPath(new URL("../../client/dist/", import.meta.url));
if (staticRoot)
  await access(new URL("../../client/dist/index.html", import.meta.url));
const port = browserTests ? 5001 : Number(process.env.DEMO_PORT || 4173);
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
await mongoose.connect(db.getUri());
await initializeModels();
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.DEMO_ENABLED = "true";
process.env.CLIENT_ORIGINS = browserTests
  ? "http://127.0.0.1:5174"
  : "http://127.0.0.1:" + port;
process.env.NODE_ENV = "development";
const listener = createApp({ staticRoot }).listen(port, "127.0.0.1", () =>
  console.log("EmployeeHub sandbox ready at http://127.0.0.1:" + port),
);
async function stop() {
  listener.close();
  await mongoose.disconnect();
  await db.stop();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
