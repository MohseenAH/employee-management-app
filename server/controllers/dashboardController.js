import Employee from "../models/Employee.js";
import Attendance from "../models/Attendance.js";
import Leave from "../models/Leave.js";

export const getDashboardStats = async (req, res) => {
  try {
    const totalEmployees = await Employee.countDocuments();

    const activeEmployees = await Employee.countDocuments({
      status: "Active",
    });

    const inactiveEmployees = await Employee.countDocuments({
      status: "Inactive",
    });

    const pendingLeaves = await Leave.countDocuments({
      status: "Pending",
    });

    const approvedLeaves = await Leave.countDocuments({
      status: "Approved",
    });

    const today = new Date();

    today.setHours(0, 0, 0, 0);

    const presentToday = await Attendance.countDocuments({
      date: {
        $gte: today,
      },
      status: "Present",
    });

    const absentToday = await Attendance.countDocuments({
      date: {
        $gte: today,
      },
      status: "Absent",
    });

    res.status(200).json({
      success: true,

      stats: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees,
        presentToday,
        absentToday,
        pendingLeaves,
        approvedLeaves,
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};