import './config' // validates .env at startup — exits if any var is missing
import { getSignClient } from './web3/walletconnect'
import { prisma } from './db/prisma'
import { createBot } from './bot'

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log('  AQPOL Telegram Bot — Starting Up')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

  // 1. Database
  await prisma.$connect()
  console.log('✅ MySQL connected')

  // 2. WalletConnect — restores persisted sessions from disk automatically
  const wc       = await getSignClient()
  const sessions = wc.session.getAll()
  console.log(`✅ WalletConnect ready (${sessions.length} session(s) restored)`)

  // 3. Telegram bot
  const bot = createBot()
  await bot.start({
    onStart: (info) => {
      console.log(`✅ Bot live: @${info.username}`)
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    },
  })
}

main().catch((err) => {
  console.error('❌ Fatal startup error:', err)
  process.exit(1)
})
