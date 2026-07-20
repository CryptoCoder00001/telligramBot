import type { Bot, Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { createWalletConnection, getAddressFromSession, disconnectSession } from '../../web3/walletconnect'
import { createCaller } from '../../trpc/caller'
import { checkSession } from '../utils'
import { sendStartScreen } from './start'

export function registerConnect(bot: Bot<Context>) {

  // ── Handle [Connect Wallet] button or /connect command ────────────────

  async function startConnect(ctx: Context) {
    if (!ctx.from) return

    const { sessionOk, user } = await checkSession(ctx.from.id)
    if (sessionOk && user?.walletAddress) {
      await ctx.reply(
        `✅ Already connected: \`${user.walletAddress}\`\n\nUse /disconnect to unlink.`,
        { parse_mode: 'Markdown' },
      )
      return
    }

    // Generate WalletConnect session
    let conn: Awaited<ReturnType<typeof createWalletConnection>>
    try {
      conn = await createWalletConnection()
    } catch (err) {
      await ctx.reply('❌ Failed to create WalletConnect session. Try again.')
      return
    }

    // MetaMask and Trust Wallet deep links
    const encodedUri = encodeURIComponent(conn.uri)
    const metamaskLink  = `https://metamask.app.link/wc?uri=${encodedUri}`
    const trustLink     = `https://link.trustwallet.com/wc?uri=${encodedUri}`

    const kb = new InlineKeyboard()
      .url('🦊 Open in MetaMask', metamaskLink).row()
      .url('🔵 Open in Trust Wallet', trustLink).row()
      .text('❌ Cancel', 'connect:cancel')

    // Send QR code as photo
    await ctx.replyWithPhoto(conn.qrBuffer, {
      caption:
        `📱 *Connect Your Wallet*\n\n` +
        `*Option 1:* Scan the QR code above with any WalletConnect wallet.\n\n` +
        `*Option 2:* Tap a button below to open directly in your wallet.\n\n` +
        `⏳ Waiting for approval _(3 min timeout)_...`,
      parse_mode: 'Markdown',
      reply_markup: kb,
    })

    // Wait for wallet approval with timeout
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), 3 * 60 * 1000),
    )

    try {
      const session       = await Promise.race([conn.sessionPromise, timeout])
      const walletAddress = getAddressFromSession(session)

      const caller = createCaller(BigInt(ctx.from.id))
      await caller.user.saveWalletSession({
        telegramId:    BigInt(ctx.from.id),
        walletAddress,
        wcTopic:       session.topic,
        wcSessionJson: session as unknown as Record<string, unknown>,
      })

      await ctx.reply(
        `✅ *Wallet Connected!*\n\n\`${walletAddress}\`\n\nYou're ready to invest!`,
        {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard()
            .text('💰 Invest Now', 'action:deposit').row()
            .text('📊 Dashboard', 'nav:dashboard'),
        },
      )
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.message === 'timeout'
      await ctx.reply(
        isTimeout
          ? '⏱ *Connection timed out.*\nTap below to try again.'
          : '❌ *Connection failed.*\nTap below to try again.',
        {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard()
            .text('🔗 Try Again', 'action:connect').row()
            .text('🏠 Menu', 'nav:start'),
        },
      )
    }
  }

  bot.command('connect', (ctx) => startConnect(ctx))

  bot.callbackQuery('action:connect', async (ctx) => {
    await ctx.answerCallbackQuery()
    await startConnect(ctx)
  })

  bot.callbackQuery('connect:cancel', async (ctx) => {
    await ctx.answerCallbackQuery('Cancelled.')
    await ctx.editMessageCaption('❌ Connection cancelled.')
  })

  // ── Disconnect ────────────────────────────────────────────────────────

  async function doDisconnect(ctx: Context) {
    if (!ctx.from) return
    const caller = createCaller(BigInt(ctx.from.id))
    await caller.wallet.disconnect({ telegramId: BigInt(ctx.from.id) })
    await ctx.reply(
      '🔌 Wallet disconnected.',
      {
        reply_markup: new InlineKeyboard().text('🔗 Reconnect', 'action:connect'),
      },
    )
  }

  bot.command('disconnect', (ctx) => doDisconnect(ctx))

  bot.callbackQuery('action:disconnect', async (ctx) => {
    await ctx.answerCallbackQuery()
    await doDisconnect(ctx)
  })
}
