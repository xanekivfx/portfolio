// Integration tests: they run the real app against a real PostgreSQL database.
// Usage:  DATABASE_URL=postgresql://user@localhost:5432/portfolio_test npm test
// WARNING: this wipes the tables in the database it points to. Use a separate test database.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.ADMIN_EMAIL = "admin@test.dev";
process.env.ADMIN_PASSWORD = "correct-horse-battery";
process.env.ADMIN_NAME = "Test Admin";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const app = require("../src/app");
const { pool, migrate, query } = require("../src/db");
const { ensureAdmin } = require("../src/bootstrap");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), Buffer.alloc(300, 7)]);

let server, base, cookie, token;
let projectId, slug, imageId, videoId, fileId;

const api = (path, { method = "GET", body, headers = {}, auth = true, form, raw } = {}) => {
  const h = { ...headers };
  if (auth && cookie) h.cookie = cookie;
  let payload = form;
  if (body !== undefined) { h["content-type"] = "application/json"; payload = JSON.stringify(body); }
  return fetch(base + path, { method, headers: h, body: payload, redirect: "manual" }).then(async (res) => {
    if (raw) return res;
    const ct = res.headers.get("content-type") || "";
    res.data = ct.includes("json") ? await res.json() : null;
    return res;
  });
};
const upload = (path, files) => {
  const form = new FormData();
  for (const [name, buf, type] of files) form.append("files", new Blob([buf], { type }), name);
  return api(path, { method: "POST", form });
};

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  assert.equal(await ensureAdmin(), true);
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await pool.end(); });

test("database migration is idempotent", async () => {
  assert.deepEqual(await migrate(), []);
});

test("health check", async () => {
  const r = await api("/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test("security headers are set", async () => {
  const r = await api("/api/health");
  assert.match(r.headers.get("content-security-policy"), /frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
});

test("auth: protected routes reject anonymous users", async () => {
  for (const [method, path] of [["POST", "/api/projects"], ["PUT", "/api/projects/1"], ["DELETE", "/api/projects/1"], ["GET", "/api/messages"], ["GET", "/api/admin/projects"], ["PUT", "/api/profile"], ["POST", "/api/projects/1/media"], ["GET", "/api/auth/me"]]) {
    const r = await api(path, { method, auth: false, body: method === "GET" ? undefined : {} });
    assert.equal(r.status, 401, `${method} ${path}`);
  }
});

test("auth: wrong password and unknown user get the same error", async () => {
  const a = await api("/api/auth/login", { method: "POST", body: { email: "admin@test.dev", password: "nope-nope" } });
  const b = await api("/api/auth/login", { method: "POST", body: { email: "ghost@test.dev", password: "nope-nope" } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.data.error, b.data.error);
});

test("auth: login validates input", async () => {
  const r = await api("/api/auth/login", { method: "POST", body: { email: "not-an-email", password: "" } });
  assert.equal(r.status, 400);
  assert.ok(r.data.fields.email);
});

test("auth: login sets an httpOnly cookie and returns a JWT", async () => {
  const r = await api("/api/auth/login", { method: "POST", body: { email: "ADMIN@test.dev", password: "correct-horse-battery" } });
  assert.equal(r.status, 200);
  const set = r.headers.get("set-cookie");
  assert.match(set, /token=/);
  assert.match(set, /HttpOnly/i);
  assert.match(set, /SameSite=Lax/i);
  cookie = set.split(";")[0];
  token = r.data.token;
  assert.ok(token.split(".").length === 3);
});

test("auth: /me works with the cookie and with a Bearer token", async () => {
  assert.equal((await api("/api/auth/me")).data.user.email, "admin@test.dev");
  const r = await api("/api/auth/me", { auth: false, headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.status, 200);
  const bad = await api("/api/auth/me", { auth: false, headers: { authorization: "Bearer garbage" } });
  assert.equal(bad.status, 401);
});

test("projects: create validates required fields", async () => {
  const r = await api("/api/projects", { method: "POST", body: { title: "x", summary: "", githubUrl: "javascript:alert(1)" } });
  assert.equal(r.status, 400);
  assert.ok(r.data.fields.title && r.data.fields.summary && r.data.fields.githubUrl);
});

test("projects: create (CRUD - Create)", async () => {
  const r = await api("/api/projects", {
    method: "POST",
    body: { title: "Café Órdenes App", summary: "Order management for a small coffee shop.", description: "Long text\n\nwith paragraphs", techStack: ["Node.js", "PostgreSQL"], githubUrl: "https://github.com/me/cafe", category: "Web Apps", featured: true, published: true },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.slug, "cafe-ordenes-app");
  assert.equal(r.data.category, "Web Apps");
  assert.deepEqual(r.data.techStack, ["Node.js", "PostgreSQL"]);
  projectId = r.data.id;
  slug = r.data.slug;
});

test("projects: duplicate titles get unique slugs", async () => {
  const r = await api("/api/projects", { method: "POST", body: { title: "Café Órdenes App", summary: "Second one with the same title.", published: false } });
  assert.equal(r.data.slug, "cafe-ordenes-app-2");
  const del = await api(`/api/projects/${r.data.id}`, { method: "DELETE" });
  assert.equal(del.status, 204);
});

test("projects: public list and detail (CRUD - Read)", async () => {
  const list = await api("/api/projects", { auth: false });
  assert.equal(list.data.length, 1);
  const one = await api(`/api/projects/${slug}`, { auth: false });
  assert.equal(one.status, 200);
  assert.deepEqual(one.data.media, []);
  assert.equal((await api("/api/projects/does-not-exist", { auth: false })).status, 404);
});

test("projects: search, category filter and categories endpoint", async () => {
  assert.equal((await api("/api/projects?q=coffee", { auth: false })).data.length, 1);
  assert.equal((await api("/api/projects?q=zzzz", { auth: false })).data.length, 0);
  assert.equal((await api("/api/projects?category=web-apps", { auth: false })).data.length, 1);
  assert.equal((await api("/api/projects?category=nope", { auth: false })).data.length, 0);
  assert.equal((await api("/api/projects?q=100%25_", { auth: false })).data.length, 0);
  assert.deepEqual((await api("/api/categories", { auth: false })).data, [{ name: "Web Apps", slug: "web-apps", count: 1 }]);
});

test("projects: update (CRUD - Update) and draft visibility", async () => {
  const r = await api(`/api/projects/${projectId}`, {
    method: "PUT",
    body: { title: "Cafe Orders App", summary: "Updated summary text.", techStack: ["Node.js"], category: "Tools", featured: false, published: false },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.slug, "cafe-ordenes-app", "slug stays stable so links do not break");
  assert.equal(r.data.published, false);
  assert.equal((await api("/api/projects", { auth: false })).data.length, 0);
  assert.equal((await api(`/api/projects/${slug}`, { auth: false })).status, 404);
  assert.equal((await api(`/api/projects/${slug}`)).status, 200, "admin can preview drafts");
  assert.equal((await api("/api/admin/projects")).data.length, 1);
  assert.deepEqual((await api("/api/categories", { auth: false })).data, []);
  assert.equal((await query("SELECT count(*) FROM categories WHERE name = 'Web Apps'")).rows[0].count, "0", "unused categories are removed");
  assert.equal((await api("/api/projects/9999", { method: "PUT", body: { title: "Nothing here", summary: "Does not exist at all." } })).status, 404);
  await api(`/api/projects/${projectId}`, { method: "PUT", body: { title: "Cafe Orders App", summary: "Updated summary text.", published: true } });
});

test("media: upload image, video and code file", async () => {
  const r = await upload(`/api/projects/${projectId}/media`, [
    ["shot.png", PNG, "image/png"],
    ["demo.mp4", MP4, "video/mp4"],
    ["main.py", Buffer.from("print('hola')\n<script>alert(1)</script>\n"), "text/x-python"],
  ]);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.deepEqual(r.data.map((m) => m.kind), ["IMAGE", "VIDEO", "FILE"]);
  [imageId, videoId, fileId] = r.data.map((m) => m.id);
});

test("media: rejects disallowed types, disguised files and empty uploads", async () => {
  const exe = await upload(`/api/projects/${projectId}/media`, [["virus.exe", Buffer.alloc(50, 1), "application/octet-stream"]]);
  assert.equal(exe.status, 400);
  const svg = await upload(`/api/projects/${projectId}/media`, [["x.svg", Buffer.from("<svg onload=alert(1)></svg>"), "image/svg+xml"]]);
  assert.equal(svg.status, 400);
  const fake = await upload(`/api/projects/${projectId}/media`, [["fake.png", Buffer.from("this is just text, not a png at all"), "image/png"]]);
  assert.equal(fake.status, 400);
  assert.match(fake.data.error, /does not look like/);
  const none = await api(`/api/projects/${projectId}/media`, { method: "POST", form: new FormData() });
  assert.equal(none.status, 400);
  assert.equal((await upload("/api/projects/9999/media", [["a.png", PNG, "image/png"]])).status, 404);
  assert.equal((await upload(`/api/projects/${projectId}/media`, [["a.png", PNG, "image/png"]]).then((r) => { r.headers; return r; })).status, 201);
  const { rows } = await query("SELECT id FROM media WHERE project_id = $1 ORDER BY id DESC LIMIT 1", [projectId]);
  await api(`/api/media/${rows[0].id}`, { method: "DELETE" });
});

test("media: files are served with safe headers", async () => {
  const img = await api(`/api/media/${imageId}`, { auth: false, raw: true });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
  const code = await api(`/api/media/${fileId}`, { auth: false, raw: true });
  assert.match(code.headers.get("content-type"), /^text\/plain/);
  assert.match(code.headers.get("content-disposition"), /^inline/);
  assert.equal(code.headers.get("x-content-type-options"), "nosniff");
  const dl = await api(`/api/media/${fileId}?download=1`, { auth: false, raw: true });
  assert.match(dl.headers.get("content-disposition"), /^attachment/);
  assert.equal((await api("/api/media/999999", { auth: false })).status, 404);
});

test("media: video supports Range requests", async () => {
  const r = await api(`/api/media/${videoId}`, { auth: false, raw: true, headers: { range: "bytes=10-19" } });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get("content-range"), `bytes 10-19/${MP4.length}`);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), MP4.subarray(10, 20));
  const bad = await api(`/api/media/${videoId}`, { auth: false, raw: true, headers: { range: "bytes=99999-" } });
  assert.equal(bad.status, 416);
});

test("media: appears on the project and becomes its cover", async () => {
  const p = (await api(`/api/projects/${slug}`, { auth: false })).data;
  assert.equal(p.media.length, 3);
  assert.equal(p.cover, `/api/media/${imageId}`);
  assert.equal(p.media.find((m) => m.kind === "FILE").filename, "main.py");
});

test("media: caption update and set-as-cover", async () => {
  const second = (await upload(`/api/projects/${projectId}/media`, [["second.png", PNG, "image/png"]])).data[0];
  const r = await api(`/api/media/${second.id}`, { method: "PATCH", body: { caption: "Second shot", cover: true } });
  assert.equal(r.status, 200);
  assert.equal(r.data.caption, "Second shot");
  assert.equal((await api(`/api/projects/${slug}`, { auth: false })).data.cover, `/api/media/${second.id}`);
  assert.equal((await api(`/api/media/${second.id}`, { method: "DELETE" })).status, 204);
  assert.equal((await api(`/api/media/${second.id}`, { method: "DELETE" })).status, 404);
});

test("embeds: YouTube, Instagram and plain links", async () => {
  const yt = await api(`/api/projects/${projectId}/embeds`, { method: "POST", body: { url: "https://youtu.be/dQw4w9WgXcQ?t=5", caption: "Demo" } });
  assert.equal(yt.status, 201);
  assert.equal(yt.data.embedUrl, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(yt.data.thumbnail, "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  const ig = await api(`/api/projects/${projectId}/embeds`, { method: "POST", body: { url: "https://www.instagram.com/reel/C1abcDEF_-x/?igsh=zzz" } });
  assert.equal(ig.data.embedUrl, "https://www.instagram.com/reel/C1abcDEF_-x/embed");
  const prof = await api(`/api/projects/${projectId}/embeds`, { method: "POST", body: { url: "https://instagram.com/some.user" } });
  assert.equal(prof.data.embedUrl, "https://www.instagram.com/some.user/embed");
  const link = await api(`/api/projects/${projectId}/embeds`, { method: "POST", body: { url: "https://example.com/article" } });
  assert.equal(link.data.provider, "link");
  assert.equal(link.data.embedUrl, null);
  for (const url of ["javascript:alert(1)", "not a url", "https://instagram.com/explore"]) {
    assert.equal((await api(`/api/projects/${projectId}/embeds`, { method: "POST", body: { url } })).status, 400, url);
  }
  const p = (await api(`/api/projects/${slug}`, { auth: false })).data;
  assert.equal(p.media.filter((m) => m.kind === "EMBED").length, 4);
});

test("contact: validation, honeypot and storage", async () => {
  const bad = await api("/api/contact", { method: "POST", auth: false, body: { name: "A", email: "nope", body: "short" } });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.fields.name && bad.data.fields.email && bad.data.fields.body);
  const bot = await api("/api/contact", { method: "POST", auth: false, body: { name: "Spam Bot", email: "bot@spam.dev", body: "Buy my stuff right now please", website: "http://spam" } });
  assert.equal(bot.status, 201);
  const ok = await api("/api/contact", { method: "POST", auth: false, body: { name: "Recruiter Rita", email: "RITA@corp.com", subject: "Hello", body: "We loved your portfolio, let's talk." } });
  assert.equal(ok.status, 201);
  const inbox = (await api("/api/messages")).data;
  assert.equal(inbox.messages.length, 1, "honeypot message was not stored");
  assert.equal(inbox.unread, 1);
  assert.equal(inbox.messages[0].email, "rita@corp.com");
});

test("messages: mark read and delete", async () => {
  const id = (await api("/api/messages")).data.messages[0].id;
  assert.equal((await api(`/api/messages/${id}`, { method: "PATCH", body: { read: true } })).data.read, true);
  assert.equal((await api("/api/messages")).data.unread, 0);
  assert.equal((await api(`/api/messages/${id}`, { method: "DELETE" })).status, 204);
  assert.equal((await api(`/api/messages/${id}`, { method: "DELETE" })).status, 404);
});

test("profile: public read, update, validation, avatar", async () => {
  const before = (await api("/api/profile", { auth: false })).data;
  assert.equal(before.name, "Test Admin");
  const bad = await api("/api/profile", { method: "PUT", body: { name: "", email: "bad", github: "ftp://x" } });
  assert.equal(bad.status, 400);
  const r = await api("/api/profile", { method: "PUT", body: { name: "Ricardo Pérez", headline: "Full-Stack Developer", bio: "Hi!", email: "me@site.dev", github: "https://github.com/me", skills: ["JavaScript", "SQL"] } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.skills, ["JavaScript", "SQL"]);
  const form = new FormData();
  form.append("avatar", new Blob([PNG], { type: "image/png" }), "me.png");
  const av = await api("/api/profile/avatar", { method: "POST", form });
  assert.equal(av.status, 201);
  assert.match(av.data.avatar, /^\/api\/media\/\d+$/);
  const pic = await api(av.data.avatar, { auth: false, raw: true });
  assert.equal(pic.status, 200);
  const form2 = new FormData();
  form2.append("avatar", new Blob([MP4], { type: "video/mp4" }), "clip.mp4");
  assert.equal((await api("/api/profile/avatar", { method: "POST", form: form2 })).status, 400);
  assert.equal((await api("/api/profile/avatar", { method: "DELETE" })).data.avatar, null);
});

test("auth: change password", async () => {
  const wrong = await api("/api/auth/change-password", { method: "POST", body: { currentPassword: "bad", newPassword: "another-long-one" } });
  assert.equal(wrong.status, 400);
  const short = await api("/api/auth/change-password", { method: "POST", body: { currentPassword: "correct-horse-battery", newPassword: "short" } });
  assert.equal(short.status, 400);
  assert.equal((await api("/api/auth/change-password", { method: "POST", body: { currentPassword: "correct-horse-battery", newPassword: "another-long-one" } })).status, 200);
  assert.equal((await api("/api/auth/login", { method: "POST", auth: false, body: { email: "admin@test.dev", password: "another-long-one" } })).status, 200);
  assert.equal((await api("/api/auth/login", { method: "POST", auth: false, body: { email: "admin@test.dev", password: "correct-horse-battery" } })).status, 401);
});

test("auth: logout clears the cookie", async () => {
  const r = await api("/api/auth/logout", { method: "POST" });
  assert.match(r.headers.get("set-cookie"), /token=;/);
});

test("errors: bad JSON, bad ids, unknown API route", async () => {
  const badJson = await fetch(`${base}/api/contact`, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
  assert.equal(badJson.status, 400);
  assert.equal((await api("/api/projects/abc", { method: "DELETE" })).status, 400);
  assert.equal((await api("/api/nope", { auth: false })).status, 404);
});

test("projects: delete cascades to media (CRUD - Delete)", async () => {
  assert.equal((await api(`/api/projects/${projectId}`, { method: "DELETE" })).status, 204);
  assert.equal((await api(`/api/projects/${slug}`, { auth: false })).status, 404);
  assert.equal((await query("SELECT count(*) FROM media WHERE project_id = $1", [projectId])).rows[0].count, "0");
  assert.equal((await query("SELECT count(*) FROM media_data")).rows[0].count, "0");
});
