import express from "express";

import {
  createEmployee,
  getEmployees,
  getEmployee,
  updateEmployee,
  deleteEmployee,
} from "../controllers/employeeController.js";

import protect from "../middleware/authMiddleware.js";
import admin from "../middleware/adminMiddleware.js";

const router = express.Router();

// Get All Employees (Any Logged-in User)
// Create Employee (Admin Only)
router
  .route("/")
  .get(protect, getEmployees)
  .post(protect, admin, createEmployee);

// Get Single Employee (Any Logged-in User)
// Update Employee (Admin Only)
// Delete Employee (Admin Only)
router
  .route("/:id")
  .get(protect, getEmployee)
  .put(protect, admin, updateEmployee)
  .delete(protect, admin, deleteEmployee);

export default router;