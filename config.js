// ============================================================
//  LIQUIDITY BOT - BEP20 / Binance Smart Chain
//  config/config.js
// ============================================================

module.exports = {
  // ── Red ──────────────────────────────────────────────────
  network: {
    rpcUrl: process.env.BSC_RPC_URL || "https://bsc-dataseed1.binance.org/",
    chainId: 56,
    name: "BSC Mainnet",
  },

  // ── Wallet ───────────────────────────────────────────────
  wallet: {
    // Carga tu clave privada desde variables de entorno — NUNCA la hardcodees
    privateKey: process.env.WALLET_PRIVATE_KEY || "",
  },

  // ── PancakeSwap V2 ───────────────────────────────────────
  pancakeswap: {
    router: "0x10ED43C718714eb63d5aA57B78B54704E256024E",
    factory: "0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73",
    wbnb: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c",
  },

  // ── Par de tokens a proveer liquidez ────────────────────
  pair: {
    tokenA: {
      address: process.env.TOKEN_A || "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", // WBNB
      symbol: "WBNB",
      decimals: 18,
    },
    tokenB: {
      address: process.env.TOKEN_B || "0x55d398326f99059fF775485246999027B3197955", // USDT BSC
      symbol: "USDT",
      decimals: 18,
    },
  },

  // ── Estrategia de liquidez ───────────────────────────────
  strategy: {
    // Cantidad máxima de TokenA a invertir por ciclo
    maxTokenAAmount: process.env.MAX_TOKEN_A || "0.05",   // en unidades (ej. BNB)
    maxTokenBAmount: process.env.MAX_TOKEN_B || "15",     // en unidades (ej. USDT)

    // Slippage máximo permitido (en porcentaje, ej. 0.5 = 0.5%)
    slippageTolerance: parseFloat(process.env.SLIPPAGE || "0.5"),

    // Deadlines de transacciones (en segundos)
    txDeadlineSeconds: 120,

    // Umbral mínimo de rentabilidad para agregar liquidez (% APR esperado)
    minAPRThreshold: parseFloat(process.env.MIN_APR || "5.0"),

    // Porcentaje de reservas a retirar si el precio sale del rango
    emergencyWithdrawPercent: parseFloat(process.env.EMERGENCY_WITHDRAW || "100"),

    // Rango de precio permitido antes de rebalancear (±%)
    priceRangePercent: parseFloat(process.env.PRICE_RANGE || "5.0"),

    // Intervalo de monitoreo en ms
    monitorIntervalMs: parseInt(process.env.MONITOR_INTERVAL || "15000"),

    // Gas price en Gwei (null = automático)
    gasPriceGwei: process.env.GAS_PRICE ? parseFloat(process.env.GAS_PRICE) : null,
    gasLimit: parseInt(process.env.GAS_LIMIT || "300000"),
  },

  // ── Logs y alertas ───────────────────────────────────────
  logging: {
    level: process.env.LOG_LEVEL || "info", // debug | info | warn | error
    logFile: "./logs/bot.log",
    telegramBotToken: process.env.TELEGRAM_TOKEN || "",
    telegramChatId: process.env.TELEGRAM_CHAT_ID || "",
  },
};
