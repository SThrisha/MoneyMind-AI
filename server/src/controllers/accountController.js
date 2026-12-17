
const {
  createAccount,
  getWorkspaceAccounts,
} = require("../services/accountService");

async function createAccountController(req, res, next) {
  try {
    const {
      workspaceId,
      name,
      type,
      institution,
      accountNumberLast4,
    } = req.body || {};

    // Validate workspace ID.
    const parsedWorkspaceId = Number(workspaceId);

    if (
      !Number.isSafeInteger(parsedWorkspaceId) ||
      parsedWorkspaceId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid workspace ID is required",
      });
    }

    // Validate account name.
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Account name must be between 1 and 100 characters",
      });
    }

    // Validate account type.
    const allowedTypes = ["BANK", "CASH", "WALLET", "OTHER"];

    if (!allowedTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid account type",
      });
    }

    // Validate optional institution.
    if (
      institution !== undefined &&
      institution !== null &&
      (
        typeof institution !== "string" ||
        institution.trim().length > 100
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Institution must not exceed 100 characters",
      });
    }

    // Validate optional last four digits.
    if (
      accountNumberLast4 !== undefined &&
      accountNumberLast4 !== null &&
      (
        typeof accountNumberLast4 !== "string" ||
        !/^\d{4}$/.test(accountNumberLast4)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Account number must contain exactly 4 digits",
      });
    }

    const result = await createAccount(req.user.id, {
      workspaceId: parsedWorkspaceId,
      name: name.trim(),
      type,
      institution: institution?.trim() || null,
      accountNumberLast4: accountNumberLast4 || null,
    });

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(201).json({
      success: true,
      account: result.account,
    });
  } catch (error) {
    next(error);
  }
}

// GET workspace accounts.
async function getAccountsController(req, res, next) {
  try {
    const parsedWorkspaceId = Number(req.query.workspaceId);

    if (
      !Number.isSafeInteger(parsedWorkspaceId) ||
      parsedWorkspaceId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid workspace ID is required",
      });
    }

    const result = await getWorkspaceAccounts(
      req.user.id,
      parsedWorkspaceId
    );

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: result.message,
      });
    }

    return res.status(200).json({
      success: true,
      accounts: result.accounts,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createAccountController,
  getAccountsController,
};
