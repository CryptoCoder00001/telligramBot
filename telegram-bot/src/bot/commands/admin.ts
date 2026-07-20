import type { Bot, Context } from 'grammy'
import { getAddress } from 'viem'
import { sendWalletConnectTx, buildContractTx } from '../../web3/walletconnect'
import { encodeSetDailyROI, encodeClaim, CONTRACT_ADDRESS } from '../../web3/contract'
import { createCaller } from '../../trpc/caller'
import { requireWallet, txLink } from '../utils'
import { config } from '../../config'

/** Guard: only allow the owner's Telegram ID */
async function requireOwner(ctx: Context) {
  if (ctx.from?.id !== config.OWNER_TELEGRAM_ID) {
    await ctx.reply('⛔ Owner-only command.')
    return false
  }
  return true
}

export function registerAdmin(bot: Bot<Context>) {
  // /setroi <bps>  e.g. /setroi 500 = 5%
  bot.command('setroi', async (ctx) => {
    if (!(await requireOwner(ctx))) return
    const user = await requireWallet(ctx)
    if (!user) return

    const args = ctx.match?.trim()
    const bps  = parseInt(args ?? '', 10)
    if (isNaN(bps) || bps < 0 || bps > 10000) {
      await ctx.reply('Usage: /setroi <bps>  (e.g. 500 = 5%, max 10000 = 100%)')
      return
    }

    const calldata = encodeSetDailyROI(bps)
    const tx       = buildContractTx(user.walletAddress, calldata)

    const msg = await ctx.reply(`📤 Sending setDailyROI(${bps}) — approve in your wallet...`)
    try {
      const txHash = await sendWalletConnectTx(user.wcTopic, tx)
      await ctx.api.editMessageText(
        ctx.chat!.id,
        msg.message_id,
        `✅ Daily ROI updated to ${bps / 100}%\nTx: [PolygonScan](${txLink(txHash)})`,
        { parse_mode: 'Markdown' },
      )
    } catch (err) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        msg.message_id,
        `❌ Failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  })

  // /claim <address> <amount>  — withdraw POL from contract to any address
  bot.command('claim', async (ctx) => {
    if (!(await requireOwner(ctx))) return
    const user = await requireWallet(ctx)
    if (!user) return

    const parts = (ctx.match ?? '').trim().split(/\s+/)
    if (parts.length !== 2) {
      await ctx.reply('Usage: /claim <address> <amount_in_POL>')
      return
    }

    let toAddr: `0x${string}`
    try { toAddr = getAddress(parts[0]) as `0x${string}` }
    catch { await ctx.reply('❌ Invalid address.'); return }

    const amountEther = parts[1]
    if (isNaN(parseFloat(amountEther))) {
      await ctx.reply('❌ Invalid amount.')
      return
    }

    const calldata = encodeClaim(toAddr, amountEther)
    const tx       = buildContractTx(user.walletAddress, calldata)

    const msg = await ctx.reply(`📤 Sending claim(${toAddr}, ${amountEther} POL) — approve in wallet...`)
    try {
      const txHash = await sendWalletConnectTx(user.wcTopic, tx)
      await ctx.api.editMessageText(
        ctx.chat!.id,
        msg.message_id,
        `✅ Claimed ${amountEther} POL to \`${toAddr}\`\nTx: [PolygonScan](${txLink(txHash)})`,
        { parse_mode: 'Markdown' },
      )
    } catch (err) {
      await ctx.api.editMessageText(
        ctx.chat!.id,
        msg.message_id,
        `❌ Failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  })

  // /contractinfo — admin overview
  bot.command('contractinfo', async (ctx) => {
    if (!(await requireOwner(ctx))) return
    const caller = createCaller(BigInt(ctx.from!.id))
    const balance = await caller.contract.balance()
    await ctx.reply(
      `🏦 *Contract Info*\n\n` +
      `Address: \`${CONTRACT_ADDRESS}\`\n` +
      `Balance: \`${fmt(balance)} POL\``,
      { parse_mode: 'Markdown' },
    )
  })
}
