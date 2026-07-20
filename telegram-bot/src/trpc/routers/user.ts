import { z } from 'zod'
import { router, publicProcedure } from '../trpc'

export const userRouter = router({
  // Upsert a Telegram user on first /start
  upsert: publicProcedure
    .input(
      z.object({
        telegramId: z.bigint(),
        username:   z.string().optional(),
        firstName:  z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.user.upsert({
        where:  { telegramId: input.telegramId },
        update: { username: input.username, firstName: input.firstName },
        create: {
          telegramId: input.telegramId,
          username:   input.username,
          firstName:  input.firstName,
        },
      })
    }),

  // Get a user by Telegram ID
  getByTelegramId: publicProcedure
    .input(z.object({ telegramId: z.bigint() }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.user.findUnique({ where: { telegramId: input.telegramId } })
    }),

  // Save WalletConnect session after successful connection
  saveWalletSession: publicProcedure
    .input(
      z.object({
        telegramId:    z.bigint(),
        walletAddress: z.string(),
        wcTopic:       z.string(),
        wcSessionJson: z.record(z.unknown()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.user.update({
        where: { telegramId: input.telegramId },
        data: {
          walletAddress: input.walletAddress,
          wcTopic:       input.wcTopic,
          wcSessionJson: input.wcSessionJson,
        },
      })
    }),

  // Clear WalletConnect session (disconnect)
  clearWalletSession: publicProcedure
    .input(z.object({ telegramId: z.bigint() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.user.update({
        where: { telegramId: input.telegramId },
        data: {
          walletAddress: null,
          wcTopic:       null,
          wcSessionJson: undefined,
        },
      })
    }),

  // Save referral code discovered from on-chain data
  saveReferralCode: publicProcedure
    .input(z.object({ telegramId: z.bigint(), referralCode: z.number() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.user.update({
        where: { telegramId: input.telegramId },
        data:  { referralCode: input.referralCode },
      })
    }),

  // Record a transaction
  createTransaction: publicProcedure
    .input(
      z.object({
        telegramId: z.bigint(),
        type:       z.enum(['DEPOSIT', 'WITHDRAW_PROFIT', 'CLAIM_REFERRAL']),
        amountWei:  z.string(),
        txHash:     z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = await ctx.prisma.user.findUnique({ where: { telegramId: input.telegramId } })
      if (!user) throw new Error('User not found')
      return ctx.prisma.transaction.create({
        data: {
          userId:    user.id,
          type:      input.type,
          amountWei: input.amountWei,
          txHash:    input.txHash,
          status:    'PENDING',
        },
      })
    }),

  // Update a transaction status + hash
  updateTransaction: publicProcedure
    .input(
      z.object({
        id:     z.number(),
        txHash: z.string().optional(),
        status: z.enum(['PENDING', 'CONFIRMED', 'FAILED']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.transaction.update({
        where: { id: input.id },
        data:  { txHash: input.txHash, status: input.status },
      })
    }),

  // Get recent transactions for a user
  getTransactions: publicProcedure
    .input(z.object({ telegramId: z.bigint(), limit: z.number().default(10) }))
    .query(async ({ ctx, input }) => {
      const user = await ctx.prisma.user.findUnique({ where: { telegramId: input.telegramId } })
      if (!user) return []
      return ctx.prisma.transaction.findMany({
        where:   { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take:    input.limit,
      })
    }),
})
