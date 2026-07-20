import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  BOT_TOKEN: z.string().min(1, 'BOT_TOKEN is required'),
  CONTRACT_ADDRESS: z.string().startsWith('0x', 'CONTRACT_ADDRESS must start with 0x'),
  OWNER_TELEGRAM_ID: z.string().transform(Number),
  WALLETCONNECT_PROJECT_ID: z.string().min(1, 'WALLETCONNECT_PROJECT_ID is required'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  POLYGON_RPC_URL: z.string().url().default('https://polygon-rpc.com'),
})

const parsed = envSchema.safeParse(process.env)
if (!parsed.success) {
  console.error('❌ Invalid environment variables:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const config = parsed.data

export const CHAIN_ID = 137 // Polygon Mainnet
export const CHAIN_ID_HEX = '0x89'
export const WC_CHAIN = 'eip155:137'
export const NATIVE_DECIMALS = 18
export const MIN_INVEST_WEI = BigInt('1000000000000000000') // 1 POL
