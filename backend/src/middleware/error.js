const multer = require("multer");
const config = require("../config");

function notFoundApi(req, res, next) {
  if (req.path.startsWith("/api/")) return res.status(404).json({ error: "Endpoint not found" });
  next();
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (err instanceof multer.MulterError) {
    const map = {
      LIMIT_FILE_SIZE: [413, `That file is too large (limit ${Math.round(config.maxUploadBytes / 1048576)} MB).`],
      LIMIT_FILE_COUNT: [400, "Too many files in one upload."],
      LIMIT_UNEXPECTED_FILE: [400, "Unexpected file field."],
    };
    const [status, error] = map[err.code] || [400, err.message];
    return res.status(status).json({ error });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Request body is not valid JSON." });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large." });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message, fields: err.details });
  if (err.code === "23505") return res.status(409).json({ error: "That value already exists." });
  console.error("[error]", req.method, req.originalUrl, err);
  res.status(500).json({ error: "Something went wrong on our side." });
}

module.exports = { notFoundApi, errorHandler };
