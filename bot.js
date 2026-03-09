// src/bot.js  — Núcleo del bot de liquidez BEP20
const config    = require("../config/config");
const logger    = require("./logger");
const monitor   = require("./monitor");
const liquidity = require("./liquidity");
const { getWallet } = require("./provider");

// ─── Estados del bot ─────────────────────────────────────────────────────────
const STATE = {
  IDLE:        "IDLE",
  MONITORING:  "MONITORING",
  ADDING:      "ADDING",
  REBALANCING: "REBALANCING",
  REMOVING:    "REMOVING",
  ERROR:       "ERROR",
  STOPPED:     "STOPPED",
};

class LiquidityBot {
  constructor() {
    this.state       = STATE.IDLE;
    this.running     = false;
    this.timer       = null;
    this.cycle       = 0;
    this.stats       = {
      liquidityAdded:   0,
      liquidityRemoved: 0,
      rebalances:       0,
      errors:           0,
      startedAt:        null,
    };
  }

  // ── Arranque ───────────────────────────────────────────────────────────────
  async start() {
    if (this.running) {
      logger.warn("El bot ya está en ejecución");
      return;
    }

    logger.info("═══════════════════════════════════════");
    logger.info("  LIQUIDITY BOT BEP20 — INICIANDO      ");
    logger.info("═══════════════════════════════════════");

    // Validaciones iniciales
    await this._selfCheck();

    this.running    = true;
    this.stats.startedAt = new Date();
    this.state      = STATE.MONITORING;

    logger.info(`Monitoreo activo. Intervalo: ${config.strategy.monitorIntervalMs / 1000}s`);

    // Primera ejecución inmediata
    await this._tick();

    // Ciclo periódico
    this.timer = setInterval(async () => {
      if (!this.running) return;
      await this._tick();
    }, config.strategy.monitorIntervalMs);
  }

  // ── Parada limpia ──────────────────────────────────────────────────────────
  async stop(withdrawAll = false) {
    logger.info("Deteniendo bot...");
    this.running = false;
    clearInterval(this.timer);

    if (withdrawAll) {
      logger.info("Retirando toda la liquidez antes de detener...");
      await liquidity.removeLiquidity(100);
    }

    this.state = STATE.STOPPED;
    this._printStats();
    logger.info("Bot detenido.");
  }

  // ── Ciclo principal ────────────────────────────────────────────────────────
  async _tick() {
    this.cycle++;
    logger.debug(`Ciclo #${this.cycle} — Estado: ${this.state}`);

    try {
      const wallet   = getWallet();
      const snapshot = await monitor.getPoolSnapshot(wallet.address);
      const { price, reserves, lp } = snapshot;

      logger.info(`Ciclo #${this.cycle}`, {
        precio:    `${price.toFixed(6)} ${config.pair.tokenB.symbol}/${config.pair.tokenA.symbol}`,
        reservaA:  `${reserves.reserveA.toFixed(4)} ${config.pair.tokenA.symbol}`,
        reservaB:  `${reserves.reserveB.toFixed(4)} ${config.pair.tokenB.symbol}`,
        miLP:      `${parseFloat(lp.lpBalance).toFixed(6)} LP (${lp.sharePercent.toFixed(4)}%)`,
      });

      const hasLiquidity = parseFloat(lp.lpBalance) > 0;

      // ── Caso 1: Sin liquidez → intentar añadir ───────────────────────────
      if (!hasLiquidity && this.state === STATE.MONITORING) {
        await this._tryAddLiquidity();
        return;
      }

      // ── Caso 2: Con liquidez → vigilar rango de precio ───────────────────
      if (hasLiquidity) {
        const inRange = await monitor.isPriceInRange();

        if (!inRange) {
          logger.warn("Precio fuera de rango — iniciando rebalanceo");
          this.state = STATE.REBALANCING;
          await liquidity.rebalance();
          this.stats.rebalances++;
          this.state = STATE.MONITORING;
        }
      }

    } catch (err) {
      this.stats.errors++;
      this.state = STATE.ERROR;
      logger.error("Error en ciclo", { message: err.message, stack: err.stack });

      // Recuperación automática
      await new Promise(r => setTimeout(r, 5000));
      this.state = STATE.MONITORING;
    }
  }

  // ── Intentar agregar liquidez ──────────────────────────────────────────────
  async _tryAddLiquidity() {
    this.state = STATE.ADDING;
    try {
      const { maxTokenAAmount, maxTokenBAmount } = config.strategy;
      await liquidity.addLiquidity(maxTokenAAmount, maxTokenBAmount);
      this.stats.liquidityAdded++;
    } catch (err) {
      logger.error("Error al añadir liquidez", { message: err.message });
      this.stats.errors++;
    } finally {
      this.state = STATE.MONITORING;
    }
  }

  // ── Verificaciones de arranque ─────────────────────────────────────────────
  async _selfCheck() {
    const wallet = getWallet();
    logger.info(`Wallet: ${wallet.address}`);

    const { ethers } = require("ethers");
    const { getProvider } = require("./provider");
    const provider = getProvider();

    const bnbBalance = await provider.getBalance(wallet.address);
    logger.info(`BNB balance: ${ethers.utils.formatEther(bnbBalance)} BNB`);

    if (bnbBalance.lt(ethers.utils.parseEther("0.01"))) {
      throw new Error("BNB insuficiente para gas. Mínimo recomendado: 0.01 BNB");
    }

    const pairAddr = await monitor.getPairAddress();
    logger.info(`Par verificado: ${pairAddr}`);

    logger.info("Self-check OK ✓");
  }

  // ── Estadísticas ───────────────────────────────────────────────────────────
  _printStats() {
    const uptime = this.stats.startedAt
      ? Math.floor((Date.now() - this.stats.startedAt) / 1000)
      : 0;
    logger.info("═══ ESTADÍSTICAS ═══", {
      ciclos:          this.cycle,
      liquidezAgregada: this.stats.liquidityAdded,
      liquidezRetirada: this.stats.liquidityRemoved,
      rebalanceos:     this.stats.rebalances,
      errores:         this.stats.errors,
      uptimeSegundos:  uptime,
    });
  }

  getStatus() {
    return {
      state:  this.state,
      cycle:  this.cycle,
      stats:  this.stats,
      config: {
        pair:     `${config.pair.tokenA.symbol}/${config.pair.tokenB.symbol}`,
        slippage: config.strategy.slippageTolerance,
        range:    config.strategy.priceRangePercent,
        interval: config.strategy.monitorIntervalMs,
      },
    };
  }
}

module.exports = { LiquidityBot, STATE };
