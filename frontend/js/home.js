import { api } from "./api.js";
import { h, $, projectCard, skeletons } from "./ui.js";
import { initSite } from "./site.js";

const grid = $("#featured");
skeletons(grid);

(async () => {
  const [profile, featured] = await Promise.all([initSite(), api("/projects?featured=true&limit=3").catch(() => [])]);

  if (profile) {
    document.title = `${profile.name} | Portfolio`;
    $("#hero-title").textContent = `Hi, I'm ${profile.name.split(" ")[0]}.`;
    $("#hero-eyebrow").textContent = profile.headline || "Portfolio";
    const lead = (profile.bio || "").split(/\n\s*\n/)[0].trim();
    $("#hero-lead").textContent = lead.length > 260 ? lead.slice(0, 257) + "…" : lead || "Welcome to my portfolio. Browse my projects below.";
    const av = $("#hero-avatar");
    if (profile.avatar) av.replaceWith(h("img", { id: "hero-avatar", class: "avatar", src: profile.avatar, alt: `Portrait of ${profile.name}` }));
    else av.textContent = profile.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    if (profile.skills.length) {
      $("#skills-list").replaceChildren(...profile.skills.map((s) => h("span", { class: "chip chip-lg", text: s })));
      $("#skills-section").hidden = false;
    }
  }

  let projects = featured;
  let heading = "Featured projects";
  if (!projects.length) {
    projects = await api("/projects?limit=3").catch(() => []);
    heading = "Latest projects";
  }
  $("#featured-title").textContent = heading;
  if (!projects.length) {
    grid.replaceChildren(h("div", { class: "empty" }, h("strong", { text: "Projects are on the way." }), h("p", { class: "muted", text: "Check back soon." })));
  } else {
    grid.replaceChildren(...projects.map(projectCard));
  }
})();
