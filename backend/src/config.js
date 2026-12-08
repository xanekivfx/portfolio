const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const isProd = process.env.NODE_ENV === "production";
const isTest = process.env.NODE_ENV === "test";

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32) {
  if (isProd) throw new Error("JWT_SECRET must be set (32+ characters) in production.");
  jwtSecret = "dev-only-secret-change-me-dev-only-secret";
  if (!isTest) console.warn("[config] JWT_SECRET missing, using an insecure dev secret.");
}

module.exports = {
  isProd,
  isTest,
  port: Number(process.env.PORT) || 3000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret,
  jwtExpiresIn: "7d",
  cookieMaxAgeMs: 7 * 24 * 60 * 60 * 1000,
  maxUploadBytes: (Number(process.env.MAX_UPLOAD_MB) || 25) * 1024 * 1024,
  frontendDir: path.join(__dirname, "..", "..", "frontend"),
  admin: {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
    name: process.env.ADMIN_NAME || "Admin",
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM,
    to: process.env.CONTACT_TO,
  },
};
