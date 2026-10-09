import { db, runMigrations } from "@/server/db";
import { clock } from "@/server/clock";
import { seedDemo } from "@/server/seed/demo";

try {
  runMigrations(db);
  const counts = seedDemo(clock.now());
  console.log(`Demo data seeded: ${Object.entries(counts).map(([s, n]) => `${n} ${s}`).join(", ")}.`);
} catch (e) {
  console.error("Seeding failed:", e);
  process.exit(1);
}
