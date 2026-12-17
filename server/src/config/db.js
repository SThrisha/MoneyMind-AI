
const { PrismaClient } = require("@prisma/client");

// Create one reusable Prisma Client instance
const prisma = new PrismaClient();

// Export the instance for the entire backend
module.exports = prisma;
