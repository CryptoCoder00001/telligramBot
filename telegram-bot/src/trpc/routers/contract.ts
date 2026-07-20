import { z } from 'zod'
import { router, publicProcedure } from '../trpc'
import {
  getContractBalance,
  getUserInfo,
  getUserDividends,
} from '../../web3/contract'
import type { Address } from 'viem'

export const contractRouter = router({
  balance: publicProcedure
    .query(() => getContractBalance()),

  userInfo: publicProcedure
    .input(z.object({ address: z.string() }))
    .query(({ input }) => getUserInfo(input.address as Address)),

  dividends: publicProcedure
    .input(z.object({ address: z.string() }))
    .query(({ input }) => getUserDividends(input.address as Address)),
})
