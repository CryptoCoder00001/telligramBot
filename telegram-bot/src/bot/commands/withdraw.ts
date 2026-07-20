import type { Bot, Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { sendWalletConnectTx, buildContractTx } from '../../web3/walletconnect'
import { encodeWithdrawProfit } from '../../web3/contract'
import { createCaller } from '../../trpc/caller'
import { requireWallet, txLink, fmt, backToMenuKeyboard } from '../utils'

const pendingConfirm = new Map<number, string>() // userId → dividends

async function showWithdrawScreen(ctx: Context) {
  const user = await requireWallet(ctx)
  if (!user) return

  const caller = createCaller(BigInt(ctx.from!.id))
  let dividends: string
  try {
    dividends = await caller.contract.dividends({ address: user.walletAddress })
  } catch {
    await ctx.reply('❌ Failed to fetch pending profit. Try again.', {
      reply_markup: backToMenuKeyboard(),
    })
    return
  }

  const pending = parseFloat(dividends)

  if (pending <= 0) {
    await ctx.reply(
      '⏳ *No profit available yet.*\n\nROI accrues every second — check back soon!',
      { parse_mode: 'Markdown', reply_markup: backToMenuKeyboard() },
    )
    return
  }

  pendingConfirm.set(ctx.from!.id, dividends)

  await ctx.reply(
    `💸 *Withdraw Profit*\n\n` +
    `Available: \`${fmt(dividends)} POL\`\n\n` +
    `Confirm to send a signing request to your wallet:`,
    {
      parse_mode: 'Markdown',
      reply_markup: new InlineKeyboard()
        .text(`✅ Withdraw ${fmt(dividends)} POL`, 'withdraw:confirm').row()
        .text('❌ Cancel', 'nav:start'),
    },
  )
}

export function registerWithdraw(bot: Bot<Context>) {
  bot.command('withdraw', (ctx) => showWithdrawScreen(ctx))

  bot.callbackQuery('action:withdraw', async (ctx) => {
    await ctx.answerCallbackQuery()
    await showWithdrawScreen(ctx)
  })

  bot.callbackQuery('withdraw:confirm', async (ctx) => {
    await ctx.answerCallbackQuery()

    const userId   = ctx.from.id
    const dividend = pendingConfirm.get(userId) ?? '0'
    pendingConfirm.delete(userId)

    const user = await requireWallet(ctx)
    if (!user) return

    await ctx.editMessageText(
      `📤 *Sending withdraw request...*\n\nApprove in your wallet app.`,
      { parse_mode: 'Markdown' },
    )

    const caller   = createCaller(BigInt(userId))
    const dbTx     = await caller.user.createTransaction({
      telegramId: BigInt(userId),
      type:       'WITHDRAW_PROFIT',
      amountWei:  '0',
    })

    const calldata = encodeWithdrawProfit()
    const tx       = buildContractTx(user.walletAddress, calldata)

    try {
      const txHash = await sendWalletConnectTx(user.wcTopic, tx)
      await caller.user.updateTransaction({ id: dbTx.id, txHash, status: 'CONFIRMED' })

      await ctx.editMessageText(
        `✅ *Withdrawal Successful!*\n\n` +
        `Amount: ~\`${fmt(dividend)} POL\`\n` +
        `Tx: [View on PolygonScan](${txLink(txHash)})`,
        {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard().text('📊 Dashboard', 'nav:dashboard'),
        },
      )
    } catch (err: unknown) {
      await caller.user.updateTransaction({ id: dbTx.id, status: 'FAILED' })
      await ctx.editMessageText(
        `❌ *Withdrawal failed or rejected.*\n\`${err instanceof Error ? err.message : String(err)}\``,
        { parse_mode: 'Markdown', reply_markup: backToMenuKeyboard() },
      )
    }
  })
}
