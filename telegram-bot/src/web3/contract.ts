import { formatEther, getAddress, type Address } from 'viem'
import { AQPOL_ABI } from './abi'
import { publicClient } from './client'
import { config } from '../config'

const CONTRACT = getAddress(config.CONTRACT_ADDRESS) as Address

// ── Helpers ────────────────────────────────────────────────────────────────

function read<T>(functionName: string, args: unknown[] = []) {
  return publicClient.readContract({
    address: CONTRACT,
    abi: AQPOL_ABI,
    functionName: functionName as never,
    args: args as never,
  }) as Promise<T>
}

// ── Public reads ───────────────────────────────────────────────────────────

export async function getContractBalance(): Promise<string> {
  const raw = await read<bigint>('contractBalance')
  return formatEther(raw)
}

export interface UserInfo {
  id: bigint
  referralCode: bigint
  referrerCode: bigint
  referrer: Address
  totalDeposit: string
  totalWithdraw: string
  totalBonus: string
  totalReferralRewards: string
}

export async function getUserInfo(address: Address): Promise<UserInfo> {
  const result = await read<[bigint, bigint, bigint, Address, bigint, bigint, bigint, bigint]>(
    'getUserInfo',
    [address],
  )
  return {
    id:                   result[0],
    referralCode:         result[1],
    referrerCode:         result[2],
    referrer:             result[3],
    totalDeposit:         formatEther(result[4]),
    totalWithdraw:        formatEther(result[5]),
    totalBonus:           formatEther(result[6]),
    totalReferralRewards: formatEther(result[7]),
  }
}

export async function getUserDividends(address: Address): Promise<string> {
  const raw = await read<bigint>('getUserDividends', [address])
  return formatEther(raw)
}

// ── Calldata encoders for WalletConnect tx requests ────────────────────────

import { encodeFunctionData, parseEther } from 'viem'

export function encodeDeposit(refCode: number): `0x${string}` {
  return encodeFunctionData({
    abi: AQPOL_ABI,
    functionName: 'deposit',
    args: [BigInt(refCode)],
  })
}

export function encodeWithdrawProfit(): `0x${string}` {
  return encodeFunctionData({ abi: AQPOL_ABI, functionName: 'withdrawProfit' })
}

export function encodeClaimReferralRewards(): `0x${string}` {
  return encodeFunctionData({ abi: AQPOL_ABI, functionName: 'claimReferralRewards' })
}

export function encodeSetDailyROI(bps: number): `0x${string}` {
  return encodeFunctionData({
    abi: AQPOL_ABI,
    functionName: 'setDailyROI',
    args: [BigInt(bps)],
  })
}

export function encodeClaim(to: Address, amountEther: string): `0x${string}` {
  return encodeFunctionData({
    abi: AQPOL_ABI,
    functionName: 'claim',
    args: [to, parseEther(amountEther)],
  })
}

export { CONTRACT as CONTRACT_ADDRESS }
