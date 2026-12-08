const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const config = require("../config");
const { query } = require("../db");
const { HttpError } = require("../lib/errors");
const { z, parse } = require("../lib/validate");
const { requireAuth, signToken } = require("../middleware/auth");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: "Too many sign-in attempts. Try again in a few minutes." },
});

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), password: z.string().min(1, "Enter your password").max(200) });

router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const { rows } = await query("SELECT id, email, name, password_hash FROM users WHERE email = $1", [email]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, "Incorrect email or password.");
  const token = signToken(user);
  res.cookie("token", token, { httpOnly: true, sameSite: "lax", secure: config.isProd, maxAge: config.cookieMaxAgeMs, path: "/" });
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
});

router.post("/logout", (_req, res) => {
  res.clearCookie("token", { httpOnly: true, sameSite: "lax", secure: config.isProd, path: "/" });
  res.json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: z.string().min(8, "Use at least 8 characters").max(200),
});

router.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = parse(passwordSchema, req.body);
  const { rows } = await query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash))) throw new HttpError(400, "Current password is incorrect.", { currentPassword: "Incorrect password" });
  await query("UPDATE users SET password_hash = $1 WHERE id = $2", [await bcrypt.hash(newPassword, 12), req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
