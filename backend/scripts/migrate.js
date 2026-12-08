const { migrate, pool } = require("../src/db");

migrate()
  .then((ran) => console.log(ran.length ? `Applied migrations: ${ran.join(", ")}` : "Database is up to date."))
  .catch((err) => { console.error("Migration failed:", err.message); process.exitCode = 1; })
  .finally(() => pool.end());
