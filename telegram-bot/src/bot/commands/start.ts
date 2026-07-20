import type { Bot, Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { createCaller } from '../../trpc/caller'
import { checkSession, fmt, shortAddr, dashboardKeyboard, mainMenuKeyboard } from '../utils'

// ── Shared function: build and send the right screen for the user ──────────

export async function sendStartScreen(ctx: Context, editMessage = false) {
  if (!ctx.from) return

  const { user, sessionOk } = await checkSession(ctx.from.id)

  // ── No wallet connected ───────────────────────────────────────────────
  if (!sessionOk || !user?.walletAddress) {
    const text =
      `👋 *Welcome to AQPOL Bot!*\n\n` +
      `Earn *5% daily ROI* on your POL for 50 days (250% total).\n` +
      `• Minimum deposit: *1 POL*\n` +
      `• 4-level referral rewards: 10% / 5% / 3% / 2%\n` +
      `• Running on *Polygon* network\n\n` +
      `Connect your wallet to get started:`

    const kb = new InlineKeyboard().text('🔗 Connect Wallet', 'action:connect')

    return editMessage
      ? ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb })
      : ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb })
  }

  // ── Wallet connected — check on-chain status ──────────────────────────
  const caller = createCaller(BigInt(ctx.from.id))
  let info: Awaited<ReturnType<typeof caller.contract.userInfo>> | null = null
  try {
    info = await caller.contract.userInfo({ address: user.walletAddress })
  } catch {
    // RPC error — show menu without on-chain data
  }

  const invested = info ? info.id > BigInt(0) : false

  if (!invested) {
    // Connected but never deposited
    const text =
      `✅ *Wallet Connected*\n` +
      `\`${user.walletAddress}\`\n\n` +
      `You haven't invested yet.\n` +
      `Deposit *min 1 POL* to start earning *5% daily* for 50 days.\n\n` +
      `Ready to invest?`

    const kb = mainMenuKeyboard(false)
    return editMessage
      ? ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb })
      : ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb })
  }

  // ── Invested — show dashboard inline ─────────────────────────────────
  let dividends = '0'
  try {
    dividends = await caller.contract.dividends({ address: user.walletAddress })
  } catch { /* ignore */ }

  const text =
    `📊 *Dashboard*\n\n` +
    `👛 \`${shortAddr(user.walletAddress)}\`\n\n` +
    `🪪 ID: \`${info!.id}\` | Code: \`${info!.referralCode}\`\n` +
    `💰 Deposited:  \`${fmt(info!.totalDeposit)} POL\`\n` +
    `💸 Withdrawn:  \`${fmt(info!.totalWithdraw)} POL\`\n` +
    `⏳ Pending:    \`${fmt(dividends)} POL\`\n` +
    `🎁 Ref Bonus:  \`${fmt(info!.totalBonus)} POL\``

  const kb = dashboardKeyboard()
  return editMessage
    ? ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb })
    : ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb })
}

// ── Register commands ──────────────────────────────────────────────────────

export function registerStart(bot: Bot<Context>) {
  bot.command('start', async (ctx) => {
    // Handle referral deep links: /start <refCode>
    const refCode = ctx.match?.trim()
    if (refCode && /^\d+$/.test(refCode)) {
      // Store referral code in user record for use during deposit
      await bot.api.sendMessage(ctx.chat.id, `🎁 Referral code *${refCode}* will be applied on your first deposit!`, {
        parse_mode: 'Markdown',
      })
    }
    await sendStartScreen(ctx)
  })

  // ── Navigation callbacks ──────────────────────────────────────────────

  bot.callbackQuery('nav:start', async (ctx) => {
    await ctx.answerCallbackQuery()
    await sendStartScreen(ctx, true)
  })

  bot.callbackQuery('nav:dashboard', async (ctx) => {
    await ctx.answerCallbackQuery()
    await sendStartScreen(ctx, true)
  })

  bot.callbackQuery('nav:stats', async (ctx) => {
    await ctx.answerCallbackQuery()
    const caller  = createCaller(BigInt(ctx.from.id))
    const balance = await caller.contract.balance().catch(() => '0')
    await ctx.editMessageText(
      `🏦 *Contract Stats*\n\nBalance: \`${fmt(balance)} POL\`\nNetwork: Polygon`,
      {
        parse_mode: 'Markdown',
        reply_markup: new InlineKeyboard().text('← Back', 'nav:start'),
      },
    )
  })

  bot.command('menu', async (ctx) => sendStartScreen(ctx))
}
