
const express = require("express");

const {
  createAccountController,
  getAccountsController,
} = require("../controllers/accountController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// All account routes require authentication.
router.use(authMiddleware);

// Create a new account.
router.post("/", createAccountController);

// Get all accounts belonging to a workspace.
router.get("/", getAccountsController);

module.exports = router;
