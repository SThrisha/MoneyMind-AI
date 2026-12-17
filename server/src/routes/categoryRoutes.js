
const express = require("express");
const router = express.Router();

const {
  createCategory,
  getWorkspaceCategories,
} = require("../controllers/categoryController");

const authMiddleware = require("../middleware/authMiddleware");

// Create a category
router.post("/", authMiddleware, createCategory);

// Get all categories belonging to a workspace
router.get("/:workspaceId", authMiddleware, getWorkspaceCategories);

module.exports = router;
