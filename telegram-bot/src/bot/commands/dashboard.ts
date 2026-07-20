import type { Bot, Context } from 'grammy'
import { sendStartScreen } from './start'

/**
 * /dashboard just re-uses the smart start screen which shows the
 * full dashboard when the user is connected + invested.
 */
export function registerDashboard(bot: Bot<Context>) {
  bot.command('dashboard', async (ctx) => {
    await sendStartScreen(ctx)
  })
}
