const express = require("express");
const {
  createBudgetController,
  getBudgetsController,
  updateBudgetController,
  deleteBudgetController,
} = require("../controllers/budgetController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

router.post("/", createBudgetController);
router.get("/", getBudgetsController);
router.put("/:id", updateBudgetController);
router.delete("/:id", deleteBudgetController);

module.exports = router;
