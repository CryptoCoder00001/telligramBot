import type { Bot, Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { parseEther } from 'viem'
import { sendWalletConnectTx, buildContractTx } from '../../web3/walletconnect'
import { encodeDeposit } from '../../web3/contract'
import { createCaller } from '../../trpc/caller'
import { requireWallet, txLink, fmt, backToMenuKeyboard } from '../utils'
import { MIN_INVEST_WEI } from '../../config'

// ── Per-user conversation state ───────────────────────────────────────────

type DepositStep = 'amount' | 'refcode' | 'confirm'

interface DepositState {
  step:     DepositStep
  amount?:  string
  refCode?: number
}

const state = new Map<number, DepositState>()

// ── Helpers ───────────────────────────────────────────────────────────────

function confirmKeyboard(amount: string, refCode: number) {
  return new InlineKeyboard()
    .text(`✅ Confirm — Deposit ${amount} POL`, `deposit:confirm`).row()
    .text('✏️ Change Amount', 'deposit:restart').row()
    .text('❌ Cancel', 'nav:start')
}

async function startDepositFlow(ctx: Context) {
  const user = await requireWallet(ctx)
  if (!user) return

  state.set(ctx.from!.id, { step: 'amount' })

  // Check if already invested (show "Add More" context)
  const caller = createCaller(BigInt(ctx.from!.id))
  let alreadyInvested = false
  let existingInfo: Awaited<ReturnType<typeof caller.contract.userInfo>> | null = null
  try {
    existingInfo = await caller.contract.userInfo({ address: user.walletAddress })
    alreadyInvested = existingInfo.id > BigInt(0)
  } catch { /* ignore */ }

  const header = alreadyInvested
    ? `💰 *Add More Investment*\n\nCurrently deposited: \`${fmt(existingInfo!.totalDeposit)} POL\`\n\n`
    : `💰 *Register & Invest*\n\nEarn *5% daily* for *50 days* = 250% total return.\n\n`

  await ctx.reply(
    header + `Enter the amount of POL you want to deposit _(min 1 POL)_:`,
    { parse_mode: 'Markdown', reply_markup: new InlineKeyboard().text('❌ Cancel', 'nav:start') },
  )
}

// ── Register with bot ─────────────────────────────────────────────────────

export function registerDeposit(bot: Bot<Context>) {

  bot.command('deposit', (ctx) => startDepositFlow(ctx))

  bot.callbackQuery('action:deposit', async (ctx) => {
    await ctx.answerCallbackQuery()
    await startDepositFlow(ctx)
  })

  bot.callbackQuery('deposit:restart', async (ctx) => {
    await ctx.answerCallbackQuery()
    const userId = ctx.from.id
    state.set(userId, { step: 'amount' })
    await ctx.editMessageText(
      '💰 Enter the amount of POL to deposit _(min 1 POL)_:',
      { parse_mode: 'Markdown', reply_markup: new InlineKeyboard().text('❌ Cancel', 'nav:start') },
    )
  })

  // ── Handle confirm button ─────────────────────────────────────────────

  bot.callbackQuery('deposit:confirm', async (ctx) => {
    await ctx.answerCallbackQuery()

    const userId = ctx.from.id
    const s      = state.get(userId)
    if (!s?.amount) {
      await ctx.editMessageText('⚠️ Session lost. Please run /deposit again.')
      return
    }
    state.delete(userId)

    const user = await requireWallet(ctx)
    if (!user) return

    const amountWei = parseEther(s.amount)
    if (amountWei < MIN_INVEST_WEI) {
      await ctx.editMessageText('❌ Minimum deposit is 1 POL. Run /deposit again.')
      return
    }

    await ctx.editMessageText(
      `📤 *Sending to your wallet...*\n\n` +
      `Amount: \`${s.amount} POL\`\n` +
      `Referral: \`${s.refCode ?? 0}\`\n\n` +
      `✅ *Approve the transaction in MetaMask / your wallet.*`,
      { parse_mode: 'Markdown' },
    )

    const caller = createCaller(BigInt(userId))
    const dbTx   = await caller.user.createTransaction({
      telegramId: BigInt(userId),
      type:       'DEPOSIT',
      amountWei:  amountWei.toString(),
    })

    const calldata = encodeDeposit(s.refCode ?? 0)
    const tx       = buildContractTx(user.walletAddress, calldata, amountWei)

    try {
      const txHash = await sendWalletConnectTx(user.wcTopic, tx)
      await caller.user.updateTransaction({ id: dbTx.id, txHash, status: 'CONFIRMED' })

      await ctx.editMessageText(
        `🎉 *Deposit Successful!*\n\n` +
        `Amount: \`${s.amount} POL\`\n` +
        `Tx: [View on PolygonScan](${txLink(txHash)})\n\n` +
        `You are now earning *5% daily ROI!*`,
        {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard()
            .text('📊 Dashboard', 'nav:dashboard').row()
            .text('🎁 My Referral Link', 'action:referral'),
        },
      )
    } catch (err: unknown) {
      await caller.user.updateTransaction({ id: dbTx.id, status: 'FAILED' })
      await ctx.editMessageText(
        `❌ *Transaction rejected or failed.*\n\`${err instanceof Error ? err.message : String(err)}\``,
        { parse_mode: 'Markdown', reply_markup: backToMenuKeyboard() },
      )
    }
  })

  // ── Text message handler for multi-step flow ──────────────────────────

  bot.on('message:text', async (ctx, next) => {
    const userId = ctx.from?.id
    if (!userId) return next()
    const s = state.get(userId)
    if (!s) return next()

    const text = ctx.message.text.trim()

    // ── Step 1: amount ────────────────────────────────────────────────
    if (s.step === 'amount') {
      const num = parseFloat(text)
      if (isNaN(num) || num < 1) {
        await ctx.reply('❌ Invalid amount. Enter a number ≥ 1 (e.g. `5` or `10.5`):', {
          parse_mode: 'Markdown',
        })
        return
      }
      state.set(userId, { step: 'refcode', amount: num.toString() })
      await ctx.reply(
        `Got it — *${num} POL*\n\nDo you have a referral code? Enter it, or type *0* to skip:`,
        { parse_mode: 'Markdown', reply_markup: new InlineKeyboard().text('Skip (no referral)', 'deposit:skipref') },
      )
      return
    }

    // ── Step 2: referral code ─────────────────────────────────────────
    if (s.step === 'refcode') {
      const code = parseInt(text, 10)
      if (isNaN(code) || code < 0) {
        await ctx.reply('❌ Enter a valid referral code number, or 0 to skip:')
        return
      }
      state.set(userId, { ...s, step: 'confirm', refCode: code })
      await ctx.reply(
        `📋 *Confirm Deposit*\n\n` +
        `Amount:   \`${s.amount} POL\`\n` +
        `Referral: \`${code === 0 ? 'None' : code}\`\n\n` +
        `This will open a signing request in your wallet.`,
        { parse_mode: 'Markdown', reply_markup: confirmKeyboard(s.amount!, code) },
      )
      return
    }

    return next()
  })

  // Skip referral inline button
  bot.callbackQuery('deposit:skipref', async (ctx) => {
    await ctx.answerCallbackQuery()
    const userId = ctx.from.id
    const s      = state.get(userId)
    if (!s?.amount) return

    state.set(userId, { ...s, step: 'confirm', refCode: 0 })
    await ctx.editMessageText(
      `📋 *Confirm Deposit*\n\nAmount:   \`${s.amount} POL\`\nReferral: None\n\nThis will open a signing request in your wallet.`,
      { parse_mode: 'Markdown', reply_markup: confirmKeyboard(s.amount, 0) },
    )
  })
}
