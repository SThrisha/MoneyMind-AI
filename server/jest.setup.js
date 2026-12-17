// Establish Jest isolation before any application or Prisma modules are imported,
// overriding any NODE_ENV or DATABASE_PROVIDER inherited from the parent shell.
process.env.NODE_ENV = "test";
process.env.DATABASE_PROVIDER = "mysql";
