import type { Context } from 'grammy'
import { createCaller } from '../../trpc/caller'

/**
 * Auto-registers every new Telegram user in the DB on their first message.
 */
export async function authMiddleware(ctx: Context, next: () => Promise<void>) {
  if (!ctx.from) return next()

  const caller = createCaller(BigInt(ctx.from.id))
  await caller.user.upsert({
    telegramId: BigInt(ctx.from.id),
    username:   ctx.from.username,
    firstName:  ctx.from.first_name,
  })

  return next()
}
