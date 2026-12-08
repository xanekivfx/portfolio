const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const config = require("./config");
const { notFoundApi, errorHandler } = require("./middleware/error");

const app = express();
if (config.isProd) app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(
  helmet({
    // YouTube embeds fail with "error 153" when no Referer is sent, so keep the origin.
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https://i.ytimg.com"],
        mediaSrc: ["'self'"],
        frameSrc: ["https://www.youtube-nocookie.com", "https://www.instagram.com"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.use("/api/auth", require("./routes/auth"));
app.use("/api", require("./routes/projects"));
app.use("/api", require("./routes/media"));
app.use("/api", require("./routes/profile"));
app.use("/api", require("./routes/contact"));
app.get("/api/health", (_req, res) => res.json({ ok: true }));

const page = (name) => (_req, res) => res.sendFile(path.join(config.frontendDir, name));
app.get("/projects/:slug", page("project.html"));
app.use(express.static(config.frontendDir, { extensions: ["html"], maxAge: config.isProd ? "1h" : 0 }));

app.use(notFoundApi);
app.use((req, res) => res.status(404).sendFile(path.join(config.frontendDir, "404.html")));
app.use(errorHandler);

module.exports = app;
