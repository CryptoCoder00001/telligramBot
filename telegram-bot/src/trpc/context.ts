import type { PrismaClient } from '@prisma/client'
import { prisma } from '../db/prisma'

export interface Context {
  prisma: PrismaClient
  telegramId?: bigint
}

export function createContext(telegramId?: bigint): Context {
  return { prisma, telegramId }
}
