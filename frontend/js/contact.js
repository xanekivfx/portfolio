import { api, ApiError } from "./api.js";
import { $, clearErrors, showErrors } from "./ui.js";
import { initSite, socialLinks } from "./site.js";
import { h } from "./ui.js";

initSite().then((p) => {
  if (!p) return;
  $("#contact-links").replaceChildren(...socialLinks(p).map(([label, href]) => h("a", { href, target: href.startsWith("http") ? "_blank" : null, rel: "noopener noreferrer", text: label })));
});

const form = $("#contact-form");
const status = $("#form-status");
const submit = $("#submit");

function validate() {
  const errors = {};
  const v = (n) => form.elements[n].value.trim();
  if (v("name").length < 2) errors.name = "Please enter your name";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("email"))) errors.email = "Enter a valid email address";
  if (v("body").length < 10) errors.body = "Write at least 10 characters";
  return errors;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors(form);
  status.hidden = true;
  const errors = validate();
  if (Object.keys(errors).length) return void showErrors(form, errors);
  submit.disabled = true;
  submit.textContent = "Sending…";
  try {
    await api("/contact", { method: "POST", body: Object.fromEntries(new FormData(form)) });
    form.reset();
    status.className = "alert alert-ok";
    status.textContent = "Thanks! Your message was sent. I'll get back to you soon.";
  } catch (err) {
    if (err instanceof ApiError && showErrors(form, err.fields)) { /* field errors shown inline */ }
    status.className = "alert alert-error";
    status.textContent = err.message;
  } finally {
    status.hidden = false;
    submit.disabled = false;
    submit.textContent = "Send message";
  }
});
