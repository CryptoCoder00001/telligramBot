import { router } from './trpc'
import { userRouter }     from './routers/user'
import { contractRouter } from './routers/contract'
import { walletRouter }   from './routers/wallet'

export const appRouter = router({
  user:     userRouter,
  contract: contractRouter,
  wallet:   walletRouter,
})

export type AppRouter = typeof appRouter
