const app = require("./app");
const config = require("./config");
const { pool, migrate } = require("./db");
const { ensureAdmin } = require("./bootstrap");

(async () => {
  await migrate();
  await ensureAdmin();
  const server = app.listen(config.port, () => console.log(`Portfolio running at http://localhost:${config.port}`));
  const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
})().catch((err) => {
  console.error("Failed to start:", err.message);
  process.exit(1);
});
