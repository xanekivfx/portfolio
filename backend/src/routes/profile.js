const express = require("express");
const { query, tx } = require("../db");
const { HttpError } = require("../lib/errors");
const { z, parse, text, optionalUrl } = require("../lib/validate");
const { classify, IMAGE_EXTS } = require("../lib/files");
const { mapProfile } = require("../lib/mappers");
const { requireAuth } = require("../middleware/auth");
const upload = require("../middleware/upload");

const router = express.Router();

const getProfile = async (client = { query }) => (await client.query("SELECT * FROM profile WHERE id = 1")).rows[0];

router.get("/profile", async (_req, res) => res.json(mapProfile(await getProfile())));

const profileSchema = z.object({
  name: text(80, 2),
  headline: text(120).default(""),
  bio: text(4000).default(""),
  location: text(80).default(""),
  email: z.string().trim().max(200).refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter a valid email").default(""),
  github: optionalUrl.default(""),
  linkedin: optionalUrl.default(""),
  instagram: optionalUrl.default(""),
  youtube: optionalUrl.default(""),
  skills: z.array(text(40, 1)).max(60).default([]),
});

router.put("/profile", requireAuth, async (req, res) => {
  const d = parse(profileSchema, req.body);
  await query(
    `UPDATE profile SET name=$1, headline=$2, bio=$3, location=$4, email=$5, github=$6, linkedin=$7,
       instagram=$8, youtube=$9, skills=$10, updated_at=now() WHERE id = 1`,
    [d.name, d.headline, d.bio, d.location, d.email, d.github, d.linkedin, d.instagram, d.youtube, d.skills]
  );
  res.json(mapProfile(await getProfile()));
});

router.post("/profile/avatar", requireAuth, upload.avatar, async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image to upload.");
  const info = classify(req.file.originalname, req.file.buffer);
  if (!info || info.error || info.kind !== "IMAGE") throw new HttpError(400, `Profile photo must be an image (${IMAGE_EXTS.join(", ")}).`);
  const profile = await tx(async (c) => {
    const old = (await getProfile(c)).avatar_id;
    const m = await c.query(
      "INSERT INTO media (project_id, kind, filename, mime_type, size) VALUES (NULL,'IMAGE',$1,$2,$3) RETURNING id",
      [info.filename, info.mime, req.file.size]
    );
    await c.query("INSERT INTO media_data (media_id, bytes) VALUES ($1,$2)", [m.rows[0].id, req.file.buffer]);
    await c.query("UPDATE profile SET avatar_id = $1, updated_at = now() WHERE id = 1", [m.rows[0].id]);
    if (old) await c.query("DELETE FROM media WHERE id = $1", [old]);
    return getProfile(c);
  });
  res.status(201).json(mapProfile(profile));
});

router.delete("/profile/avatar", requireAuth, async (_req, res) => {
  const profile = await tx(async (c) => {
    const old = (await getProfile(c)).avatar_id;
    await c.query("UPDATE profile SET avatar_id = NULL, updated_at = now() WHERE id = 1");
    if (old) await c.query("DELETE FROM media WHERE id = $1", [old]);
    return getProfile(c);
  });
  res.json(mapProfile(profile));
});

module.exports = router;
