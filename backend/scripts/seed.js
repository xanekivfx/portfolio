// Optional: adds three sample projects so you can see the site filled in. Run: npm run seed
const { query, migrate, pool } = require("../src/db");
const { ensureAdmin } = require("../src/bootstrap");

const samples = [
  ["Portfolio Website", "Full-stack portfolio with an admin dashboard, media uploads and embeds.", "Web", ["Node.js", "Express", "PostgreSQL", "JavaScript"], true],
  ["Task Tracker", "Collaborative to-do app with authentication and CRUD operations.", "Web", ["React", "Node.js", "MongoDB"], false],
  ["Inventory System", "Course project: relational design, reports and role-based access.", "Database", ["PostgreSQL", "Python"], false],
];

(async () => {
  await migrate();
  await ensureAdmin();
  const user = (await query("SELECT id FROM users ORDER BY id LIMIT 1")).rows[0];
  if (!user) throw new Error("Create the admin first (set ADMIN_EMAIL and ADMIN_PASSWORD).");
  for (const [title, summary, category, tech, featured] of samples) {
    const slug = title.toLowerCase().replace(/\s+/g, "-");
    const cat = (await query("INSERT INTO categories (name, slug) VALUES ($1,$2) ON CONFLICT (slug) DO UPDATE SET name = categories.name RETURNING id", [category, category.toLowerCase()])).rows[0];
    await query(
      "INSERT INTO projects (slug,title,summary,description,tech_stack,featured,author_id,category_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (slug) DO NOTHING",
      [slug, title, summary, `${summary}\n\nEdit this description from the admin dashboard.`, tech, featured, user.id, cat.id]
    );
  }
  console.log("Sample projects added.");
})().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => pool.end());
