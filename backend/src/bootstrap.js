const bcrypt = require("bcryptjs");
const config = require("./config");
const { query } = require("./db");

// Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD when no user exists yet.
// This lets a hosted deployment start with a working login without needing a shell.
async function ensureAdmin() {
  const { email, password, name } = config.admin;
  const count = Number((await query("SELECT count(*) FROM users")).rows[0].count);
  if (count > 0) return false;
  if (!email || !password) {
    console.warn("[bootstrap] No users exist. Set ADMIN_EMAIL and ADMIN_PASSWORD, then restart, to create the admin account.");
    return false;
  }
  if (password.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters.");
  await query("INSERT INTO users (email, password_hash, name) VALUES ($1,$2,$3)", [email.trim().toLowerCase(), await bcrypt.hash(password, 12), name]);
  await query("UPDATE profile SET name = $1, email = $2 WHERE id = 1 AND name = 'Your Name'", [name, email.trim().toLowerCase()]);
  console.log(`[bootstrap] Created admin account for ${email}`);
  return true;
}

module.exports = { ensureAdmin };
