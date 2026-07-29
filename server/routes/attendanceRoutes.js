import express from "express";

import protect from "../middleware/authMiddleware.js";

import {
  markAttendance,
  getAttendance,
  getEmployeeAttendance,
  updateAttendance,
  deleteAttendance,
} from "../controllers/attendanceController.js";

const router = express.Router();

router.route("/")
  .get(protect, getAttendance)
  .post(protect, markAttendance);

router.route("/:id")
  .get(protect, getEmployeeAttendance)
  .put(protect, updateAttendance)
  .delete(protect, deleteAttendance);

export default router;