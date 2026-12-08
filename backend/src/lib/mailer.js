const nodemailer = require("nodemailer");
const config = require("../config");

let transporter;
function getTransporter() {
  if (!config.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

// Email is optional: messages are always saved in the database, so a mail failure never loses one.
async function notifyNewMessage(msg, fallbackTo) {
  const t = getTransporter();
  const to = config.smtp.to || fallbackTo;
  if (!t || !to) return false;
  try {
    await t.sendMail({
      from: config.smtp.from || config.smtp.user,
      to,
      replyTo: msg.email,
      subject: `Portfolio message: ${msg.subject || "(no subject)"}`,
      text: `From: ${msg.name} <${msg.email}>\n\n${msg.body}`,
    });
    return true;
  } catch (err) {
    console.error("[mail] could not send notification:", err.message);
    return false;
  }
}

module.exports = { notifyNewMessage };
