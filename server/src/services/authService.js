
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const prisma = require("../config/db");

const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require("../utils/tokenUtils");

const SALT_ROUNDS = 12;

async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await prisma.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
      },
    });

    const workspace = await tx.workspace.create({
      data: {
        name: "Personal Workspace",
        type: "PERSONAL",
        createdById: newUser.id,
      },
    });

    await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: newUser.id,
        role: "OWNER",
      },
    });

    return {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      createdAt: newUser.createdAt,
    };
  });

  return user;
}

async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const accessToken = generateAccessToken(user.id);
  const refreshToken = generateRefreshToken(user.id);

  const decoded = jwt.decode(refreshToken);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(decoded.exp * 1000),
    },
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    accessToken,
    refreshToken,
  };
}

// Refresh-token rotation
async function refreshUserToken(token) {
  let decoded;

  try {
    decoded = verifyRefreshToken(token);
  } catch (error) {
    const authError = new Error("Invalid or expired refresh token");
    authError.statusCode = 401;
    throw authError;
  }

  const oldTokenHash = hashToken(token);

  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash: oldTokenHash },
  });

  if (
    !storedToken ||
    storedToken.revokedAt ||
    storedToken.expiresAt <= new Date() ||
    storedToken.userId !== decoded.userId
  ) {
    const error = new Error("Invalid or expired refresh token");
    error.statusCode = 401;
    throw error;
  }

  const newRefreshToken = generateRefreshToken(decoded.userId);
  const newDecoded = jwt.decode(newRefreshToken);
  const newAccessToken = generateAccessToken(decoded.userId);

  await prisma.$transaction(async (tx) => {
    const revokeResult = await tx.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (revokeResult.count !== 1) {
      const error = new Error("Refresh token has already been used");
      error.statusCode = 401;
      throw error;
    }

    await tx.refreshToken.create({
      data: {
        userId: decoded.userId,
        tokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(newDecoded.exp * 1000),
      },
    });
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

// Logout and token revocation
async function logoutUser(token) {
  let decoded;

  try {
    decoded = verifyRefreshToken(token);
  } catch (error) {
    const authError = new Error("Invalid or expired refresh token");
    authError.statusCode = 401;
    throw authError;
  }

  const result = await prisma.refreshToken.updateMany({
    where: {
      tokenHash: hashToken(token),
      userId: decoded.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: {
      revokedAt: new Date(),
    },
  });

  if (result.count !== 1) {
    const error = new Error("Invalid or expired refresh token");
    error.statusCode = 401;
    throw error;
  }

  return true;
}

module.exports = {
  registerUser,
  loginUser,
  refreshUserToken,
  logoutUser,
};
