// src/logger.js
const fs = require("fs");
const path = require("path");
const config = require("../config/config");

const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const COLORS = {
  debug: "\x1b[36m",  // cyan
  info:  "\x1b[32m",  // green
  warn:  "\x1b[33m",  // yellow
  error: "\x1b[31m",  // red
  reset: "\x1b[0m",
};

const logsDir = path.dirname(config.logging.logFile);
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

function timestamp() {
  return new Date().toISOString();
}

function write(level, message, data) {
  if (LEVELS[level] < LEVELS[config.logging.level]) return;

  const ts = timestamp();
  const prefix = `[${ts}] [${level.toUpperCase()}]`;
  const dataStr = data ? ` | ${JSON.stringify(data)}` : "";
  const logLine = `${prefix} ${message}${dataStr}`;

  // Console (with color)
  console.log(`${COLORS[level]}${logLine}${COLORS.reset}`);

  // File (without color)
  fs.appendFileSync(config.logging.logFile, logLine + "\n");

  // Telegram notifications para eventos importantes
  if (level === "warn" || level === "error") {
    sendTelegram(`${prefix} ${message}${dataStr}`).catch(() => {});
  }
}

async function sendTelegram(text) {
  const { telegramBotToken, telegramChatId } = config.logging;
  if (!telegramBotToken || !telegramChatId) return;

  try {
    const https = require("https");
    const body = JSON.stringify({ chat_id: telegramChatId, text });
    const options = {
      hostname: "api.telegram.org",
      path: `/bot${telegramBotToken}/sendMessage`,
      method: "POST",
      headers: { "Content-Type": "application/json" },
    };
    return new Promise((resolve) => {
      const req = https.request(options, resolve);
      req.on("error", () => resolve());
      req.write(body);
      req.end();
    });
  } catch (_) {}
}

const logger = {
  debug: (msg, data) => write("debug", msg, data),
  info:  (msg, data) => write("info",  msg, data),
  warn:  (msg, data) => write("warn",  msg, data),
  error: (msg, data) => write("error", msg, data),
};

module.exports = logger;
