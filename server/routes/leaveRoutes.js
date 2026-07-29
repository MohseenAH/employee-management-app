import express from "express";

import {
  applyLeave,
  getLeaves,
  getLeave,
  updateLeave,
  deleteLeave,
} from "../controllers/leaveController.js";

import protect from "../middleware/authMiddleware.js";
import admin from "../middleware/adminMiddleware.js";

const router = express.Router();

// Apply Leave (Employee)
// View All Leaves (Admin)
router
  .route("/")
  .get(protect, admin, getLeaves)
  .post(protect, applyLeave);

// View Single Leave (Logged-in User)
// Update Leave Status (Admin)
// Delete Leave (Admin)
router
  .route("/:id")
  .get(protect, getLeave)
  .put(protect, admin, updateLeave)
  .delete(protect, admin, deleteLeave);

export default router;