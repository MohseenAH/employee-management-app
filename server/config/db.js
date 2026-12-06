import mongoose from "mongoose";
import { initializeModels } from "../domain/models.js";
import { today } from "../domain/policy.js";
export default async function connectDB() {
  if (!process.env.MONGO_URI)
    throw new Error("Set MONGO_URI to a MongoDB replica set");
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32)
    throw new Error("Set JWT_SECRET to at least 32 random bytes");
  if (process.env.NODE_ENV === "production" && !process.env.CLIENT_ORIGINS)
    throw new Error("Set CLIENT_ORIGINS");
  today();
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 8000,
  });
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== "isdbgrid")
    throw new Error("Transactions require a replica set or sharded cluster");
  await initializeModels();
}
