const { askFinancialAssistant } = require("../services/aiService");

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function askAssistantController(req, res, next) {
  try {
    const { workspaceId, question } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({ success: false, message: "A valid workspace ID is required" });
    }

    if (typeof question !== "string" || !question.trim() || question.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: "Question must be between 1 and 500 characters",
      });
    }

    const result = await askFinancialAssistant(req.user.id, {
      workspaceId: parsedWorkspaceId,
      question: question.trim(),
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, ...result.response });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  askAssistantController,
};
