const jwt = require("jsonwebtoken");
const config = require("../config");
const { query } = require("../db");
const { HttpError } = require("../lib/errors");

function readToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) return header.slice(7);
  return req.cookies && req.cookies.token;
}

async function resolveUser(req) {
  const token = readToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await query("SELECT id, email, name FROM users WHERE id = $1", [payload.sub]);
    return rows[0] || null;
  } catch {
    return null;
  }
}

// Attaches req.user when a valid token is present, never rejects.
async function optionalAuth(req, _res, next) {
  req.user = await resolveUser(req);
  next();
}

async function requireAuth(req, _res, next) {
  req.user = await resolveUser(req);
  if (!req.user) throw new HttpError(401, "You need to sign in to do that.");
  next();
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

module.exports = { optionalAuth, requireAuth, signToken };
