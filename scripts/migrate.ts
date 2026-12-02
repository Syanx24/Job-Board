import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

async function runMigration() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("❌ DATABASE_URL is not set in environment.");
    process.exit(1);
  }

  const pool = new Pool({ connectionString });

  try {
    console.log("🔌 Connecting to database...");
    await pool.query("SELECT 1");
    console.log("✅ Database connection successful.");

    const drizzleDir = path.join(process.cwd(), "drizzle");
    const sqlFiles = fs
      .readdirSync(drizzleDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const fileName of sqlFiles) {
      const sqlFilePath = path.join(drizzleDir, fileName);
      const sqlContent = fs.readFileSync(sqlFilePath, "utf-8");

      const statements = sqlContent
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      console.log(
        `🚀 Applying ${statements.length} migration statements from ${fileName}...`
      );

      for (let i = 0; i < statements.length; i++) {
        const stmt = statements[i];
        try {
          await pool.query(stmt);
        } catch (err: unknown) {
          const error = err as { code?: string; message?: string };
          // Ignore "already exists" errors so re-running is safe
          if (error.code === "42P07" || error.code === "42710") {
            continue;
          }
          throw err;
        }
      }
    }

    console.log("✨ All migration statements applied successfully!");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
