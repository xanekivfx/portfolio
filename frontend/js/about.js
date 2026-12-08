import { h, $ } from "./ui.js";
import { initSite, socialLinks } from "./site.js";

(async () => {
  const p = await initSite();
  if (!p) { $("#about-body").textContent = "Profile unavailable right now."; return; }
  document.title = `About | ${p.name}`;
  $("#about-name").textContent = p.name;
  $("#about-headline").textContent = [p.headline, p.location].filter(Boolean).join(" · ");
  const paras = (p.bio || "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  $("#about-body").replaceChildren(...(paras.length ? paras.map((t) => h("p", { text: t })) : [h("p", { class: "muted", text: "Bio coming soon." })]));
  const av = $("#about-avatar");
  if (p.avatar) av.replaceWith(h("img", { id: "about-avatar", class: "avatar", src: p.avatar, alt: `Portrait of ${p.name}` }));
  else av.textContent = p.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  $("#about-links").replaceChildren(...socialLinks(p).map(([label, href]) => h("a", { href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener noreferrer", text: label })));
  if (p.skills.length) {
    $("#about-skills").replaceChildren(...p.skills.map((s) => h("span", { class: "chip chip-lg", text: s })));
    $("#skills-section").hidden = false;
  }
})();
