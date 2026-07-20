import { z } from 'zod'
import { router, publicProcedure } from '../trpc'
import { disconnectSession } from '../../web3/walletconnect'

export const walletRouter = router({
  disconnect: publicProcedure
    .input(z.object({ telegramId: z.bigint() }))
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.prisma.user.findUnique({ where: { telegramId: input.telegramId } })
      if (user?.wcTopic) {
        await disconnectSession(user.wcTopic)
      }
      await ctx.prisma.user.update({
        where: { telegramId: input.telegramId },
        data:  { walletAddress: null, wcTopic: null, wcSessionJson: undefined },
      })
      return { success: true }
    }),
})
