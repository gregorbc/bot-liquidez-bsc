// src/monitor.js
const { ethers } = require("ethers");
const config = require("../config/config");
const { getProvider } = require("./provider");
const logger = require("./logger");

const routerAbi  = require("../abi/pancakeswap.json");
const erc20Abi   = require("../abi/erc20.json");

// ─── Caché interno ────────────────────────────────────────────────────────────
let _pairAddress   = null;
let _pairContract  = null;
let _baselinePrice = null;   // Precio en el momento en que se añadió liquidez

/**
 * Obtiene la dirección del par token0/token1 desde PancakeSwap Factory.
 */
async function getPairAddress() {
  if (_pairAddress) return _pairAddress;

  const provider = getProvider();
  const factoryAbi = [
    "function getPair(address tokenA, address tokenB) view returns (address pair)"
  ];
  const factory = new ethers.Contract(
    config.pancakeswap.factory,
    factoryAbi,
    provider
  );
  _pairAddress = await factory.getPair(
    config.pair.tokenA.address,
    config.pair.tokenB.address
  );
  if (_pairAddress === ethers.constants.AddressZero) {
    throw new Error(
      `Par no existe en PancakeSwap: ${config.pair.tokenA.symbol}/${config.pair.tokenB.symbol}`
    );
  }
  logger.info(`Par address: ${_pairAddress}`);
  return _pairAddress;
}

/**
 * Lee las reservas actuales del par.
 * Retorna { reserveA, reserveB } en BigNumber (18 decimals normalizado).
 */
async function getReserves() {
  const provider = getProvider();
  const pairAddr = await getPairAddress();

  if (!_pairContract) {
    _pairContract = new ethers.Contract(pairAddr, routerAbi, provider);
  }

  const { reserve0, reserve1 } = await _pairContract.getReserves();

  // Determinar cuál reserva corresponde a tokenA/tokenB
  const token0 = (await getToken0()).toLowerCase();
  const isTokenAFirst =
    config.pair.tokenA.address.toLowerCase() === token0;

  const rawA = isTokenAFirst ? reserve0 : reserve1;
  const rawB = isTokenAFirst ? reserve1 : reserve0;

  const reserveA = parseFloat(
    ethers.utils.formatUnits(rawA, config.pair.tokenA.decimals)
  );
  const reserveB = parseFloat(
    ethers.utils.formatUnits(rawB, config.pair.tokenB.decimals)
  );

  return { reserveA, reserveB };
}

async function getToken0() {
  const provider = getProvider();
  const pairAddr = await getPairAddress();
  const miniAbi  = ["function token0() view returns (address)"];
  const pair     = new ethers.Contract(pairAddr, miniAbi, provider);
  return pair.token0();
}

/**
 * Calcula el precio de tokenA expresado en tokenB.
 */
async function getPrice() {
  const { reserveA, reserveB } = await getReserves();
  return reserveB / reserveA; // tokenB per tokenA
}

/**
 * Devuelve el balance de LP tokens del wallet.
 */
async function getLPBalance(walletAddress) {
  const provider = getProvider();
  const pairAddr = await getPairAddress();
  const lp       = new ethers.Contract(pairAddr, erc20Abi, provider);
  const [balance, totalSupply] = await Promise.all([
    lp.balanceOf(walletAddress),
    lp.totalSupply(),
  ]);
  return {
    lpBalance:   ethers.utils.formatUnits(balance, 18),
    totalSupply: ethers.utils.formatUnits(totalSupply, 18),
    sharePercent: totalSupply.gt(0)
      ? (parseFloat(ethers.utils.formatUnits(balance, 18)) /
         parseFloat(ethers.utils.formatUnits(totalSupply, 18))) * 100
      : 0,
  };
}

/**
 * Calcula un APR simplificado basado en el volumen de las últimas 24h.
 * Nota: PancakeSwap cobra 0.25% por swap, del cual 0.17% va a LPs.
 * Para una estimación real usarías una subgraph/API de PancakeSwap.
 */
async function estimateAPR(volume24h) {
  const { reserveA, reserveB } = await getReserves();
  const price = reserveB / reserveA;
  const tvl   = reserveA * price * 2; // TVL estimado en tokenB
  if (tvl === 0) return 0;
  const dailyFees = volume24h * 0.0017;      // 0.17% LP fee
  const dailyYield = dailyFees / tvl;
  return dailyYield * 365 * 100;              // APR %
}

/**
 * Verifica si el precio actual está dentro del rango configurado respecto
 * al precio baseline (cuando se añadió liquidez).
 */
async function isPriceInRange() {
  if (_baselinePrice === null) return true; // sin baseline aún
  const current = await getPrice();
  const pct     = Math.abs((current - _baselinePrice) / _baselinePrice) * 100;
  const inRange = pct <= config.strategy.priceRangePercent;
  if (!inRange) {
    logger.warn("Precio fuera de rango", {
      baseline: _baselinePrice.toFixed(6),
      current:  current.toFixed(6),
      deviation: `${pct.toFixed(2)}%`,
      maxAllowed: `${config.strategy.priceRangePercent}%`,
    });
  }
  return inRange;
}

function setBaselinePrice(price) {
  _baselinePrice = price;
  logger.info(`Precio baseline establecido: ${price.toFixed(6)}`);
}

/**
 * Retorna un snapshot completo del estado del pool.
 */
async function getPoolSnapshot(walletAddress) {
  const [price, reserves, lp] = await Promise.all([
    getPrice(),
    getReserves(),
    getLPBalance(walletAddress),
  ]);
  return { price, reserves, lp, timestamp: new Date().toISOString() };
}

module.exports = {
  getPairAddress,
  getReserves,
  getPrice,
  getLPBalance,
  estimateAPR,
  isPriceInRange,
  setBaselinePrice,
  getPoolSnapshot,
};
