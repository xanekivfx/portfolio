const express = require("express");
const rateLimit = require("express-rate-limit");
const config = require("../config");
const { query } = require("../db");
const { z, parse, text } = require("../lib/validate");
const { mapMessage } = require("../lib/mappers");
const { notifyNewMessage } = require("../lib/mailer");
const { id } = require("../lib/validate");
const { notFound } = require("../lib/errors");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: "You have sent a few messages already. Please try again later." },
});

const contactSchema = z.object({
  name: text(80, 2),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  subject: text(120).default(""),
  body: text(3000, 10),
  website: z.string().max(200).optional(), // honeypot field: real people leave it empty
});

router.post("/contact", limiter, async (req, res) => {
  const data = parse(contactSchema, req.body);
  if (data.website) return res.status(201).json({ ok: true }); // bot: pretend it worked, store nothing
  const { rows } = await query(
    "INSERT INTO messages (name, email, subject, body) VALUES ($1,$2,$3,$4) RETURNING *",
    [data.name, data.email, data.subject, data.body]
  );
  const owner = (await query("SELECT email FROM profile WHERE id = 1")).rows[0];
  notifyNewMessage(rows[0], owner && owner.email); // fire and forget; the message is already saved
  res.status(201).json({ ok: true });
});

router.get("/messages", requireAuth, async (_req, res) => {
  const { rows } = await query("SELECT * FROM messages ORDER BY created_at DESC LIMIT 200");
  res.json({ unread: rows.filter((m) => !m.read).length, messages: rows.map(mapMessage) });
});

router.patch("/messages/:id", requireAuth, async (req, res) => {
  const { read } = parse(z.object({ read: z.boolean() }), req.body);
  const { rows } = await query("UPDATE messages SET read = $1 WHERE id = $2 RETURNING *", [read, parse(id, req.params.id)]);
  if (!rows.length) throw notFound("Message");
  res.json(mapMessage(rows[0]));
});

router.delete("/messages/:id", requireAuth, async (req, res) => {
  const r = await query("DELETE FROM messages WHERE id = $1", [parse(id, req.params.id)]);
  if (!r.rowCount) throw notFound("Message");
  res.status(204).end();
});

module.exports = router;
