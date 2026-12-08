import { api } from "./api.js";
import { h, $ } from "./ui.js";

export const profilePromise = api("/profile").catch(() => null);

export function socialLinks(p) {
  const out = [];
  if (p.github) out.push(["GitHub", p.github]);
  if (p.linkedin) out.push(["LinkedIn", p.linkedin]);
  if (p.instagram) out.push(["Instagram", p.instagram]);
  if (p.youtube) out.push(["YouTube", p.youtube]);
  if (p.email) out.push(["Email", `mailto:${p.email}`]);
  return out;
}

export async function initSite() {
  const here = location.pathname.replace(/\/$/, "").split("/")[1] || "";
  const section = here === "projects" || here === "project" ? "projects" : here;
  document.querySelectorAll(".nav a").forEach((a) => {
    const target = a.getAttribute("href").replace(/^\//, "");
    if (target === section) a.setAttribute("aria-current", "page");
  });
  const p = await profilePromise;
  if (!p) return null;
  const brand = $(".brand");
  if (brand) brand.textContent = p.name;
  const copy = $("#footer-copy");
  if (copy) copy.textContent = `© ${new Date().getFullYear()} ${p.name}`;
  const links = $("#footer-links");
  if (links) {
    socialLinks(p).forEach(([label, href]) => links.append(h("a", { href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener noreferrer", text: label })));
    links.append(h("a", { href: "/login", text: "Admin" }));
  }
  return p;
}
