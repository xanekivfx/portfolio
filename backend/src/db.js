const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const config = require("./config");

if (!config.databaseUrl) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");

const pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
pool.on("error", (err) => console.error("[db] idle client error", err.message));

const query = (text, params) => pool.query(text, params);

async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function migrate() {
  await query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
  const dir = path.join(__dirname, "..", "db", "migrations");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const applied = new Set((await query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const ran = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), "utf8");
    await tx(async (c) => {
      await c.query(sql);
      await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    });
    ran.push(file);
  }
  return ran;
}

module.exports = { pool, query, tx, migrate };
