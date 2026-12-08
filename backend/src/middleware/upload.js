const multer = require("multer");
const config = require("../config");

const storage = multer.memoryStorage();

const files = multer({ storage, limits: { fileSize: config.maxUploadBytes, files: 10 } }).array("files", 10);
const avatar = multer({ storage, limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single("avatar");

module.exports = { files, avatar };
