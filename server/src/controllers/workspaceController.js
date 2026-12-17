
const {
  getUserWorkspaces,
  createSharedWorkspace,
  getWorkspaceDetails,
  updateWorkspace,
  getWorkspaceMembers,
  addWorkspaceMember,
} = require("../services/workspaceService");


async function getWorkspaces(req, res, next) {
  try {
    const workspaces = await getUserWorkspaces(req.user.id);

    return res.status(200).json({
      success: true,
      workspaces,
    });
  } catch (error) {
    next(error);
  }
}

async function createWorkspace(req, res, next) {
  try {
    const { name } = req.body || {};

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Workspace name must be between 1 and 100 characters",
      });
    }

    const workspace = await createSharedWorkspace(
      req.user.id,
      name.trim()
    );

    return res.status(201).json({
      success: true,
      workspace,
    });
  } catch (error) {
    next(error);
  }
}

async function getWorkspace(req, res, next) {
  try {
    const workspaceId = Number(req.params.workspaceId);

    if (
      !Number.isSafeInteger(workspaceId) ||
      workspaceId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID",
      });
    }

    const workspace = await getWorkspaceDetails(
      req.user.id,
      workspaceId
    );

    if (!workspace) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found",
      });
    }

    return res.status(200).json({
      success: true,
      workspace,
    });
  } catch (error) {
    next(error);
  }
}

 
async function updateWorkspaceDetails(req, res, next) {
  try {
    const workspaceId = Number(req.params.workspaceId);
    const { name } = req.body || {};

    if (
      !Number.isSafeInteger(workspaceId) ||
      workspaceId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID",
      });
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Workspace name must be between 1 and 100 characters",
      });
    }

    const result = await updateWorkspace(
      req.user.id,
      workspaceId,
      name.trim()
    );

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Workspace not found",
      });
    }

    if (result.status === "FORBIDDEN") {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this workspace",
      });
    }

    return res.status(200).json({
      success: true,
      workspace: result.workspace,
    });
  } catch (error) {
    next(error);
  }
}


async function getWorkspaceMembersList(req, res, next) {
  try {
    const workspaceId = Number(req.params.workspaceId);

    if (
      !Number.isSafeInteger(workspaceId) ||
      workspaceId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID",
      });
    }

    const members = await getWorkspaceMembers(
      req.user.id,
      workspaceId
    );

    if (!members) {
      return res.status(404).json({
        success: false,
        message: "Workspace not found",
      });
    }

    return res.status(200).json({
      success: true,
      members,
    });
  } catch (error) {
    next(error);
  }
}

async function addWorkspaceMemberController(req, res, next) {
  try {
    const workspaceId = Number(req.params.workspaceId);

    if (!Number.isSafeInteger(workspaceId) || workspaceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid workspace ID",
      });
    }

    const { email, role = "MEMBER" } = req.body || {};

    if (
      typeof email !== "string" ||
      email.length > 191 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required",
      });
    }

    if (!["MEMBER", "ADMIN"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Role must be MEMBER or ADMIN",
      });
    }

    const result = await addWorkspaceMember(
      req.user.id,
      workspaceId,
      email.trim().toLowerCase(),
      role
    );

    switch (result.status) {
      case "NOT_FOUND":
        return res.status(404).json({
          success: false,
          message: "Workspace not found",
        });

      case "FORBIDDEN":
        return res.status(403).json({
          success: false,
          message: "You do not have permission to add this member",
        });

      case "PERSONAL_WORKSPACE":
        return res.status(400).json({
          success: false,
          message: "Members can only be added to shared workspaces",
        });

      case "USER_NOT_FOUND":
        return res.status(404).json({
          success: false,
          message: "User not found",
        });

      case "ALREADY_MEMBER":
        return res.status(409).json({
          success: false,
          message: "User is already a workspace member",
        });

      case "SUCCESS":
        return res.status(201).json({
          success: true,
          member: result.member,
        });

      default:
        return res.status(500).json({
          success: false,
          message: "Unable to add workspace member",
        });
    }
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "User is already a workspace member",
      });
    }

    return next(error);
  }
}

module.exports = {
  getWorkspaces,
  createWorkspace,
  getWorkspace,
  updateWorkspaceDetails,
  getWorkspaceMembersList,
  addWorkspaceMemberController,
};