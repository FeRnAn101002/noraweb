const nodemailer = require('nodemailer');
const env = require('../config/env');

const transporter = nodemailer.createTransport({
  host: env.smtp.host,
  port: env.smtp.port,
  secure: env.smtp.port === 465,
  auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
});

function enviarCorreo({ para, asunto, html, texto }) {
  return transporter.sendMail({ from: env.mailFrom, to: para, subject: asunto, html, text: texto });
}

module.exports = { enviarCorreo };
