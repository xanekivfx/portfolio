function slugify(input, max = 60) {
  const s = String(input || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return s;
}

async function uniqueSlug(client, base, ignoreId = null) {
  const root = slugify(base) || "project";
  let candidate = root;
  for (let n = 2; ; n++) {
    const { rows } = await client.query("SELECT id FROM projects WHERE slug = $1 AND ($2::int IS NULL OR id <> $2)", [candidate, ignoreId]);
    if (!rows.length) return candidate;
    candidate = `${root}-${n}`;
  }
}

module.exports = { slugify, uniqueSlug };
