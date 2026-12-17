const express = require("express");

const {
  getWorkspaces,
  createWorkspace,
  getWorkspace,
  updateWorkspaceDetails,
  getWorkspaceMembersList,
  addWorkspaceMemberController,
} = require("../controllers/workspaceController");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.use(authMiddleware);

router.get("/", getWorkspaces);
router.post("/", createWorkspace);
router.get("/:workspaceId", getWorkspace);
router.get("/:workspaceId/members", getWorkspaceMembersList);
router.post("/:workspaceId/members", addWorkspaceMemberController);
router.patch("/:workspaceId", updateWorkspaceDetails);

module.exports = router;