import { Bot } from 'grammy'
import { authMiddleware }    from './middleware/auth'
import { registerStart }     from './commands/start'
import { registerConnect }   from './commands/connect'
import { registerDashboard } from './commands/dashboard'
import { registerDeposit }   from './commands/deposit'
import { registerWithdraw }  from './commands/withdraw'
import { registerReferral }  from './commands/referral'
import { registerAdmin }     from './commands/admin'
import { config } from '../config'

export function createBot() {
  const bot = new Bot(config.BOT_TOKEN)

  // ── Global middleware ─────────────────────────────────────────────────
  bot.use(authMiddleware)

  // ── Command modules ───────────────────────────────────────────────────
  registerStart(bot)
  registerConnect(bot)
  registerDashboard(bot)
  registerDeposit(bot)
  registerWithdraw(bot)
  registerReferral(bot)
  registerAdmin(bot)

  // ── Telegram bot menu ─────────────────────────────────────────────────
  bot.api.setMyCommands([
    { command: 'start',      description: 'Open main menu (auto-login)' },
    { command: 'menu',       description: 'Open main menu' },
    { command: 'connect',    description: 'Connect wallet via WalletConnect' },
    { command: 'dashboard',  description: 'View your investment dashboard' },
    { command: 'deposit',    description: 'Deposit POL — earn 5% daily' },
    { command: 'withdraw',   description: 'Withdraw your daily profits' },
    { command: 'referral',   description: 'Referral link & claim bonuses' },
    { command: 'disconnect', description: 'Unlink your wallet' },
  ]).catch(console.error)

  // ── Global error handler ──────────────────────────────────────────────
  bot.catch((err) => {
    const ctx = err.ctx
    console.error(`[Bot Error] update ${ctx?.update?.update_id}:`, err.error)
    ctx?.reply('⚠️ Something went wrong. Please try again.').catch(() => {})
  })

  return bot
}
