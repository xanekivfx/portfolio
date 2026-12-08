import { api } from "./api.js";
import { h, $, fmtDate, fmtSize } from "./ui.js";
import { initSite } from "./site.js";

initSite();
const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean)[1] || "");
const root = $("#project");

let dialog;
function lightbox(src, alt) {
  if (!dialog) {
    dialog = h("dialog", { class: "lightbox", "aria-label": "Image viewer" });
    dialog.addEventListener("click", () => dialog.close());
    document.body.append(dialog);
  }
  dialog.replaceChildren(h("img", { src, alt }));
  dialog.showModal();
}

function section(title, content) {
  return h("section", { class: "section section-tight" }, h("h2", { class: "section-title", text: title }), content);
}

function renderEmbed(m) {
  if (m.provider === "link") {
    return h("a", { class: "link-card", href: m.url, target: "_blank", rel: "noopener noreferrer" }, h("span", { text: "🔗" }), h("div", {}, h("strong", { text: m.caption || new URL(m.url).hostname }), h("div", { class: "muted text-sm", text: m.url })));
  }
  const isIg = m.provider === "instagram";
  const frame = h("iframe", {
    src: m.embedUrl,
    title: m.caption || (isIg ? "Instagram post" : "YouTube video"),
    loading: "lazy",
    allowfullscreen: true,
    referrerpolicy: "strict-origin-when-cross-origin",
    allow: "accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
  });
  return h(
    "figure",
    { class: "flush" },
    h("div", { class: `embed ${isIg ? "tall" : ""}` }, frame),
    h("figcaption", { class: "muted text-sm mt-1" }, m.caption ? `${m.caption} · ` : "", h("a", { href: m.url, target: "_blank", rel: "noopener noreferrer", text: isIg ? "Open on Instagram" : "Watch on YouTube" }))
  );
}

function renderFile(m) {
  const viewable = m.mimeType.startsWith("text/") && m.size <= 300 * 1024;
  const box = h("div", { class: "file" });
  const actions = h("div", { class: "file-actions" });
  if (viewable) {
    const btn = h("button", { class: "btn btn-ghost btn-sm", type: "button", text: "View code" });
    let pre = null;
    btn.addEventListener("click", async () => {
      if (pre) { pre.remove(); pre = null; btn.textContent = "View code"; return; }
      btn.disabled = true;
      try {
        const res = await fetch(m.url);
        pre = h("pre", { class: "code" }, h("code", { text: await res.text() }));
        box.append(pre);
        btn.textContent = "Hide code";
      } catch { btn.textContent = "Could not load"; }
      btn.disabled = false;
    });
    actions.append(btn);
  }
  actions.append(h("a", { class: "btn btn-ghost btn-sm", href: `${m.url}?download=1`, download: m.filename, text: "Download" }));
  box.prepend(h("div", { class: "file-row" }, h("span", { text: "📄" }), h("span", { class: "file-name", text: m.filename }), h("span", { class: "muted", text: fmtSize(m.size) }), actions));
  return box;
}

function render(p) {
  document.title = `${p.title} | Portfolio`;
  const links = [];
  if (p.githubUrl) links.push(h("a", { class: "btn btn-primary", href: p.githubUrl, target: "_blank", rel: "noopener noreferrer", text: "View on GitHub" }));
  if (p.liveUrl) links.push(h("a", { class: "btn btn-ghost", href: p.liveUrl, target: "_blank", rel: "noopener noreferrer", text: "Live demo ↗" }));

  const images = p.media.filter((m) => m.kind === "IMAGE");
  const videos = p.media.filter((m) => m.kind === "VIDEO");
  const embeds = p.media.filter((m) => m.kind === "EMBED");
  const files = p.media.filter((m) => m.kind === "FILE");

  const paras = (p.description || "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

  root.replaceChildren(
    h(
      "div",
      { class: "container" },
      h("a", { class: "crumb", href: "/projects", text: "← All projects" }),
      h(
        "header",
        { class: "project-head" },
        p.published ? null : h("div", { class: "alert alert-error", text: "Draft: only you can see this page." }),
        h("h1", { text: p.title }),
        h("p", { class: "lead", text: p.summary }),
        h("div", { class: "project-meta" }, p.category ? h("span", { class: "chip", text: p.category }) : null, h("span", { text: fmtDate(p.createdAt) })),
        h("div", { class: "chips chips-flush" }, p.techStack.map((t) => h("span", { class: "chip", text: t }))),
        h("div", { class: "hero-actions" }, links)
      ),
      paras.length ? section("About this project", h("div", { class: "prose" }, paras.map((t) => h("p", { text: t })))) : null,
      images.length || videos.length
        ? section(
            "Gallery",
            h(
              "div",
              { class: "gallery" },
              images.map((m) => h("figure", {}, h("img", { src: m.url, alt: m.caption || p.title, loading: "lazy", onclick: () => lightbox(m.url, m.caption || p.title) }), m.caption ? h("figcaption", { text: m.caption }) : null)),
              videos.map((m) => h("figure", {}, h("video", { controls: true, preload: "metadata", playsinline: true }, h("source", { src: m.url, type: m.mimeType })), m.caption ? h("figcaption", { text: m.caption }) : null))
            )
          )
        : null,
      embeds.length ? section("Videos & links", h("div", { class: "embeds" }, embeds.map(renderEmbed))) : null,
      files.length ? section("Source files", h("div", { class: "files" }, files.map(renderFile))) : null
    )
  );
}

(async () => {
  try {
    render(await api(`/projects/${encodeURIComponent(slug)}`));
  } catch (err) {
    document.title = "Project not found";
    root.replaceChildren(h("div", { class: "container not-found" }, h("h1", { text: err.status === 404 ? "Project not found" : "Could not load project" }), h("p", { class: "muted", text: err.status === 404 ? "It may have been moved or unpublished." : err.message }), h("a", { class: "btn btn-primary", href: "/projects", text: "Browse all projects" })));
  }
})();
