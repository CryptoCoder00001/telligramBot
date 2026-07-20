/**
 * Internal tRPC caller — used by bot commands instead of HTTP.
 * Pass the Telegram user's ID so procedures can resolve the calling user.
 */
import { appRouter } from './router'
import { createContext } from './context'

export function createCaller(telegramId?: bigint) {
  return appRouter.createCaller(createContext(telegramId))
}
