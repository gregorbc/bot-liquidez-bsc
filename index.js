#!/usr/bin/env node
// index.js — Entry point del Liquidity Bot BEP20

require("dotenv").config();

const { LiquidityBot } = require("./src/bot");
const logger = require("./src/logger");

const bot = new LiquidityBot();

// ─── Manejo de señales del sistema ───────────────────────────────────────────
process.on("SIGINT",  async () => { await bot.stop(false); process.exit(0); });
process.on("SIGTERM", async () => { await bot.stop(false); process.exit(0); });

process.on("unhandledRejection", (reason) => {
  logger.error("Promesa no capturada", { reason: String(reason) });
});

// ─── Arranque ─────────────────────────────────────────────────────────────────
(async () => {
  try {
    await bot.start();
  } catch (err) {
    logger.error("Error fatal al arrancar el bot", { message: err.message });
    process.exit(1);
  }
})();
