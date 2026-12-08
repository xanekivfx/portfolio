const { z } = require("zod");
const { HttpError } = require("./errors");

function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join(".") || "_";
    if (!fields[key]) fields[key] = issue.message;
  }
  throw new HttpError(400, "Please fix the highlighted fields.", fields);
}

const text = (max, min = 0) => z.string().trim().min(min, min ? `Must be at least ${min} characters` : undefined).max(max, `Must be ${max} characters or fewer`);
const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/[^\s]+\.[^\s]+$/i.test(v), "Must be a valid http(s) URL");
const id = z.coerce.number().int().positive();

module.exports = { z, parse, text, optionalUrl, id };
