import { api } from "./api.js";
import { h, $, projectCard, skeletons, emptyState } from "./ui.js";
import { initSite } from "./site.js";

initSite();
const grid = $("#grid");
const search = $("#search");
const pills = $("#pills");
const params = new URLSearchParams(location.search);
let category = params.get("category") || "";
search.value = params.get("q") || "";
let timer;
let requestId = 0;

function renderPills(categories) {
  pills.replaceChildren(
    ...[{ name: "All", slug: "" }, ...categories].map((c) =>
      h("button", { type: "button", class: "pill", "aria-pressed": String(c.slug === category), text: c.name, onclick: () => { category = c.slug; renderPills(categories); load(); } })
    )
  );
  pills.hidden = categories.length === 0;
}

async function load() {
  const id = ++requestId;
  const q = search.value.trim();
  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (category) qs.set("category", category);
  history.replaceState(null, "", qs.toString() ? `?${qs}` : location.pathname);
  skeletons(grid);
  try {
    const projects = await api(`/projects?${qs}`);
    if (id !== requestId) return;
    $("#count").textContent = `${projects.length} project${projects.length === 1 ? "" : "s"}`;
    grid.replaceChildren(...(projects.length ? projects.map(projectCard) : [emptyState("No projects found", q || category ? "Try a different search or category." : "Nothing has been published yet.")]));
  } catch (err) {
    if (id === requestId) grid.replaceChildren(emptyState("Could not load projects", err.message));
  }
}

search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 250); });
api("/categories").then(renderPills).catch(() => { pills.hidden = true; });
load();
