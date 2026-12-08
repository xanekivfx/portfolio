import { api, upload, ApiError } from "./api.js";
import { h, $, fmtDate, fmtSize, toast, clearErrors, showErrors } from "./ui.js";

const app = $("#app");
const tabsEl = $("#tabs");
const state = { tab: "projects", unread: 0 };
const MAX_MB = 25;

const field = (label, control, hint) =>
  h("div", { class: "field" }, h("label", { for: control.id, text: label }), control, hint ? h("span", { class: "hint", text: hint }) : null, h("span", { class: "error", role: "alert" }));
const text = (name, value = "", attrs = {}) => h("input", { type: "text", id: `f-${name}`, name, value, ...attrs });
const area = (name, value = "", rows = 5) => h("textarea", { id: `f-${name}`, name, rows }, value);
const check = (name, label, on) => h("label", { class: "check" }, h("input", { type: "checkbox", name, checked: on }), label);

function fail(err) {
  if (err instanceof ApiError && err.status === 401) { location.href = "/login"; return; }
  toast(err.message || "Something went wrong.", "error");
}

async function guard(fn) {
  try { return await fn(); } catch (err) { fail(err); }
}

/* ---------- Tabs ---------- */
function renderTabs() {
  const tab = (id, label, badge) =>
    h("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(state.tab === id), onclick: () => go(id) }, label, badge ? h("span", { class: "badge", text: badge }) : null);
  tabsEl.replaceChildren(tab("projects", "Projects"), tab("messages", "Messages", state.unread || ""), tab("profile", "Profile"));
}

function go(tab) {
  state.tab = tab;
  renderTabs();
  ({ projects: showProjects, messages: showMessages, profile: showProfile })[tab]();
}

/* ---------- Projects list ---------- */
async function showProjects() {
  app.replaceChildren(h("p", { class: "muted", text: "Loading…" }));
  const projects = await guard(() => api("/admin/projects"));
  if (!projects) return;
  const list = h("div", { class: "list" });
  if (!projects.length) list.append(h("div", { class: "empty" }, h("strong", { text: "No projects yet" }), h("p", { class: "muted", text: "Create your first project to get started." })));
  for (const p of projects) {
    list.append(
      h(
        "div",
        { class: "item" },
        p.cover ? h("img", { class: "thumb", src: p.cover, alt: "" }) : h("div", { class: "thumb", text: p.title.charAt(0).toUpperCase() }),
        h(
          "div",
          { class: "item-main" },
          h("div", { class: "item-title", text: p.title }),
          h("div", { class: "item-sub" }, h("span", { class: `badge ${p.published ? "badge-ok" : "badge-soft"}`, text: p.published ? "Published" : "Draft" }), p.featured ? h("span", { text: "★ Featured" }) : null, p.category ? h("span", { text: p.category }) : null, h("span", { text: `${p.mediaCount} media` }))
        ),
        h(
          "div",
          { class: "item-actions" },
          h("a", { class: "btn btn-ghost btn-sm", href: `/projects/${p.slug}`, target: "_blank", rel: "noopener", text: "View" }),
          h("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Edit", onclick: () => openEditor(p) }),
          h("button", {
            class: "btn btn-danger btn-sm",
            type: "button",
            text: "Delete",
            onclick: () => guard(async () => {
              if (!confirm(`Delete "${p.title}"? This also removes its photos, videos and files.`)) return;
              await api(`/projects/${p.id}`, { method: "DELETE" });
              toast("Project deleted");
              showProjects();
            }),
          })
        )
      )
    );
  }
  app.replaceChildren(
    h("div", { class: "admin-title" }, h("h1", { text: "Projects" }), h("button", { class: "btn btn-primary", type: "button", text: "+ New project", onclick: () => openEditor(null) })),
    list
  );
}

/* ---------- Project editor ---------- */
async function openEditor(summary) {
  let project = null;
  if (summary) {
    project = await guard(() => api(`/projects/${encodeURIComponent(summary.slug)}`));
    if (!project) return;
  }
  const categories = await api("/categories").catch(() => []);
  const p = project || { title: "", summary: "", description: "", techStack: [], githubUrl: "", liveUrl: "", category: "", featured: false, published: true, media: [] };

  const form = h(
    "form",
    { class: "panel stack", novalidate: true },
    field("Title", text("title", p.title, { maxlength: 120, required: true })),
    field("Short summary", text("summary", p.summary, { maxlength: 300 }), "One or two sentences shown on project cards."),
    field("Description", area("description", p.description, 8), "Separate paragraphs with a blank line."),
    h("div", { class: "row" }, field("Technologies", text("techStack", p.techStack.join(", ")), "Comma-separated, e.g. Node.js, PostgreSQL"), field("Category", text("category", p.category || "", { list: "cats", maxlength: 40 }), "Used for the filter on the projects page.")),
    h("datalist", { id: "cats" }, categories.map((c) => h("option", { value: c.name }))),
    h("div", { class: "row" }, field("GitHub URL", text("githubUrl", p.githubUrl, { inputmode: "url", placeholder: "https://github.com/you/repo" })), field("Live demo URL", text("liveUrl", p.liveUrl, { inputmode: "url", placeholder: "https://" }))),
    h("div", { class: "row-flags" }, check("featured", "Featured on the home page", p.featured), check("published", "Published (visible to everyone)", p.published)),
    h("div", { class: "btn-row" }, h("button", { class: "btn btn-primary", type: "submit", text: project ? "Save changes" : "Create project" }), h("button", { class: "btn btn-ghost", type: "button", text: "Back to projects", onclick: () => showProjects() }))
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(form);
    const f = form.elements;
    const body = {
      title: f.title.value, summary: f.summary.value, description: f.description.value,
      techStack: f.techStack.value.split(",").map((s) => s.trim()).filter(Boolean),
      githubUrl: f.githubUrl.value, liveUrl: f.liveUrl.value, category: f.category.value,
      featured: f.featured.checked, published: f.published.checked,
    };
    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    try {
      const saved = project ? await api(`/projects/${project.id}`, { method: "PUT", body }) : await api("/projects", { method: "POST", body });
      toast(project ? "Changes saved" : "Project created. Now add photos, videos or links.");
      if (!project) return openEditor(saved);
      project.title = saved.title;
    } catch (err) {
      if (!(err instanceof ApiError && showErrors(form, err.fields))) fail(err);
      else toast(err.message, "error");
    } finally { btn.disabled = false; }
  });

  app.replaceChildren(
    h("div", { class: "admin-title" }, h("h1", { text: project ? "Edit project" : "New project" }), project ? h("a", { class: "btn btn-ghost btn-sm", href: `/projects/${project.slug}`, target: "_blank", rel: "noopener", text: "Preview ↗" }) : null),
    h("div", { class: "stack" }, form, project ? mediaManager(project) : h("div", { class: "panel muted", text: "Save the project first, then you can add photos, videos, code files and YouTube/Instagram links here." }))
  );
}

/* ---------- Media manager ---------- */
function mediaManager(project) {
  const box = h("div", { class: "panel stack" });
  const listEl = h("div", { class: "list" });

  async function refresh() {
    const fresh = await api(`/projects/${encodeURIComponent(project.slug)}`);
    project.media = fresh.media;
    renderList();
  }

  function renderList() {
    if (!project.media.length) return listEl.replaceChildren(h("p", { class: "muted mb-0", text: "Nothing attached yet. The first image becomes the project cover." }));
    listEl.replaceChildren(
      ...project.media.map((m) => {
        const label = m.kind === "FILE" || m.kind === "VIDEO" || m.kind === "IMAGE" ? `${m.filename} · ${fmtSize(m.size)}` : m.url;
        const thumb = m.kind === "IMAGE" ? h("img", { class: "thumb", src: m.url, alt: "" }) : m.thumbnail ? h("img", { class: "thumb", src: m.thumbnail, alt: "" }) : h("div", { class: "thumb", text: m.kind === "VIDEO" ? "▶" : m.kind === "FILE" ? "{ }" : "🔗" });
        const caption = h("input", { type: "text", value: m.caption, placeholder: "Caption (optional)", maxlength: 200, "aria-label": "Caption" });
        caption.addEventListener("change", () => guard(async () => { await api(`/media/${m.id}`, { method: "PATCH", body: { caption: caption.value } }); m.caption = caption.value; toast("Caption saved"); }));
        return h(
          "div",
          { class: "media-row" },
          thumb,
          h("div", { class: "item-main" }, h("span", { class: "kind", text: m.provider ? (m.provider === "link" ? "LINK" : m.provider.toUpperCase()) : m.kind }), " ", h("span", { class: "item-sub", text: label })),
          caption,
          m.kind === "IMAGE" ? h("button", { class: "btn btn-ghost btn-sm", type: "button", text: "Make cover", onclick: () => guard(async () => { await api(`/media/${m.id}`, { method: "PATCH", body: { cover: true } }); await refresh(); toast("Cover updated"); }) }) : null,
          h("button", { class: "btn btn-danger btn-sm", type: "button", text: "Remove", onclick: () => guard(async () => { if (!confirm("Remove this item?")) return; await api(`/media/${m.id}`, { method: "DELETE" }); project.media = project.media.filter((x) => x.id !== m.id); renderList(); toast("Removed"); }) })
        );
      })
    );
  }

  const progress = h("div", { class: "progress", hidden: true }, h("span"));
  const input = h("input", { type: "file", multiple: true, class: "sr-only", id: "file-input", accept: "image/*,video/mp4,video/quicktime,video/webm,.zip,.pdf,.js,.ts,.py,.java,.c,.cpp,.cs,.go,.rs,.php,.html,.css,.sql,.sh,.json,.md,.txt,.ipynb,.kt,.swift,.rb" });
  const drop = h("label", { class: "dropzone", for: "file-input" }, h("strong", { text: "Drop files here or click to choose" }), h("div", { class: "hint", text: `Photos, videos (mp4, mov, webm), code files, zip, pdf. Up to ${MAX_MB} MB each.` }));

  async function send(files) {
    files = [...files];
    if (!files.length) return;
    const big = files.find((f) => f.size > MAX_MB * 1024 * 1024);
    if (big) return toast(`"${big.name}" is over ${MAX_MB} MB. For long videos, add a YouTube link instead.`, "error");
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    progress.hidden = false;
    progress.firstChild.style.width = "0%";
    try {
      const created = await upload(`/projects/${project.id}/media`, form, (r) => (progress.firstChild.style.width = `${Math.round(r * 100)}%`));
      project.media.push(...created);
      renderList();
      toast(`${created.length} file${created.length === 1 ? "" : "s"} uploaded`);
    } catch (err) { fail(err); } finally { progress.hidden = true; input.value = ""; }
  }
  input.addEventListener("change", () => send(input.files));
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => send(e.dataTransfer.files));

  const embedForm = h(
    "form",
    { class: "row items-end", novalidate: true },
    field("YouTube, Instagram or any link", text("url", "", { placeholder: "https://www.youtube.com/watch?v=…", inputmode: "url" })),
    h("div", { class: "field" }, h("label", { for: "f-caption", text: "Caption (optional)" }), text("caption", "", { maxlength: 200 }), h("span", { class: "error" }))
  );
  const addBtn = h("button", { class: "btn btn-primary justify-self-start", type: "submit", text: "Add link" });
  embedForm.append(addBtn);
  embedForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(embedForm);
    addBtn.disabled = true;
    try {
      const m = await api(`/projects/${project.id}/embeds`, { method: "POST", body: { url: embedForm.elements.url.value, caption: embedForm.elements.caption.value } });
      project.media.push(m);
      embedForm.reset();
      renderList();
      toast("Link added");
    } catch (err) {
      if (!(err instanceof ApiError && showErrors(embedForm, err.fields))) fail(err);
      else toast(err.message, "error");
    } finally { addBtn.disabled = false; }
  });

  renderList();
  box.append(h("h2", { class: "h-md", text: "Photos, videos & files" }), input, drop, progress, h("h3", { class: "h-sm mt-1", text: "Embed a video or link" }), embedForm, h("h3", { class: "h-sm", text: "Attached" }), listEl);
  return box;
}

/* ---------- Messages ---------- */
async function showMessages() {
  app.replaceChildren(h("p", { class: "muted", text: "Loading…" }));
  const data = await guard(() => api("/messages"));
  if (!data) return;
  state.unread = data.unread;
  renderTabs();
  const list = h("div", { class: "list" });
  if (!data.messages.length) list.append(h("div", { class: "empty" }, h("strong", { text: "Inbox is empty" }), h("p", { class: "muted", text: "Messages from your contact form will show up here." })));
  for (const m of data.messages) {
    const body = h("div", { class: "msg-body", hidden: true, text: m.body });
    const row = h("div", { class: `item wrap-item ${m.read ? "" : "unread"}` });
    const toggleRead = async (read) => { await api(`/messages/${m.id}`, { method: "PATCH", body: { read } }); showMessages(); };
    row.append(
      h("div", { class: "item-main clickable", onclick: () => guard(async () => { body.hidden = !body.hidden; if (!body.hidden && !m.read) { m.read = true; await api(`/messages/${m.id}`, { method: "PATCH", body: { read: true } }); row.classList.remove("unread"); state.unread = Math.max(0, state.unread - 1); renderTabs(); } }) },
        h("div", { class: "item-title", text: m.subject || "(no subject)" }),
        h("div", { class: "item-sub" }, h("span", { text: `${m.name} <${m.email}>` }), h("span", { text: fmtDate(m.createdAt) }))),
      h("div", { class: "item-actions" },
        h("a", { class: "btn btn-ghost btn-sm", href: `mailto:${m.email}?subject=${encodeURIComponent("Re: " + (m.subject || "your message"))}`, text: "Reply" }),
        h("button", { class: "btn btn-ghost btn-sm", type: "button", text: m.read ? "Mark unread" : "Mark read", onclick: () => guard(() => toggleRead(!m.read)) }),
        h("button", { class: "btn btn-danger btn-sm", type: "button", text: "Delete", onclick: () => guard(async () => { if (!confirm("Delete this message?")) return; await api(`/messages/${m.id}`, { method: "DELETE" }); showMessages(); }) })),
      h("div", { class: "basis-full" }, body)
    );
    list.append(row);
  }
  app.replaceChildren(h("div", { class: "admin-title" }, h("h1", { text: "Messages" })), list);
}

/* ---------- Profile ---------- */
async function showProfile() {
  const p = await guard(() => api("/profile"));
  if (!p) return;
  const form = h(
    "form",
    { class: "panel stack", novalidate: true },
    h("div", { class: "row" }, field("Name", text("name", p.name, { maxlength: 80 })), field("Headline", text("headline", p.headline, { maxlength: 120 }), "e.g. Full-Stack Developer")),
    field("Bio", area("bio", p.bio, 7), "Shown on the home and About pages. Blank line = new paragraph."),
    h("div", { class: "row" }, field("Location", text("location", p.location)), field("Public email", text("email", p.email, { inputmode: "email" }))),
    h("div", { class: "row" }, field("GitHub", text("github", p.github, { placeholder: "https://github.com/you" })), field("LinkedIn", text("linkedin", p.linkedin, { placeholder: "https://linkedin.com/in/you" }))),
    h("div", { class: "row" }, field("Instagram", text("instagram", p.instagram, { placeholder: "https://instagram.com/you" })), field("YouTube", text("youtube", p.youtube, { placeholder: "https://youtube.com/@you" }))),
    field("Skills", text("skills", p.skills.join(", ")), "Comma-separated, e.g. JavaScript, Node.js, SQL, React"),
    h("button", { class: "btn btn-primary self-start", type: "submit", text: "Save profile" })
  );
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(form);
    const f = form.elements;
    const body = { name: f.name.value, headline: f.headline.value, bio: f.bio.value, location: f.location.value, email: f.email.value, github: f.github.value, linkedin: f.linkedin.value, instagram: f.instagram.value, youtube: f.youtube.value, skills: f.skills.value.split(",").map((s) => s.trim()).filter(Boolean) };
    try { await api("/profile", { method: "PUT", body }); toast("Profile saved"); }
    catch (err) { if (!(err instanceof ApiError && showErrors(form, err.fields))) fail(err); else toast(err.message, "error"); }
  });

  const avatarImg = p.avatar ? h("img", { class: "thumb round", src: p.avatar, alt: "" }) : h("div", { class: "thumb round", text: p.name.charAt(0) });
  const pick = h("input", { type: "file", accept: "image/*", class: "sr-only", id: "avatar-input" });
  pick.addEventListener("change", () => guard(async () => {
    if (!pick.files[0]) return;
    const fd = new FormData();
    fd.append("avatar", pick.files[0]);
    await api("/profile/avatar", { method: "POST", form: fd });
    toast("Photo updated");
    showProfile();
  }));
  const photo = h("div", { class: "panel" }, h("h2", { class: "h-md", text: "Profile photo" }),
    h("div", { class: "avatar-row" }, avatarImg, pick,
      h("label", { class: "btn btn-ghost btn-sm", for: "avatar-input", text: "Upload photo" }),
      p.avatar ? h("button", { class: "btn btn-danger btn-sm", type: "button", text: "Remove", onclick: () => guard(async () => { await api("/profile/avatar", { method: "DELETE" }); showProfile(); }) }) : null));

  const pw = h("form", { class: "panel", novalidate: true },
    h("h2", { class: "h-md", text: "Change password" }),
    h("div", { class: "row" }, field("Current password", h("input", { type: "password", id: "f-currentPassword", name: "currentPassword", autocomplete: "current-password" })), field("New password", h("input", { type: "password", id: "f-newPassword", name: "newPassword", autocomplete: "new-password" }), "At least 8 characters")),
    h("button", { class: "btn btn-ghost", type: "submit", text: "Update password" }));
  pw.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors(pw);
    try { await api("/auth/change-password", { method: "POST", body: { currentPassword: pw.elements.currentPassword.value, newPassword: pw.elements.newPassword.value } }); pw.reset(); toast("Password updated"); }
    catch (err) { if (!(err instanceof ApiError && showErrors(pw, err.fields))) fail(err); }
  });

  app.replaceChildren(h("div", { class: "admin-title" }, h("h1", { text: "Profile" })), h("div", { class: "stack" }, photo, form, pw));
}

/* ---------- Boot ---------- */
$("#logout").addEventListener("click", async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); location.href = "/login"; });

(async () => {
  try { await api("/auth/me"); } catch { location.href = "/login"; return; }
  const inbox = await api("/messages").catch(() => null);
  if (inbox) state.unread = inbox.unread;
  go("projects");
})();
