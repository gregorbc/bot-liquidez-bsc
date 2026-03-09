// src/provider.js
const { ethers } = require("ethers");
const config = require("../config/config");
const logger = require("./logger");

let _provider = null;
let _wallet = null;

/**
 * Retorna el provider RPC de BSC (singleton).
 */
function getProvider() {
  if (!_provider) {
    _provider = new ethers.providers.JsonRpcProvider(
      config.network.rpcUrl,
      { chainId: config.network.chainId, name: config.network.name }
    );
    logger.info(`Provider conectado a ${config.network.name} (${config.network.rpcUrl})`);
  }
  return _provider;
}

/**
 * Retorna el wallet firmante (singleton).
 */
function getWallet() {
  if (!_wallet) {
    if (!config.wallet.privateKey) {
      throw new Error(
        "WALLET_PRIVATE_KEY no configurada. Exporta la variable de entorno antes de iniciar."
      );
    }
    _wallet = new ethers.Wallet(config.wallet.privateKey, getProvider());
    logger.info(`Wallet cargado: ${_wallet.address}`);
  }
  return _wallet;
}

/**
 * Construye opciones de gas para una transacción.
 */
async function buildTxOptions(overrides = {}) {
  const provider = getProvider();
  const gasPrice = config.strategy.gasPriceGwei
    ? ethers.utils.parseUnits(String(config.strategy.gasPriceGwei), "gwei")
    : await provider.getGasPrice();

  return {
    gasPrice,
    gasLimit: config.strategy.gasLimit,
    ...overrides,
  };
}

module.exports = { getProvider, getWallet, buildTxOptions };
