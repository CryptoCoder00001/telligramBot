import type { Context } from 'grammy'
import { InlineKeyboard } from 'grammy'
import { createCaller } from '../trpc/caller'
import { isSessionActive } from '../web3/walletconnect'
import { prisma } from '../db/prisma'

export const POLYGONSCAN = 'https://polygonscan.com/tx'

export function txLink(hash: string) {
  return `${POLYGONSCAN}/${hash}`
}

export function fmt(ether: string | number) {
  return parseFloat(String(ether)).toFixed(4)
}

export function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

// ── Fetch DB user ──────────────────────────────────────────────────────────

export async function getDbUser(telegramId: number) {
  return prisma.user.findUnique({ where: { telegramId: BigInt(telegramId) } })
}

// ── Check wallet session validity, auto-clear if expired ──────────────────

export async function checkSession(telegramId: number) {
  const user = await getDbUser(telegramId)
  if (!user) return { user: null, sessionOk: false }

  if (!user.wcTopic || !user.walletAddress) {
    return { user, sessionOk: false }
  }

  const active = await isSessionActive(user.wcTopic)
  if (!active) {
    // Auto-clear stale session so user sees reconnect prompt
    await prisma.user.update({
      where: { telegramId: BigInt(telegramId) },
      data:  { wcTopic: null, wcSessionJson: undefined, walletAddress: null },
    })
    return { user: { ...user, wcTopic: null, walletAddress: null }, sessionOk: false }
  }

  return { user, sessionOk: true }
}

// ── requireWallet: reply with prompt if not connected ─────────────────────

export async function requireWallet(ctx: Context) {
  if (!ctx.from) return null
  const { user, sessionOk } = await checkSession(ctx.from.id)

  if (!user) {
    await ctx.reply('Please /start the bot first.')
    return null
  }

  if (!sessionOk) {
    await ctx.reply(
      '⚠️ *Wallet not connected* (or session expired).\nTap below to reconnect:',
      {
        parse_mode: 'Markdown',
        reply_markup: new InlineKeyboard().text('🔗 Connect Wallet', 'action:connect'),
      },
    )
    return null
  }

  return user as typeof user & { walletAddress: string; wcTopic: string }
}

// ── Keyboards ──────────────────────────────────────────────────────────────

export const mainMenuKeyboard = (invested: boolean) =>
  invested
    ? new InlineKeyboard()
        .text('📊 Dashboard', 'nav:dashboard').row()
        .text('💰 Deposit', 'action:deposit').text('💸 Withdraw', 'action:withdraw').row()
        .text('🎁 Referral', 'action:referral').text('🔌 Disconnect', 'action:disconnect')
    : new InlineKeyboard()
        .text('💰 Invest Now', 'action:deposit').row()
        .text('📊 View Contract Stats', 'nav:stats').row()
        .text('🔌 Disconnect', 'action:disconnect')

export const backToMenuKeyboard = () =>
  new InlineKeyboard().text('🏠 Main Menu', 'nav:start')

export const dashboardKeyboard = () =>
  new InlineKeyboard()
    .text('💰 Deposit', 'action:deposit').text('💸 Withdraw', 'action:withdraw').row()
    .text('🎁 Referral', 'action:referral').text('🔄 Refresh', 'nav:dashboard').row()
    .text('🏠 Menu', 'nav:start')
