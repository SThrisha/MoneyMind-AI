const express = require("express");
const {
  createSavingsGoalController,
  getSavingsGoalsController,
  contributeSavingsGoalController,
  updateSavingsGoalController,
  deleteSavingsGoalController,
} = require("../controllers/savingsController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

router.post("/", createSavingsGoalController);
router.get("/", getSavingsGoalsController);
router.post("/:id/contribute", contributeSavingsGoalController);
router.put("/:id", updateSavingsGoalController);
router.delete("/:id", deleteSavingsGoalController);

module.exports = router;
