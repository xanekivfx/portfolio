const express = require("express");
const { query, tx } = require("../db");
const { HttpError, notFound } = require("../lib/errors");
const { z, parse, text, optionalUrl, id } = require("../lib/validate");
const { slugify, uniqueSlug } = require("../lib/slug");
const { mapProject, mapMedia } = require("../lib/mappers");
const { requireAuth, optionalAuth } = require("../middleware/auth");

const router = express.Router();

const BASE_SELECT = `
  SELECT p.*, c.name AS category, c.slug AS category_slug,
    (SELECT m.id FROM media m WHERE m.project_id = p.id AND m.kind = 'IMAGE' ORDER BY m.position, m.id LIMIT 1) AS cover_id,
    (SELECT 'https://i.ytimg.com/vi/' || m.external_id || '/hqdefault.jpg' FROM media m
       WHERE m.project_id = p.id AND m.provider = 'youtube' ORDER BY m.position, m.id LIMIT 1) AS cover_thumb,
    (SELECT count(*) FROM media m WHERE m.project_id = p.id) AS media_count
  FROM projects p LEFT JOIN categories c ON c.id = p.category_id`;

async function list(req, res, includeDrafts) {
  const where = [];
  const params = [];
  if (!includeDrafts) where.push("p.published = true");
  if (req.query.category) { params.push(String(req.query.category)); where.push(`c.slug = $${params.length}`); }
  if (req.query.featured === "true") where.push("p.featured = true");
  if (req.query.q) {
    params.push(`%${String(req.query.q).slice(0, 80).replace(/[%_\\]/g, "\\$&")}%`);
    where.push(`(p.title ILIKE $${params.length} OR p.summary ILIKE $${params.length} OR array_to_string(p.tech_stack, ' ') ILIKE $${params.length})`);
  }
  let limit = Number.parseInt(req.query.limit, 10);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) limit = 100;
  params.push(limit);
  const sql = `${BASE_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY p.featured DESC, p.created_at DESC LIMIT $${params.length}`;
  const { rows } = await query(sql, params);
  res.json(rows.map(mapProject));
}

router.get("/projects", (req, res) => list(req, res, false));
router.get("/admin/projects", requireAuth, (req, res) => list(req, res, true));

router.get("/categories", async (_req, res) => {
  const { rows } = await query(
    `SELECT c.name, c.slug, count(p.id)::int AS count FROM categories c
     JOIN projects p ON p.category_id = c.id AND p.published = true GROUP BY c.id ORDER BY c.name`
  );
  res.json(rows);
});

router.get("/projects/:slug", optionalAuth, async (req, res) => {
  const { rows } = await query(`${BASE_SELECT} WHERE p.slug = $1`, [req.params.slug]);
  const row = rows[0];
  if (!row || (!row.published && !req.user)) throw notFound("Project");
  const media = await query("SELECT * FROM media WHERE project_id = $1 ORDER BY position, id", [row.id]);
  res.json({ ...mapProject(row), media: media.rows.map(mapMedia) });
});

const projectSchema = z.object({
  title: text(120, 2),
  summary: text(300, 5),
  description: text(20000).default(""),
  techStack: z.array(text(40, 1)).max(30).default([]),
  githubUrl: optionalUrl.default(""),
  liveUrl: optionalUrl.default(""),
  category: text(40).default(""),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
});

async function categoryId(client, name) {
  if (!name) return null;
  const slug = slugify(name);
  if (!slug) throw new HttpError(400, "Please fix the highlighted fields.", { category: "Use letters or numbers" });
  const { rows } = await client.query(
    "INSERT INTO categories (name, slug) VALUES ($1, $2) ON CONFLICT (slug) DO UPDATE SET name = categories.name RETURNING id",
    [name, slug]
  );
  return rows[0].id;
}

const pruneCategories = (client) => client.query("DELETE FROM categories c WHERE NOT EXISTS (SELECT 1 FROM projects p WHERE p.category_id = c.id)");

async function fetchOne(client, projectId) {
  const { rows } = await client.query(`${BASE_SELECT} WHERE p.id = $1`, [projectId]);
  return rows[0] ? mapProject(rows[0]) : null;
}

router.post("/projects", requireAuth, async (req, res) => {
  const data = parse(projectSchema, req.body);
  const created = await tx(async (c) => {
    const slug = await uniqueSlug(c, data.title);
    const catId = await categoryId(c, data.category);
    const { rows } = await c.query(
      `INSERT INTO projects (slug, title, summary, description, tech_stack, github_url, live_url, featured, published, author_id, category_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [slug, data.title, data.summary, data.description, data.techStack, data.githubUrl || null, data.liveUrl || null, data.featured, data.published, req.user.id, catId]
    );
    return fetchOne(c, rows[0].id);
  });
  res.status(201).json(created);
});

router.put("/projects/:id", requireAuth, async (req, res) => {
  const projectId = parse(id, req.params.id);
  const data = parse(projectSchema, req.body);
  const updated = await tx(async (c) => {
    const exists = await c.query("SELECT id FROM projects WHERE id = $1 FOR UPDATE", [projectId]);
    if (!exists.rows.length) throw notFound("Project");
    const catId = await categoryId(c, data.category);
    await c.query(
      `UPDATE projects SET title=$1, summary=$2, description=$3, tech_stack=$4, github_url=$5, live_url=$6,
         featured=$7, published=$8, category_id=$9, updated_at=now() WHERE id=$10`,
      [data.title, data.summary, data.description, data.techStack, data.githubUrl || null, data.liveUrl || null, data.featured, data.published, catId, projectId]
    );
    await pruneCategories(c);
    return fetchOne(c, projectId);
  });
  res.json(updated);
});

router.delete("/projects/:id", requireAuth, async (req, res) => {
  const projectId = parse(id, req.params.id);
  await tx(async (c) => {
    const r = await c.query("DELETE FROM projects WHERE id = $1", [projectId]);
    if (!r.rowCount) throw notFound("Project");
    await pruneCategories(c);
  });
  res.status(204).end();
});

module.exports = router;
