const { previewCsvImport, commitCsvImport } = require("../services/importService");

function parsePositiveInt(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function previewImportController(req, res, next) {
  try {
    const { workspaceId, accountId, csvText, columnMapping } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    const parsedAccountId = parsePositiveInt(accountId);

    if (!parsedWorkspaceId || !parsedAccountId) {
      return res.status(400).json({
        success: false,
        message: "Valid workspaceId and accountId are required",
      });
    }

    if (typeof csvText !== "string" || !csvText.trim()) {
      return res.status(400).json({
        success: false,
        message: "csvText is required",
      });
    }

    if (csvText.length > 2 * 1024 * 1024) {
      return res.status(400).json({
        success: false,
        message: "CSV payload exceeds 2MB limit",
      });
    }

    const result = await previewCsvImport(req.user.id, {
      workspaceId: parsedWorkspaceId,
      accountId: parsedAccountId,
      csvText,
      columnMapping,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }
    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({ success: false, message: result.message });
    }

    return res.status(200).json({ success: true, preview: result.preview });
  } catch (error) {
    next(error);
  }
}

async function commitImportController(req, res, next) {
  try {
    const {
      workspaceId,
      accountId,
      csvText,
      columnMapping,
      defaultCategoryId,
      skipDuplicates = true,
    } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    const parsedAccountId = parsePositiveInt(accountId);

    if (!parsedWorkspaceId || !parsedAccountId) {
      return res.status(400).json({
        success: false,
        message: "Valid workspaceId and accountId are required",
      });
    }

    if (typeof csvText !== "string" || !csvText.trim()) {
      return res.status(400).json({
        success: false,
        message: "csvText is required",
      });
    }

    let parsedCategoryId = null;
    if (defaultCategoryId !== undefined && defaultCategoryId !== null && defaultCategoryId !== "") {
      parsedCategoryId = parsePositiveInt(defaultCategoryId);
      if (!parsedCategoryId) {
        return res.status(400).json({ success: false, message: "Invalid defaultCategoryId" });
      }
    }

    const result = await commitCsvImport(req.user.id, {
      workspaceId: parsedWorkspaceId,
      accountId: parsedAccountId,
      csvText,
      columnMapping,
      defaultCategoryId: parsedCategoryId,
      skipDuplicates: Boolean(skipDuplicates),
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ success: false, message: result.message });
    }
    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({
        success: false,
        message: result.message,
        errors: result.errors || [],
      });
    }

    return res.status(201).json({ success: true, importResult: result.importResult });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  previewImportController,
  commitImportController,
};
