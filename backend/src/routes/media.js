const express = require("express");
const { query, tx } = require("../db");
const { HttpError, notFound } = require("../lib/errors");
const { z, parse, text, id } = require("../lib/validate");
const { classify, ALLOWED_HELP } = require("../lib/files");
const { parseEmbed } = require("../lib/embed");
const { mapMedia } = require("../lib/mappers");
const { requireAuth, optionalAuth } = require("../middleware/auth");
const upload = require("../middleware/upload");

const router = express.Router();

async function assertProject(projectId) {
  const { rows } = await query("SELECT id FROM projects WHERE id = $1", [projectId]);
  if (!rows.length) throw notFound("Project");
}

const nextPosition = async (client, projectId) =>
  (await client.query("SELECT COALESCE(MAX(position), 0) + 1 AS n FROM media WHERE project_id = $1", [projectId])).rows[0].n;

router.post("/projects/:id/media", requireAuth, upload.files, async (req, res) => {
  const projectId = parse(id, req.params.id);
  await assertProject(projectId);
  if (!req.files || !req.files.length) throw new HttpError(400, "Choose at least one file to upload.");

  const checked = req.files.map((f) => {
    const info = classify(f.originalname, f.buffer);
    if (!info) throw new HttpError(400, `"${f.originalname}" is not an allowed type. Allowed: ${ALLOWED_HELP}`);
    if (info.error) throw new HttpError(400, info.error);
    return { file: f, info };
  });

  const created = await tx(async (c) => {
    const out = [];
    let pos = await nextPosition(c, projectId);
    for (const { file, info } of checked) {
      const m = await c.query(
        `INSERT INTO media (project_id, kind, filename, mime_type, size, position) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [projectId, info.kind, info.filename, info.mime, file.size, pos++]
      );
      await c.query("INSERT INTO media_data (media_id, bytes) VALUES ($1, $2)", [m.rows[0].id, file.buffer]);
      out.push(mapMedia(m.rows[0]));
    }
    return out;
  });
  res.status(201).json(created);
});

const embedSchema = z.object({ url: z.string().trim().min(1, "Paste a link").max(500), caption: text(200).default("") });

router.post("/projects/:id/embeds", requireAuth, async (req, res) => {
  const projectId = parse(id, req.params.id);
  await assertProject(projectId);
  const { url, caption } = parse(embedSchema, req.body);
  const e = parseEmbed(url);
  if (!e) throw new HttpError(400, "That link is not supported. Use a YouTube or Instagram link, or any http(s) page.", { url: "Unsupported link" });
  const row = await tx(async (c) => {
    const pos = await nextPosition(c, projectId);
    const { rows } = await c.query(
      `INSERT INTO media (project_id, kind, caption, position, provider, external_id, embed_url, original_url)
       VALUES ($1,'EMBED',$2,$3,$4,$5,$6,$7) RETURNING *`,
      [projectId, caption, pos, e.provider, e.externalId, e.embedUrl, e.originalUrl]
    );
    return rows[0];
  });
  res.status(201).json(mapMedia(row));
});

const patchSchema = z.object({ caption: text(200).optional(), position: z.number().int().min(-1000).max(100000).optional(), cover: z.boolean().optional() });

router.patch("/media/:id", requireAuth, async (req, res) => {
  const mediaId = parse(id, req.params.id);
  const data = parse(patchSchema, req.body);
  const row = await tx(async (c) => {
    const found = await c.query("SELECT * FROM media WHERE id = $1 FOR UPDATE", [mediaId]);
    const m = found.rows[0];
    if (!m) throw notFound("Media");
    let position = data.position ?? m.position;
    if (data.cover && m.project_id) {
      position = (await c.query("SELECT COALESCE(MIN(position), 0) - 1 AS p FROM media WHERE project_id = $1", [m.project_id])).rows[0].p;
    }
    const { rows } = await c.query("UPDATE media SET caption = $1, position = $2 WHERE id = $3 RETURNING *", [data.caption ?? m.caption, position, mediaId]);
    return rows[0];
  });
  res.json(mapMedia(row));
});

router.delete("/media/:id", requireAuth, async (req, res) => {
  const r = await query("DELETE FROM media WHERE id = $1", [parse(id, req.params.id)]);
  if (!r.rowCount) throw notFound("Media");
  res.status(204).end();
});

// Public file delivery (images, videos, code files). Supports Range so videos can seek.
router.get("/media/:id", optionalAuth, async (req, res) => {
  const mediaId = parse(id, req.params.id);
  const { rows } = await query(
    `SELECT m.id, m.kind, m.filename, m.mime_type, m.size, p.published, d.bytes
       FROM media m JOIN media_data d ON d.media_id = m.id LEFT JOIN projects p ON p.id = m.project_id
      WHERE m.id = $1`,
    [mediaId]
  );
  const m = rows[0];
  if (!m || (m.published === false && !req.user)) throw notFound("File");

  const buf = m.bytes;
  const total = buf.length;
  const asDownload = m.kind === "FILE" && (req.query.download === "1" || !m.mime_type.startsWith("text/"));
  res.setHeader("Content-Type", m.mime_type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'");
  res.setHeader("Cache-Control", m.published === false ? "private, no-store" : "public, max-age=86400");
  res.setHeader("Accept-Ranges", "bytes");
  if (m.kind === "FILE") {
    const safe = encodeURIComponent(m.filename).replace(/['()]/g, escape);
    res.setHeader("Content-Disposition", `${asDownload ? "attachment" : "inline"}; filename*=UTF-8''${safe}`);
  }

  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range && (range[1] || range[2])) {
    let start = range[1] === "" ? total - Number(range[2]) : Number(range[1]);
    let end = range[1] === "" || range[2] === "" ? total - 1 : Math.min(Number(range[2]), total - 1);
    if (!(start >= 0 && start <= end && start < total)) {
      res.setHeader("Content-Range", `bytes */${total}`);
      return res.status(416).end();
    }
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
    res.setHeader("Content-Length", end - start + 1);
    return res.end(req.method === "HEAD" ? undefined : buf.subarray(start, end + 1));
  }
  res.setHeader("Content-Length", total);
  res.end(req.method === "HEAD" ? undefined : buf);
});

module.exports = router;
