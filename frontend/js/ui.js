// Tiny DOM helpers. Everything user-provided goes through textContent, never innerHTML.
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  const add = (c) => {
    if (Array.isArray(c)) return c.forEach(add);
    if (c === null || c === undefined || c === false) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  };
  children.forEach(add);
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const fmtDate = (iso) => new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" }).format(new Date(iso));
export const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

let toastBox;
export function toast(message, type = "ok") {
  if (!toastBox) {
    toastBox = h("div", { class: "toasts", role: "status", "aria-live": "polite" });
    document.body.append(toastBox);
  }
  const t = h("div", { class: `toast ${type === "error" ? "error" : ""}`, text: message });
  toastBox.append(t);
  setTimeout(() => t.remove(), 4200);
}

export function clearErrors(form) {
  $$(".field.invalid", form).forEach((f) => f.classList.remove("invalid"));
  $$(".error", form).forEach((e) => (e.textContent = ""));
}

export function showErrors(form, fields) {
  let first = null;
  for (const [name, msg] of Object.entries(fields || {})) {
    const input = form.elements[name];
    if (!input) continue;
    const field = input.closest(".field");
    if (!field) continue;
    field.classList.add("invalid");
    const err = $(".error", field);
    if (err) err.textContent = msg;
    first = first || input;
  }
  if (first) first.focus();
  return Boolean(first);
}

export function projectCard(p) {
  const cover = h("div", { class: "card-cover" }, p.cover ? h("img", { src: p.cover, alt: "", loading: "lazy" }) : h("span", { class: "ph", text: p.title.charAt(0).toUpperCase() }));
  return h(
    "a",
    { class: "card", href: `/projects/${encodeURIComponent(p.slug)}` },
    cover,
    h(
      "div",
      { class: "card-body" },
      h("div", { class: "card-meta" }, h("span", { text: p.category || "Project" }), p.featured ? h("span", { class: "star", title: "Featured", text: "★ Featured" }) : null),
      h("h3", { text: p.title }),
      h("p", { text: p.summary }),
      h("div", { class: "chips" }, p.techStack.slice(0, 5).map((t) => h("span", { class: "chip", text: t })))
    )
  );
}

export function skeletons(container, n = 3) {
  container.replaceChildren(...Array.from({ length: n }, () => h("div", { class: "skeleton" })));
}

export function emptyState(title, text) {
  return h("div", { class: "empty" }, h("strong", { text: title }), h("p", { class: "muted", text }));
}
