const {
  createSavingsGoal,
  getWorkspaceSavingsGoals,
  contributeToSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} = require("../services/savingsService");

const ALLOWED_STATUSES = ["ACTIVE", "COMPLETED", "PAUSED"];

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePositiveAmount(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
}

async function createSavingsGoalController(req, res, next) {
  try {
    const { workspaceId, name, targetAmount, currentAmount = 0, targetDate } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
      return res.status(400).json({ success: false, message: "Goal name must be between 1 and 100 characters" });
    }

    const parsedTarget = parsePositiveAmount(targetAmount);
    if (!parsedTarget) {
      return res.status(400).json({ success: false, message: "Target amount must be a positive number" });
    }

    const parsedCurrent = Number(currentAmount);
    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      return res.status(400).json({ success: false, message: "Current amount must be zero or positive" });
    }

    let parsedTargetDate = null;
    if (targetDate !== undefined && targetDate !== null && targetDate !== "") {
      parsedTargetDate = new Date(targetDate);
      if (Number.isNaN(parsedTargetDate.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid targetDate" });
      }
    }

    const result = await createSavingsGoal(req.user.id, {
      workspaceId: parsedWorkspaceId,
      name: name.trim(),
      targetAmount: parsedTarget,
      currentAmount: Math.round(parsedCurrent * 100) / 100,
      targetDate: parsedTargetDate,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(201).json({ success: true, goal: result.goal });
  } catch (error) {
    next(error);
  }
}

async function getSavingsGoalsController(req, res, next) {
  try {
    const parsedWorkspaceId = parsePositiveInt(req.query.workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    const result = await getWorkspaceSavingsGoals(req.user.id, parsedWorkspaceId);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, goals: result.goals });
  } catch (error) {
    next(error);
  }
}

async function contributeSavingsGoalController(req, res, next) {
  try {
    const goalId = parsePositiveInt(req.params.id);
    if (!goalId) {
      return res.status(400).json({ success: false, message: "Invalid savings goal ID" });
    }

    const { amount, accountId } = req.body || {};
    const parsedAmount = parsePositiveAmount(amount);
    if (!parsedAmount) {
      return res.status(400).json({ success: false, message: "Contribution amount must be a positive number" });
    }

    let parsedAccountId = null;
    if (accountId !== undefined && accountId !== null && accountId !== "") {
      parsedAccountId = parsePositiveInt(accountId);
      if (!parsedAccountId) {
        return res.status(400).json({ success: false, message: "Invalid account ID" });
      }
    }

    const result = await contributeToSavingsGoal(req.user.id, goalId, {
      amount: parsedAmount,
      accountId: parsedAccountId,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, goal: result.goal });
  } catch (error) {
    next(error);
  }
}

async function updateSavingsGoalController(req, res, next) {
  try {
    const goalId = parsePositiveInt(req.params.id);
    if (!goalId) {
      return res.status(400).json({ success: false, message: "Invalid savings goal ID" });
    }

    const { name, targetAmount, targetDate, status } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
        return res.status(400).json({ success: false, message: "Goal name must be between 1 and 100 characters" });
      }
      updates.name = name.trim();
    }

    if (targetAmount !== undefined) {
      const parsedTarget = parsePositiveAmount(targetAmount);
      if (!parsedTarget) {
        return res.status(400).json({ success: false, message: "Target amount must be a positive number" });
      }
      updates.targetAmount = parsedTarget;
    }

    if (targetDate !== undefined) {
      if (targetDate === null || targetDate === "") {
        updates.targetDate = null;
      } else {
        const parsed = new Date(targetDate);
        if (Number.isNaN(parsed.getTime())) {
          return res.status(400).json({ success: false, message: "Invalid targetDate" });
        }
        updates.targetDate = parsed;
      }
    }

    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({ success: false, message: "Invalid goal status" });
      }
      updates.status = status;
    }

    const result = await updateSavingsGoal(req.user.id, goalId, updates);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, goal: result.goal });
  } catch (error) {
    next(error);
  }
}

async function deleteSavingsGoalController(req, res, next) {
  try {
    const goalId = parsePositiveInt(req.params.id);
    if (!goalId) {
      return res.status(400).json({ success: false, message: "Invalid savings goal ID" });
    }

    const result = await deleteSavingsGoal(req.user.id, goalId);
    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createSavingsGoalController,
  getSavingsGoalsController,
  contributeSavingsGoalController,
  updateSavingsGoalController,
  deleteSavingsGoalController,
};
