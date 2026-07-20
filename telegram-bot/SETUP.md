# AQPOL Telegram Bot — Setup Guide

## Stack
- **Grammy** — Telegram bot framework (TypeScript)
- **WalletConnect Sign Client v2** — non-custodial wallet signing
- **Viem** — Polygon contract reads
- **tRPC** — internal type-safe API layer
- **Prisma + MySQL** — database

## Prerequisites
- Node.js 18+
- MySQL database running
- Telegram bot token (from @BotFather)
- WalletConnect Project ID (from https://cloud.walletconnect.com)
- Your deployed AQPOL contract address on Polygon

## 1. Install dependencies
```bash
cd telegram-bot
npm install
```

## 2. Configure environment
```bash
cp .env.example .env
```
Edit `.env` and fill in:
- `BOT_TOKEN` — from @BotFather
- `CONTRACT_ADDRESS` — your deployed AQPOL contract on Polygon
- `OWNER_TELEGRAM_ID` — your Telegram user ID (find it via @userinfobot)
- `WALLETCONNECT_PROJECT_ID` — from cloud.walletconnect.com (free)
- `DATABASE_URL` — MySQL connection string
- `POLYGON_RPC_URL` — leave default or use Alchemy/Infura for reliability

## 3. Set up the database
```bash
npm run db:generate   # generate Prisma client
npm run db:push       # push schema to MySQL (dev)
# OR for production:
npm run db:migrate    # run migrations
```

## 4. Run the bot
```bash
# Development (with auto-reload via ts-node)
npm run dev

# Production
npm run build
npm start
```

## Bot Commands

| Command | Description |
|---|---|
| `/start` | Welcome message + command list |
| `/connect` | Connect wallet via WalletConnect QR code |
| `/dashboard` | View on-chain stats (deposit, profit, referral) |
| `/deposit` | Deposit POL (multi-step: amount → ref code → sign) |
| `/withdraw` | Withdraw accrued 5%/day profit |
| `/referral` | View referral link and claim bonuses |
| `/disconnect` | Unlink wallet |
| `/setroi <bps>` | **Owner only** — set daily ROI (e.g. 500 = 5%) |
| `/claim <addr> <amt>` | **Owner only** — withdraw POL from contract |
| `/contractinfo` | **Owner only** — contract balance overview |

## WalletConnect Flow
1. User runs `/connect`
2. Bot generates a WC pairing URI and sends it as a QR code
3. User scans with MetaMask, Trust Wallet, etc.
4. Session is established — wallet address saved to DB
5. On `/deposit`, `/withdraw`, `/referral` → bot sends tx request to wallet
6. User approves in their wallet app → tx hash returned → bot confirms

## Production Tips
- Use PM2 or systemd to keep the bot running
- Use a private Polygon RPC (Alchemy/Infura/QuickNode) for reliability
- Set `NODE_ENV=production` to reduce DB logging
