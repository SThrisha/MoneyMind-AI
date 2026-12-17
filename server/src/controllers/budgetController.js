const {
  createBudget,
  getWorkspaceBudgets,
  updateBudget,
  deleteBudget,
} = require("../services/budgetService");

const ALLOWED_PERIODS = ["WEEKLY", "MONTHLY", "YEARLY"];

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePositiveAmount(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
}

async function createBudgetController(req, res, next) {
  try {
    const {
      workspaceId,
      categoryId,
      name,
      amount,
      period = "MONTHLY",
      startDate,
      endDate,
    } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
      return res.status(400).json({ success: false, message: "Budget name must be between 1 and 100 characters" });
    }

    const parsedAmount = parsePositiveAmount(amount);
    if (!parsedAmount) {
      return res.status(400).json({ success: false, message: "Budget amount must be a positive number" });
    }

    if (!ALLOWED_PERIODS.includes(period)) {
      return res.status(400).json({ success: false, message: "Invalid budget period" });
    }

    let parsedCategoryId = null;
    if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
      parsedCategoryId = parsePositiveInt(categoryId);
      if (!parsedCategoryId) {
        return res.status(400).json({ success: false, message: "Invalid category ID" });
      }
    }

    const parsedStartDate = startDate ? new Date(startDate) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    if (Number.isNaN(parsedStartDate.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid startDate" });
    }

    let parsedEndDate = null;
    if (endDate !== undefined && endDate !== null && endDate !== "") {
      parsedEndDate = new Date(endDate);
      if (Number.isNaN(parsedEndDate.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid endDate" });
      }
    }

    const result = await createBudget(req.user.id, {
      workspaceId: parsedWorkspaceId,
      categoryId: parsedCategoryId,
      name: name.trim(),
      amount: parsedAmount,
      period,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }
    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({ success: false, message: result.message });
    }

    return res.status(201).json({ success: true, budget: result.budget });
  } catch (error) {
    next(error);
  }
}

async function getBudgetsController(req, res, next) {
  try {
    const parsedWorkspaceId = parsePositiveInt(req.query.workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    const result = await getWorkspaceBudgets(req.user.id, parsedWorkspaceId);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, budgets: result.budgets });
  } catch (error) {
    next(error);
  }
}

async function updateBudgetController(req, res, next) {
  try {
    const budgetId = parsePositiveInt(req.params.id);
    if (!budgetId) {
      return res.status(400).json({ success: false, message: "Invalid budget ID" });
    }

    const { categoryId, name, amount, period, startDate, endDate } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({ success: false, message: "Budget name must be between 1 and 100 characters" });
      }
      updates.name = name.trim();
    }

    if (amount !== undefined) {
      const parsedAmount = parsePositiveAmount(amount);
      if (!parsedAmount) {
        return res.status(400).json({ success: false, message: "Budget amount must be a positive number" });
      }
      updates.amount = parsedAmount;
    }

    if (period !== undefined) {
      if (!ALLOWED_PERIODS.includes(period)) {
        return res.status(400).json({ success: false, message: "Invalid budget period" });
      }
      updates.period = period;
    }

    if (categoryId !== undefined) {
      if (categoryId === null || categoryId === "") {
        updates.categoryId = null;
      } else {
        const parsedCategoryId = parsePositiveInt(categoryId);
        if (!parsedCategoryId) {
          return res.status(400).json({ success: false, message: "Invalid category ID" });
        }
        updates.categoryId = parsedCategoryId;
      }
    }

    if (startDate !== undefined) {
      const parsed = new Date(startDate);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid startDate" });
      }
      updates.startDate = parsed;
    }

    if (endDate !== undefined) {
      if (endDate === null || endDate === "") {
        updates.endDate = null;
      } else {
        const parsed = new Date(endDate);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ success: false, message: "Invalid endDate" });
        }
        updates.endDate = parsed;
      }
    }

    const result = await updateBudget(req.user.id, budgetId, updates);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }
    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, budget: result.budget });
  } catch (error) {
    next(error);
  }
}

async function deleteBudgetController(req, res, next) {
  try {
    const budgetId = parsePositiveInt(req.params.id);
    if (!budgetId) {
      return res.status(400).json({ success: false, message: "Invalid budget ID" });
    }

    const result = await deleteBudget(req.user.id, budgetId);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createBudgetController,
  getBudgetsController,
  updateBudgetController,
  deleteBudgetController,
};
