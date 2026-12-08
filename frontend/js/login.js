import { api, ApiError } from "./api.js";
import { $, clearErrors, showErrors } from "./ui.js";

api("/auth/me").then(() => { location.href = "/admin"; }).catch(() => {});

const form = $("#login-form");
const status = $("#status");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearErrors(form);
  status.hidden = true;
  const btn = $("#login-btn");
  btn.disabled = true;
  try {
    await api("/auth/login", { method: "POST", body: { email: form.elements.email.value, password: form.elements.password.value } });
    location.href = "/admin";
  } catch (err) {
    if (!(err instanceof ApiError && showErrors(form, err.fields))) {
      status.textContent = err.message;
      status.hidden = false;
    }
    btn.disabled = false;
  }
});
