// Must run before anything imports the DB: each test file gets a fresh in-memory DB.
process.env.DATABASE_URL = ":memory:";

const { db, runMigrations } = await import("@/server/db");
runMigrations(db);

export {};
