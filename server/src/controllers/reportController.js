const {
  getDashboardAnalytics,
  getFinancialReport,
  exportReportCsv,
} = require("../services/reportService");

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function getDashboardController(req, res, next) {
  try {
    const workspaceId = parsePositiveInt(req.query.workspaceId);
    if (!workspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    const result = await getDashboardAnalytics(req.user.id, workspaceId);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, dashboard: result.dashboard });
  } catch (error) {
    next(error);
  }
}

async function getReportSummaryController(req, res, next) {
  try {
    const workspaceId = parsePositiveInt(req.query.workspaceId);
    if (!workspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    const period = req.query.period || "monthly";
    if (!["daily", "weekly", "monthly", "yearly", "custom"].includes(period)) {
      return res.status(400).json({ success: false, message: "Invalid report period" });
    }

    const { startDate, endDate } = req.query;
    if ((startDate && Number.isNaN(new Date(startDate).getTime())) || (endDate && Number.isNaN(new Date(endDate).getTime()))) {
      return res.status(400).json({ success: false, message: "Invalid date range" });
    }

    const result = await getFinancialReport(req.user.id, {
      workspaceId,
      period,
      startDate,
      endDate,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, report: result.report });
  } catch (error) {
    next(error);
  }
}

async function exportReportCsvController(req, res, next) {
  try {
    const workspaceId = parsePositiveInt(req.query.workspaceId);
    if (!workspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    const period = req.query.period || "monthly";
    const { startDate, endDate } = req.query;

    const result = await exportReportCsv(req.user.id, {
      workspaceId,
      period,
      startDate,
      endDate,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="moneymind-report-${workspaceId}.csv"`);
    return res.status(200).send(result.csv);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDashboardController,
  getReportSummaryController,
  exportReportCsvController,
};
