import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { seedDemo } from "../domain/demo.js";
import { day, today } from "../domain/policy.js";
import { z } from "zod";
const role = z
  .enum(["admin", "hr", "employee"])
  .parse(process.argv[2] || "admin");
const date = day.parse(process.argv[3] || today());
await connectDB();
try {
  const user = await seedDemo(role, date);
  console.log(
    "Seeded synthetic workspace",
    user.workspace,
    "for",
    date,
    "expires",
    user.expiresAt.toISOString(),
  );
} finally {
  await mongoose.disconnect();
}
