
const categoryService = require("../services/categoryService");

const createCategory = async (req, res, next) => {
  try {
    const { workspaceId, name, type, color } = req.body;

    if (!workspaceId || !name || !type) {
      return res.status(400).json({
        success: false,
        message: "Workspace ID, category name, and type are required.",
      });
    }

    if (!["INCOME", "EXPENSE"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Category type must be INCOME or EXPENSE.",
      });
    }

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Category name must be a non-empty string.",
      });
    }

    const result = await categoryService.createCategory(
      req.user.id,
      {
        workspaceId,
        name: name.trim(),
        type,
        color,
      }
    );

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Workspace not found or access denied.",
      });
    }

    return res.status(201).json({
      success: true,
      message: "Category created successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};


const getWorkspaceCategories = async (req, res, next) => {
  try {
    const workspaceId = Number(req.params.workspaceId);

    if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "A valid workspace ID is required.",
      });
    }

    const result = await categoryService.getWorkspaceCategories(
      req.user.id,
      workspaceId
    );

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Workspace not found or access denied.",
      });
    }

    return res.status(200).json({
  success: true,
  data: result.categories,
});

  } catch (error) {
    next(error);
  }
};


module.exports = {
  createCategory,
  getWorkspaceCategories,
};
