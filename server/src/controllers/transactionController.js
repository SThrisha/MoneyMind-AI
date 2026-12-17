const {
  createTransaction,
  getWorkspaceTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
} = require("../services/transactionService");

const ALLOWED_TYPES = ["INCOME", "EXPENSE", "TRANSFER"];

function parsePositiveInt(value) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function parsePositiveAmount(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

function parseOptionalDate(value) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

async function createTransactionController(req, res, next) {
  try {
    const {
      workspaceId,
      accountId,
      destinationAccountId,
      categoryId,
      type,
      amount,
      description,
      date,
    } = req.body || {};

    const parsedWorkspaceId = parsePositiveInt(workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({
        success: false,
        message: "A valid workspace ID is required",
      });
    }

    const parsedAccountId = parsePositiveInt(accountId);
    if (!parsedAccountId) {
      return res.status(400).json({
        success: false,
        message: "A valid account ID is required",
      });
    }

    if (!ALLOWED_TYPES.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction type",
      });
    }

    const parsedAmount = parsePositiveAmount(amount);
    if (!parsedAmount) {
      return res.status(400).json({
        success: false,
        message: "Amount must be a positive number",
      });
    }

    let parsedDestinationAccountId = null;
    if (destinationAccountId !== undefined && destinationAccountId !== null && destinationAccountId !== "") {
      parsedDestinationAccountId = parsePositiveInt(destinationAccountId);
      if (!parsedDestinationAccountId) {
        return res.status(400).json({
          success: false,
          message: "Invalid destination account ID",
        });
      }
    }

    let parsedCategoryId = null;
    if (categoryId !== undefined && categoryId !== null && categoryId !== "") {
      parsedCategoryId = parsePositiveInt(categoryId);
      if (!parsedCategoryId) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID",
        });
      }
    }

    if (
      description !== undefined &&
      description !== null &&
      (typeof description !== "string" || description.trim().length > 255)
    ) {
      return res.status(400).json({
        success: false,
        message: "Description must not exceed 255 characters",
      });
    }

    const parsedDate = parseOptionalDate(date);
    if (parsedDate === null) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction date",
      });
    }

    const result = await createTransaction(req.user.id, {
      workspaceId: parsedWorkspaceId,
      accountId: parsedAccountId,
      destinationAccountId: parsedDestinationAccountId,
      categoryId: parsedCategoryId,
      type,
      amount: parsedAmount,
      description: description?.trim() || null,
      date: parsedDate,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(201).json({
      success: true,
      transaction: result.transaction,
    });
  } catch (error) {
    next(error);
  }
}

async function getTransactionsController(req, res, next) {
  try {
    const parsedWorkspaceId = parsePositiveInt(req.query.workspaceId);
    if (!parsedWorkspaceId) {
      return res.status(400).json({
        success: false,
        message: "A valid workspace ID is required",
      });
    }

    let parsedAccountId;
    if (req.query.accountId !== undefined && req.query.accountId !== "") {
      parsedAccountId = parsePositiveInt(req.query.accountId);
      if (!parsedAccountId) {
        return res.status(400).json({
          success: false,
          message: "Invalid account ID filter",
        });
      }
    }

    let parsedCategoryId;
    if (req.query.categoryId !== undefined && req.query.categoryId !== "") {
      parsedCategoryId = parsePositiveInt(req.query.categoryId);
      if (!parsedCategoryId) {
        return res.status(400).json({
          success: false,
          message: "Invalid category ID filter",
        });
      }
    }

    let type;
    if (req.query.type !== undefined && req.query.type !== "") {
      if (!ALLOWED_TYPES.includes(req.query.type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction type filter",
        });
      }
      type = req.query.type;
    }

    const startDate = parseOptionalDate(req.query.startDate);
    if (startDate === null) {
      return res.status(400).json({
        success: false,
        message: "Invalid startDate filter",
      });
    }

    const endDate = parseOptionalDate(req.query.endDate);
    if (endDate === null) {
      return res.status(400).json({
        success: false,
        message: "Invalid endDate filter",
      });
    }

    const page = req.query.page ? parsePositiveInt(req.query.page) : 1;
    if (!page) {
      return res.status(400).json({
        success: false,
        message: "Invalid page parameter",
      });
    }

    const rawLimit = req.query.limit ? parsePositiveInt(req.query.limit) : 20;
    if (!rawLimit || rawLimit > 100) {
      return res.status(400).json({
        success: false,
        message: "Limit must be between 1 and 100",
      });
    }

    const search =
      typeof req.query.search === "string" && req.query.search.trim()
        ? req.query.search.trim()
        : undefined;

    const result = await getWorkspaceTransactions(req.user.id, {
      workspaceId: parsedWorkspaceId,
      accountId: parsedAccountId,
      categoryId: parsedCategoryId,
      type,
      search,
      startDate,
      endDate,
      page,
      limit: rawLimit,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      transactions: result.transactions,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

async function getTransactionByIdController(req, res, next) {
  try {
    const transactionId = parsePositiveInt(req.params.id);
    if (!transactionId) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const result = await getTransactionById(req.user.id, transactionId);

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      transaction: result.transaction,
    });
  } catch (error) {
    next(error);
  }
}

async function updateTransactionController(req, res, next) {
  try {
    const transactionId = parsePositiveInt(req.params.id);
    if (!transactionId) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const {
      accountId,
      destinationAccountId,
      categoryId,
      type,
      amount,
      description,
      date,
    } = req.body || {};

    const updates = {};

    if (accountId !== undefined) {
      const parsed = parsePositiveInt(accountId);
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: "Invalid account ID",
        });
      }
      updates.accountId = parsed;
    }

    if (destinationAccountId !== undefined) {
      if (destinationAccountId === null || destinationAccountId === "") {
        updates.destinationAccountId = null;
      } else {
        const parsed = parsePositiveInt(destinationAccountId);
        if (!parsed) {
          return res.status(400).json({
            success: false,
            message: "Invalid destination account ID",
          });
        }
        updates.destinationAccountId = parsed;
      }
    }

    if (categoryId !== undefined) {
      if (categoryId === null || categoryId === "") {
        updates.categoryId = null;
      } else {
        const parsed = parsePositiveInt(categoryId);
        if (!parsed) {
          return res.status(400).json({
            success: false,
            message: "Invalid category ID",
          });
        }
        updates.categoryId = parsed;
      }
    }

    if (type !== undefined) {
      if (!ALLOWED_TYPES.includes(type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction type",
        });
      }
      updates.type = type;
    }

    if (amount !== undefined) {
      const parsed = parsePositiveAmount(amount);
      if (!parsed) {
        return res.status(400).json({
          success: false,
          message: "Amount must be a positive number",
        });
      }
      updates.amount = parsed;
    }

    if (description !== undefined) {
      if (
        description !== null &&
        (typeof description !== "string" || description.trim().length > 255)
      ) {
        return res.status(400).json({
          success: false,
          message: "Description must not exceed 255 characters",
        });
      }
      updates.description = description?.trim() || null;
    }

    if (date !== undefined) {
      const parsed = parseOptionalDate(date);
      if (parsed === null) {
        return res.status(400).json({
          success: false,
          message: "Invalid transaction date",
        });
      }
      updates.date = parsed;
    }

    const result = await updateTransaction(req.user.id, transactionId, updates);

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    if (result.status === "BAD_REQUEST") {
      return res.status(400).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      transaction: result.transaction,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteTransactionController(req, res, next) {
  try {
    const transactionId = parsePositiveInt(req.params.id);
    if (!transactionId) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID",
      });
    }

    const result = await deleteTransaction(req.user.id, transactionId);

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createTransactionController,
  getTransactionsController,
  getTransactionByIdController,
  updateTransactionController,
  deleteTransactionController,
};
