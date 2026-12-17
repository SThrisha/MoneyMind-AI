const express = require("express");
const {
  previewImportController,
  commitImportController,
} = require("../controllers/importController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();
router.use(authMiddleware);

router.post("/preview", previewImportController);
router.post("/commit", commitImportController);

module.exports = router;
