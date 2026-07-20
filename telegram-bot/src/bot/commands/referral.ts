import type { Bot, Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { sendWalletConnectTx, buildContractTx } from '../../web3/walletconnect'
import { encodeClaimReferralRewards } from '../../web3/contract'
import { createCaller } from '../../trpc/caller'
import { requireWallet, txLink, fmt, backToMenuKeyboard } from '../utils'

async function showReferralScreen(ctx: Context, editMsg = false) {
  const user = await requireWallet(ctx)
  if (!user) return

  const caller = createCaller(BigInt(ctx.from!.id))
  let info: Awaited<ReturnType<typeof caller.contract.userInfo>>
  try {
    info = await caller.contract.userInfo({ address: user.walletAddress })
  } catch {
    await ctx.reply('❌ Failed to fetch referral info. Try again.')
    return
  }

  if (info.id === BigInt(0)) {
    const msg = '⚠️ *Make a deposit first* to receive a referral code and start earning referral rewards.'
    return editMsg
      ? ctx.editMessageText(msg, { parse_mode: 'Markdown', reply_markup: new InlineKeyboard().text('💰 Invest Now', 'action:deposit') })
      : ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: new InlineKeyboard().text('💰 Invest Now', 'action:deposit') })
  }

  const refCode  = Number(info.referralCode)
  const botInfo  = await ctx.api.getMe()
  const refLink  = `https://t.me/${botInfo.username}?start=${refCode}`
  const canClaim = parseFloat(info.totalBonus) > 0

  const text =
    `🎁 *Referral Program*\n\n` +
    `Your code: \`${refCode}\`\n` +
    `Share link: \`${refLink}\`\n\n` +
    `*Reward tiers (of referral's deposit):*\n` +
    `• Level 1: 10% | Level 2: 5%\n` +
    `• Level 3: 3%  | Level 4: 2%\n\n` +
    `📊 *Your Stats:*\n` +
    `💰 Total Earned:  \`${fmt(info.totalReferralRewards)} POL\`\n` +
    `⏳ Claimable Now: \`${fmt(info.totalBonus)} POL\``

  const kb = new InlineKeyboard()
  if (canClaim) {
    kb.text(`🎁 Claim ${fmt(info.totalBonus)} POL`, 'referral:claim').row()
  }
  kb.text('📊 Dashboard', 'nav:dashboard').text('🏠 Menu', 'nav:start')

  return editMsg
    ? ctx.editMessageText(text, { parse_mode: 'Markdown', reply_markup: kb })
    : ctx.reply(text, { parse_mode: 'Markdown', reply_markup: kb })
}

export function registerReferral(bot: Bot<Context>) {
  bot.command('referral', (ctx) => showReferralScreen(ctx))

  bot.callbackQuery('action:referral', async (ctx) => {
    await ctx.answerCallbackQuery()
    await showReferralScreen(ctx, true)
  })

  bot.callbackQuery('referral:claim', async (ctx) => {
    await ctx.answerCallbackQuery()

    const user = await requireWallet(ctx)
    if (!user) return

    const caller = createCaller(BigInt(ctx.from.id))
    const info   = await caller.contract.userInfo({ address: user.walletAddress })

    if (parseFloat(info.totalBonus) <= 0) {
      await ctx.editMessageText('⏳ Nothing to claim right now.', {
        reply_markup: backToMenuKeyboard(),
      })
      return
    }

    await ctx.editMessageText(
      `📤 *Claiming referral rewards...*\n\nApprove in your wallet.`,
      { parse_mode: 'Markdown' },
    )

    const calldata = encodeClaimReferralRewards()
    const tx       = buildContractTx(user.walletAddress, calldata)

    const dbTx = await caller.user.createTransaction({
      telegramId: BigInt(ctx.from.id),
      type:       'CLAIM_REFERRAL',
      amountWei:  '0',
    })

    try {
      const txHash = await sendWalletConnectTx(user.wcTopic, tx)
      await caller.user.updateTransaction({ id: dbTx.id, txHash, status: 'CONFIRMED' })

      await ctx.editMessageText(
        `✅ *Referral Rewards Claimed!*\n\n` +
        `Amount: ~\`${fmt(info.totalBonus)} POL\`\n` +
        `Tx: [View on PolygonScan](${txLink(txHash)})`,
        {
          parse_mode: 'Markdown',
          reply_markup: new InlineKeyboard().text('📊 Dashboard', 'nav:dashboard'),
        },
      )
    } catch (err: unknown) {
      await caller.user.updateTransaction({ id: dbTx.id, status: 'FAILED' })
      await ctx.editMessageText(
        `❌ *Claim failed.*\n\`${err instanceof Error ? err.message : String(err)}\``,
        { parse_mode: 'Markdown', reply_markup: backToMenuKeyboard() },
      )
    }
  })
}
