// src/liquidity.js
const { ethers } = require("ethers");
const config     = require("../config/config");
const { getWallet, buildTxOptions } = require("./provider");
const { getPrice, setBaselinePrice } = require("./monitor");
const logger     = require("./logger");

const routerAbi = require("../abi/pancakeswap.json");
const erc20Abi  = require("../abi/erc20.json");

// ─── Helpers ─────────────────────────────────────────────────────────────────

function slippageMin(amount, slippage) {
  // slippage en %, retorna BigNumber con el mínimo aceptable
  const slippageBN = ethers.BigNumber.from(
    Math.floor((1 - slippage / 100) * 10000)
  );
  return amount.mul(slippageBN).div(10000);
}

function deadline() {
  return Math.floor(Date.now() / 1000) + config.strategy.txDeadlineSeconds;
}

function getRouter() {
  const wallet = getWallet();
  return new ethers.Contract(
    config.pancakeswap.router,
    routerAbi,
    wallet
  );
}

function getToken(address) {
  const wallet = getWallet();
  return new ethers.Contract(address, erc20Abi, wallet);
}

// ─── Aprobaciones ─────────────────────────────────────────────────────────────

/**
 * Aprueba el router para gastar tokens si es necesario.
 */
async function ensureApproval(tokenAddress, amount) {
  const wallet = getWallet();
  const token  = getToken(tokenAddress);

  const current = await token.allowance(
    wallet.address,
    config.pancakeswap.router
  );

  if (current.gte(amount)) {
    logger.debug(`Aprobación OK para ${tokenAddress}`);
    return;
  }

  logger.info(`Aprobando ${tokenAddress} en el router...`);
  const opts = await buildTxOptions();
  const tx = await token.approve(
    config.pancakeswap.router,
    ethers.constants.MaxUint256,
    opts
  );
  logger.info(`Aprobación enviada: ${tx.hash}`);
  const receipt = await tx.wait();
  logger.info(`Aprobación confirmada en bloque ${receipt.blockNumber}`);
}

// ─── Añadir liquidez ──────────────────────────────────────────────────────────

/**
 * Añade liquidez al par tokenA/tokenB en PancakeSwap.
 *
 * @param {string} amountAStr - Cantidad de tokenA (en unidades legibles, ej "0.05")
 * @param {string} amountBStr - Cantidad de tokenB (en unidades legibles, ej "15")
 */
async function addLiquidity(amountAStr, amountBStr) {
  const wallet = getWallet();
  const router = getRouter();
  const { tokenA, tokenB } = config.pair;
  const slippage = config.strategy.slippageTolerance;

  const amountA = ethers.utils.parseUnits(amountAStr, tokenA.decimals);
  const amountB = ethers.utils.parseUnits(amountBStr, tokenB.decimals);
  const amountAMin = slippageMin(amountA, slippage);
  const amountBMin = slippageMin(amountB, slippage);

  logger.info("Iniciando addLiquidity", {
    tokenA: tokenA.symbol,
    tokenB: tokenB.symbol,
    amountA: amountAStr,
    amountB: amountBStr,
    slippage: `${slippage}%`,
  });

  // Aprobar ambos tokens
  await ensureApproval(tokenA.address, amountA);
  await ensureApproval(tokenB.address, amountB);

  const opts = await buildTxOptions();
  const tx = await router.addLiquidity(
    tokenA.address,
    tokenB.address,
    amountA,
    amountB,
    amountAMin,
    amountBMin,
    wallet.address,
    deadline(),
    opts
  );

  logger.info(`addLiquidity TX enviada: ${tx.hash}`);
  const receipt = await tx.wait();
  logger.info(`addLiquidity confirmada en bloque ${receipt.blockNumber}`, {
    gasUsed: receipt.gasUsed.toString(),
    txHash: receipt.transactionHash,
  });

  // Actualizar precio baseline
  const price = await getPrice();
  setBaselinePrice(price);

  return receipt;
}

// ─── Retirar liquidez ─────────────────────────────────────────────────────────

/**
 * Retira un porcentaje de los LP tokens del wallet.
 *
 * @param {number} percent - Porcentaje a retirar (0-100)
 */
async function removeLiquidity(percent = 100) {
  const wallet = getWallet();
  const router = getRouter();
  const { tokenA, tokenB } = config.pair;
  const slippage = config.strategy.slippageTolerance;

  // Obtener balance de LP tokens
  const pairAddr = (await require("./monitor").getPairAddress());
  const lpToken  = getToken(pairAddr);
  const balance  = await lpToken.balanceOf(wallet.address);

  if (balance.isZero()) {
    logger.warn("No hay LP tokens para retirar");
    return null;
  }

  const liquidityToRemove = balance
    .mul(Math.floor(percent * 100))
    .div(10000);

  // Estimar los mínimos
  const totalSupply = await lpToken.totalSupply();
  const { reserveA, reserveB } = await require("./monitor").getReserves();

  const share     = parseFloat(ethers.utils.formatUnits(liquidityToRemove, 18))
                  / parseFloat(ethers.utils.formatUnits(totalSupply, 18));
  const minA      = ethers.utils.parseUnits(
    String(reserveA * share * (1 - slippage / 100)),
    tokenA.decimals
  );
  const minB      = ethers.utils.parseUnits(
    String(reserveB * share * (1 - slippage / 100)),
    tokenB.decimals
  );

  logger.info("Iniciando removeLiquidity", {
    percent: `${percent}%`,
    liquidityTokens: ethers.utils.formatUnits(liquidityToRemove, 18),
    minA: ethers.utils.formatUnits(minA, tokenA.decimals),
    minB: ethers.utils.formatUnits(minB, tokenB.decimals),
  });

  // Aprobar LP token al router
  await ensureApproval(pairAddr, liquidityToRemove);

  const opts = await buildTxOptions();
  const tx = await router.removeLiquidity(
    tokenA.address,
    tokenB.address,
    liquidityToRemove,
    minA,
    minB,
    wallet.address,
    deadline(),
    opts
  );

  logger.info(`removeLiquidity TX enviada: ${tx.hash}`);
  const receipt = await tx.wait();
  logger.info(`removeLiquidity confirmada en bloque ${receipt.blockNumber}`, {
    gasUsed: receipt.gasUsed.toString(),
    txHash: receipt.transactionHash,
  });

  return receipt;
}

// ─── Rebalanceo automático ─────────────────────────────────────────────────────

/**
 * Rebalanceo: retira liquidez y la vuelve a añadir con la proporción actual.
 * Útil cuando el precio se desvía del baseline.
 */
async function rebalance() {
  logger.info("Iniciando rebalanceo automático...");

  // 1. Retirar todo
  await removeLiquidity(100);

  // 2. Pequeña pausa para que la TX se asiente
  await new Promise(r => setTimeout(r, 3000));

  // 3. Volver a añadir con los montos configurados
  const { maxTokenAAmount, maxTokenBAmount } = config.strategy;
  await addLiquidity(maxTokenAAmount, maxTokenBAmount);

  logger.info("Rebalanceo completado");
}

module.exports = { addLiquidity, removeLiquidity, rebalance, ensureApproval };
