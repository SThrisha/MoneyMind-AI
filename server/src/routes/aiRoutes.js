const express = require("express");
const { askAssistantController } = require("../controllers/aiController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

router.post("/ask", askAssistantController);

module.exports = router;
