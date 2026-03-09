# 🤖 Liquidity Bot BEP20 — PancakeSwap / BSC

Bot automático para gestionar posiciones de liquidez en **PancakeSwap V2** sobre la **Binance Smart Chain (BEP20)**.

---

## ✨ Características

| Función | Descripción |
|---|---|
| 🔄 **Monitoreo continuo** | Escanea precios y reservas cada N segundos |
| 💧 **Add Liquidity automático** | Agrega liquidez cuando la posición está vacía |
| 📤 **Remove Liquidity** | Retira liquidez ante situaciones de riesgo |
| ⚖️ **Rebalanceo** | Reinvierte si el precio sale del rango configurado |
| 🛡️ **Slippage protection** | Rechaza TXs con impacto de precio excesivo |
| 📊 **Estadísticas** | Registra ciclos, errores, uptime y acciones |
| 📬 **Alertas Telegram** | Notifica eventos críticos (opcional) |

---

## 🚀 Instalación

```bash
# 1. Instalar dependencias
npm install

# 2. Copiar y completar variables de entorno
cp .env.example .env
nano .env   # ← edita con tu clave privada y tokens

# 3. Verificar conexión (sin necesidad de fondos)
npm test

# 4. Ejecutar el bot
npm start
```

---

## ⚙️ Configuración (`.env`)

| Variable | Default | Descripción |
|---|---|---|
| `WALLET_PRIVATE_KEY` | — | Clave privada (sin 0x). **Obligatorio** |
| `BSC_RPC_URL` | BSC Mainnet | Nodo RPC (Binance, Ankr, etc.) |
| `TOKEN_A` | WBNB | Dirección del primer token del par |
| `TOKEN_B` | USDT | Dirección del segundo token del par |
| `MAX_TOKEN_A` | 0.05 | Cantidad máxima de TOKEN_A por ciclo |
| `MAX_TOKEN_B` | 15 | Cantidad máxima de TOKEN_B por ciclo |
| `SLIPPAGE` | 0.5 | Tolerancia de slippage en % |
| `PRICE_RANGE` | 5.0 | Rango ±% antes de rebalancear |
| `MONITOR_INTERVAL` | 15000 | Intervalo de escaneo en ms |
| `GAS_PRICE` | auto | Precio de gas en Gwei (vacío = auto) |
| `GAS_LIMIT` | 300000 | Límite de gas por transacción |
| `TELEGRAM_TOKEN` | — | Token del bot de Telegram (opcional) |
| `TELEGRAM_CHAT_ID` | — | Chat ID para notificaciones |
| `LOG_LEVEL` | info | debug / info / warn / error |

---

## 🏗️ Arquitectura

```
liquidity-bot/
├── index.js              # Entry point
├── config/
│   └── config.js         # Configuración centralizada
├── src/
│   ├── bot.js            # Máquina de estados principal
│   ├── monitor.js        # Lectura de precios y reservas
│   ├── liquidity.js      # addLiquidity / removeLiquidity / rebalance
│   ├── provider.js       # Conexión al nodo y wallet
│   └── logger.js         # Logs con colores + Telegram
├── abi/
│   ├── pancakeswap.json  # ABI del Router V2
│   └── erc20.json        # ABI estándar ERC20/BEP20
└── scripts/
    └── test-connection.js # Diagnóstico de red
```

---

## 🔁 Flujo de operación

```
IDLE → MONITORING ──→ (sin LP tokens) → ADDING    → MONITORING
                  └─→ (precio OK)     → MONITORING
                  └─→ (precio fuera)  → REBALANCING → MONITORING
                  └─→ (error)         → ERROR pause → MONITORING
```

---

## ⚠️ Advertencias de seguridad

> **IMPORTANTE**: Nunca subas tu `.env` ni tu clave privada a GitHub u otro repositorio.

- Usa una wallet **dedicada** solo para el bot con fondos limitados.
- Comienza con cantidades pequeñas para verificar el comportamiento.
- El bot opera con fondos reales — entiende el riesgo de *impermanent loss*.
- Testea primero en **BSC Testnet** cambiando el RPC y las direcciones.

---

## 📋 Pares populares en PancakeSwap

| Par | Token A | Token B |
|---|---|---|
| BNB/USDT | `0xbb4CdB...095c` (WBNB) | `0x55d398...955` (USDT) |
| BNB/BUSD | `0xbb4CdB...095c` (WBNB) | `0xe9e7CE...1E0` (BUSD) |
| CAKE/BNB | `0x0E09FA...2E` (CAKE) | `0xbb4CdB...095c` (WBNB) |

---

## 📄 Licencia

MIT
