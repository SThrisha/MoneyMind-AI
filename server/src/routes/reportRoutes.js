const express = require("express");
const {
  getDashboardController,
  getReportSummaryController,
  exportReportCsvController,
} = require("../controllers/reportController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

router.get("/dashboard", getDashboardController);
router.get("/summary", getReportSummaryController);
router.get("/export", exportReportCsvController);

module.exports = router;
