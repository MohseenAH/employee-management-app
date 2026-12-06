import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User } from "../domain/models.js";
import { email, secret } from "../domain/policy.js";
import connectDB from "../config/db.js";
const address = email.parse(process.env.BOOTSTRAP_EMAIL);
const password = secret.parse(process.env.BOOTSTRAP_PASSWORD);
await connectDB();
try {
  await User.create({
    workspace: "live",
    fullName: "Workspace administrator",
    email: address,
    role: "admin",
    password: await bcrypt.hash(password, 12),
  });
  console.log("Administrator provisioned");
} finally {
  await mongoose.disconnect();
}
