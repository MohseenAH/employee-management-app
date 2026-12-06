import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import connectDB from "./config/db.js";
await connectDB();
const port = Number(process.env.PORT || 5000);
const listener = createApp().listen(port, () =>
  console.log("EmployeeHub listening on " + listener.address().port),
);
function stop() {
  listener.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

