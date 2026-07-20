import { createPublicClient, http } from 'viem'
import { polygon } from 'viem/chains'
import { config } from '../config'

export const publicClient = createPublicClient({
  chain: polygon,
  transport: http(config.POLYGON_RPC_URL),
})
