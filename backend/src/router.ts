import { z } from 'zod';
import { publicProcedure, router } from './trpc';
import { PrismaClient } from '@prisma/client';
import { ethers } from 'ethers';

const prisma = new PrismaClient();

// Smart Contract ABI (Updated based on your contract)
const AQPOL_ABI = [{"inputs":[],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[{"internalType":"address payable","name":"to","type":"address"},{"internalType":"uint256","name":"amount","type":"uint256"}],"name":"claim","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"claimReferralRewards","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"contractBalance","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"refCode","type":"uint256"}],"name":"deposit","outputs":[],"stateMutability":"payable","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserDividends","outputs":[{"internalType":"uint256","name":"totalProfit","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserInfo","outputs":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"","type":"uint256"}],"name":"referralCodeToAddress","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"newROI","type":"uint256"}],"name":"setDailyROI","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"","type":"address"}],"name":"users","outputs":[{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"withdrawProfit","outputs":[],"stateMutability":"nonpayable","type":"function"},{"stateMutability":"payable","type":"receive"}];

const CONTRACT_ADDRESS = "0x69099341693CE32d6E9e7AF46397Da4416EA0841";
const RPC_URL = "https://polygon-rpc.com";

// Initialize provider and contract
const provider = new ethers.JsonRpcProvider(RPC_URL);
const contract = new ethers.Contract(CONTRACT_ADDRESS, AQPOL_ABI, provider);

// Validation schemas
const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Invalid address format");

export const appRouter = router({
  // Connect wallet and sync user data
  connectWallet: publicProcedure
    .input(z.object({ address: addressSchema }))
    .mutation(async ({ input }) => {
      try {
        // Sync user data from blockchain
        const blockchainData = await getBlockchainUserData(input.address);
        
        let user = await prisma.user.findUnique({
          where: { address: input.address.toLowerCase() }
        });

        if (!user) {
          // Create new user in database
          user = await prisma.user.create({
            data: {
              address: input.address.toLowerCase(),
              blockchainId: parseInt(blockchainData?.id || '0'),
              referralCode: generateReferralCode(),
              referrer: blockchainData?.referrer || null
            }
          });
        } else {
          // Update existing user with blockchain data
          user = await prisma.user.update({
            where: { address: input.address.toLowerCase() },
            data: {
              blockchainId: parseInt(blockchainData?.id || '0'),
              referrer: blockchainData?.referrer || user.referrer
            }
          });
        }

        return {
          success: true,
          data: {
            user,
            blockchainData
          }
        };
      } catch (error) {
        console.error('Error connecting wallet:', error);
        return {
          success: false,
          error: 'Failed to connect wallet'
        };
      }
    }),

  // Process deposit with referral handling
  processDeposit: publicProcedure
    .input(z.object({
      address: addressSchema,
      amount: z.number().min(1),
      referralCode: z.string().optional(),
      txHash: z.string()
    }))
    .mutation(async ({ input }) => {
      return await prisma.$transaction(async (tx) => {
        try {
          // Get or create user
          let user = await tx.user.findUnique({
            where: { address: input.address.toLowerCase() }
          });

          if (!user) {
            user = await tx.user.create({
              data: {
                address: input.address.toLowerCase(),
                referralCode: generateReferralCode()
              }
            });
          }

          // Handle referral logic
          let finalReferralCode = input.referralCode;
          if (!finalReferralCode) {
            // Check if user came from referral link (stored in localStorage/cookies)
            // This would be handled by the frontend
          }

          // Record deposit in database
          const deposit = await tx.deposit.create({
            data: {
              amount: input.amount,
              userAddress: input.address.toLowerCase(),
              txHash: input.txHash,
              referralCode: finalReferralCode,
              status: 'completed'
            }
          });

          // Update user total deposit
          await tx.user.update({
            where: { address: input.address.toLowerCase() },
            data: {
              totalDeposit: { increment: input.amount }
            }
          });

          // Update contract stats
          await updateContractStats(tx, { depositAmount: input.amount });

          // If referral code exists, create referral relationship
          if (finalReferralCode) {
            const referrerUser = await tx.user.findFirst({
              where: { referralCode: finalReferralCode }
            });

            if (referrerUser && referrerUser.address !== input.address.toLowerCase()) {
              await tx.referral.create({
                data: {
                  referrerId: referrerUser.address,
                  refereeId: input.address.toLowerCase(),
                  level: 1,
                  commission: 0, // Will be updated when commission is claimed
                  claimed: false
                }
              });
            }
          }

          return {
            success: true,
            data: {
              deposit,
              message: 'Deposit processed successfully'
            }
          };
        } catch (error) {
          console.error('Deposit processing error:', error);
          throw new Error('Failed to process deposit');
        }
      });
    }),

  // Get user's available dividends from blockchain
  getAvailableDividends: publicProcedure
    .input(z.object({ address: addressSchema }))
    .query(async ({ input }) => {
      try {
        const dividends = await contract.getUserDividends(input.address);
        return {
          success: true,
          data: {
            availableDividends: ethers.formatEther(dividends)
          }
        };
      } catch (error) {
        console.error('Error fetching dividends:', error);
        return {
          success: false,
          error: 'Failed to fetch available dividends',
          data: { availableDividends: '0' }
        };
      }
    }),

  // Withdraw profits (triggers MetaMask transaction)
  prepareWithdrawProfit: publicProcedure
    .input(z.object({ address: addressSchema }))
    .mutation(async ({ input }) => {
      try {
        // Check available dividends
        const dividends = await contract.getUserDividends(input.address);
        const dividendAmount = parseFloat(ethers.formatEther(dividends));

        if (dividendAmount <= 0) {
          return {
            success: false,
            error: 'No dividends available to withdraw'
          };
        }

        // Create pending transaction record
        const pendingTx = await prisma.pendingTransaction.create({
          data: {
            type: 'withdraw',
            userAddress: input.address.toLowerCase(),
            amount: dividendAmount,
            status: 'pending'
          }
        });

        return {
          success: true,
          data: {
            pendingTx,
            amount: dividendAmount,
            message: 'Please confirm the withdrawal transaction in MetaMask'
          }
        };
      } catch (error) {
        console.error('Error preparing withdrawal:', error);
        return {
          success: false,
          error: 'Failed to prepare withdrawal'
        };
      }
    }),

  // Confirm withdrawal transaction
  confirmWithdrawProfit: publicProcedure
    .input(z.object({
      address: addressSchema,
      txHash: z.string(),
      amount: z.number()
    }))
    .mutation(async ({ input }) => {
      return await prisma.$transaction(async (tx) => {
        try {
          // Update pending transaction
          await tx.pendingTransaction.updateMany({
            where: {
              userAddress: input.address.toLowerCase(),
              type: 'withdraw',
              status: 'pending'
            },
            data: {
              status: 'completed',
              txHash: input.txHash
            }
          });

          // Record reward claim
          const reward = await tx.reward.create({
            data: {
              amount: input.amount,
              userAddress: input.address.toLowerCase(),
              type: 'dividend',
              claimed: true,
              txHash: input.txHash
            }
          });

          // Update user total reward
          await tx.user.update({
            where: { address: input.address.toLowerCase() },
            data: {
              totalReward: { increment: input.amount }
            }
          });

          // Update contract stats
          await updateContractStats(tx, { rewardAmount: input.amount });

          return {
            success: true,
            data: {
              reward,
              message: 'Withdrawal confirmed successfully'
            }
          };
        } catch (error) {
          console.error('Error confirming withdrawal:', error);
          throw new Error('Failed to confirm withdrawal');
        }
      });
    }),

  // Claim referral rewards (triggers MetaMask transaction)
  prepareClaimReferralRewards: publicProcedure
    .input(z.object({ address: addressSchema }))
    .mutation(async ({ input }) => {
      try {
        // Get referral bonus from blockchain
        const userInfo = await contract.getUserInfo(input.address);
        const referralBonus = parseFloat(ethers.formatEther(userInfo[6])); // totalBonus

        if (referralBonus <= 0) {
          return {
            success: false,
            error: 'No referral rewards available to claim'
          };
        }

        // Create pending transaction record
        const pendingTx = await prisma.pendingTransaction.create({
          data: {
            type: 'claim_referral',
            userAddress: input.address.toLowerCase(),
            amount: referralBonus,
            status: 'pending'
          }
        });

        return {
          success: true,
          data: {
            pendingTx,
            amount: referralBonus,
            message: 'Please confirm the referral rewards claim in MetaMask'
          }
        };
      } catch (error) {
        console.error('Error preparing referral claim:', error);
        return {
          success: false,
          error: 'Failed to prepare referral rewards claim'
        };
      }
    }),

  // Confirm referral rewards claim
  confirmClaimReferralRewards: publicProcedure
    .input(z.object({
      address: addressSchema,
      txHash: z.string(),
      amount: z.number()
    }))
    .mutation(async ({ input }) => {
      return await prisma.$transaction(async (tx) => {
        try {
          // Update pending transaction
          await tx.pendingTransaction.updateMany({
            where: {
              userAddress: input.address.toLowerCase(),
              type: 'claim_referral',
              status: 'pending'
            },
            data: {
              status: 'completed',
              txHash: input.txHash
            }
          });

          // Record commission claim
          const reward = await tx.reward.create({
            data: {
              amount: input.amount,
              userAddress: input.address.toLowerCase(),
              type: 'referral',
              claimed: true,
              txHash: input.txHash
            }
          });

          // Update user total commission
          await tx.user.update({
            where: { address: input.address.toLowerCase() },
            data: {
              totalCommission: { increment: input.amount }
            }
          });

          // Update referral records as claimed
          await tx.referral.updateMany({
            where: {
              referrerId: input.address.toLowerCase(),
              claimed: false
            },
            data: {
              claimed: true
            }
          });

          return {
            success: true,
            data: {
              reward,
              message: 'Referral rewards claimed successfully'
            }
          };
        } catch (error) {
          console.error('Error confirming referral claim:', error);
          throw new Error('Failed to confirm referral rewards claim');
        }
      });
    }),

  // Get comprehensive user data
  getUser: publicProcedure
    .input(z.object({ address: addressSchema }))
    .query(async ({ input }) => {
      try {
        const [blockchainData, dbData, referralStats, availableDividends] = await Promise.allSettled([
          getBlockchainUserData(input.address),
          prisma.user.findUnique({
            where: { address: input.address.toLowerCase() },
            include: {
              deposits: {
                orderBy: { createdAt: 'desc' },
                take: 10
              },
              rewards: {
                orderBy: { createdAt: 'desc' },
                take: 10
              },
              referralsGiven: {
                include: {
                  referee: {
                    select: {
                      address: true,
                      totalDeposit: true,
                      createdAt: true
                    }
                  }
                },
                orderBy: { createdAt: 'desc' },
                take: 20
              }
            }
          }),
          prisma.referral.aggregate({
            where: { referrerId: input.address.toLowerCase() },
            _sum: { commission: true },
            _count: { id: true }
          }),
          contract.getUserDividends(input.address)
        ]);

        const blockchainResult = blockchainData.status === 'fulfilled' ? blockchainData.value : null;
        const dbResult = dbData.status === 'fulfilled' ? dbData.value : null;
        const referralResult = referralStats.status === 'fulfilled' ? referralStats.value : null;
        const dividendsResult = availableDividends.status === 'fulfilled' ? 
          ethers.formatEther(availableDividends.value) : '0';

        return {
          success: true,
          data: {
            address: input.address,
            // Blockchain data
            id: blockchainResult?.id || '0',
            referralCode: blockchainResult?.referralCode || '0',
            referrerCode: blockchainResult?.referrerCode || '0',
            referrer: blockchainResult?.referrer || null,
            totalDeposit: blockchainResult?.totalDeposit || '0',
            totalWithdraw: blockchainResult?.totalWithdraw || '0',
            totalBonus: blockchainResult?.totalBonus || '0',
            totalReferralRewards: blockchainResult?.totalReferralRewards || '0',
            availableDividends: dividendsResult,
            // Database data
            dbTotalDeposit: dbResult?.totalDeposit || 0,
            dbTotalReward: dbResult?.totalReward || 0,
            dbTotalCommission: dbResult?.totalCommission || 0,
            deposits: dbResult?.deposits || [],
            rewards: dbResult?.rewards || [],
            referrals: dbResult?.referralsGiven || [],
            totalReferrals: referralResult?._count.id || 0,
            totalCommissionEarned: referralResult?._sum.commission || 0
          }
        };
      } catch (error) {
        console.error('Error fetching user data:', error);
        return {
          success: false,
          error: 'Failed to fetch user data'
        };
      }
    }),

  // Get contract statistics
  getStats: publicProcedure
    .query(async () => {
      try {
        const [blockchainStats, dbStats, contractBalance] = await Promise.allSettled([
          getBlockchainStats(),
          getDatabaseStats(),
          contract.contractBalance()
        ]);

        const blockchainResult = blockchainStats.status === 'fulfilled' ? blockchainStats.value : {};
        const dbResult = dbStats.status === 'fulfilled' ? dbStats.value : {};
        const balanceResult = contractBalance.status === 'fulfilled' ? 
          ethers.formatEther(contractBalance.value) : '0';

        return {
          success: true,
          data: {
            contractBalance: balanceResult,
            dailyROI: "5%",
            minInvestment: "1 POL",
            totalDeposited: dbResult.totalDeposited || 0,
            totalUsers: dbResult.totalUsers || 0,
            totalRewards: dbResult.totalRewards || 0,
            totalCommissions: dbResult.totalCommissions || 0
          }
        };
      } catch (error) {
        console.error('Error fetching stats:', error);
        return {
          success: false,
          error: 'Failed to fetch statistics'
        };
      }
    }),

  // Get referral levels
  getReferralLevels: publicProcedure
    .query(async () => {
      return {
        success: true,
        data: [
          { level: 1, percentage: 10 },
          { level: 2, percentage: 5 },
          { level: 3, percentage: 3 },
          { level: 4, percentage: 2 }
        ]
      };
    }),

  // Health check
  healthCheck: publicProcedure
    .query(async () => {
      try {
        const [blockchain, database] = await Promise.allSettled([
          Promise.all([
            contract.contractBalance(),
            provider.getBlockNumber()
          ]),
          prisma.$queryRaw`SELECT 1 as health_check`
        ]);

        return {
          status: 'healthy',
          blockchain: blockchain.status === 'fulfilled',
          database: database.status === 'fulfilled',
          timestamp: new Date().toISOString()
        };
      } catch (error) {
        return {
          status: 'unhealthy',
          error:  'Unknown error',
          timestamp: new Date().toISOString()
        };
      }
    })
});

// Helper functions
async function getBlockchainUserData(address: string) {
  try {
    const userInfo = await contract.getUserInfo(address);
    
    return {
      id: userInfo[0].toString(),
      referralCode: userInfo[1].toString(),
      referrerCode: userInfo[2].toString(),
      referrer: userInfo[3],
      totalDeposit: ethers.formatEther(userInfo[4]),
      totalWithdraw: ethers.formatEther(userInfo[5]),
      totalBonus: ethers.formatEther(userInfo[6]),
      totalReferralRewards: ethers.formatEther(userInfo[7])
    };
  } catch (error) {
    console.error('Error fetching blockchain user data:', error);
    return null;
  }
}

async function getBlockchainStats() {
  try {
    const contractBalance = await contract.contractBalance();
    return {
      contractBalance: ethers.formatEther(contractBalance)
    };
  } catch (error) {
    console.error('Error fetching blockchain stats:', error);
    return {};
  }
}

async function getDatabaseStats() {
  try {
    const [totalDeposits, totalUsers, totalRewards, totalCommissions] = await Promise.all([
      prisma.deposit.aggregate({ _sum: { amount: true } }),
      prisma.user.count(),
      prisma.reward.aggregate({ _sum: { amount: true } }),
      prisma.referral.aggregate({ _sum: { commission: true } })
    ]);

    return {
      totalDeposited: totalDeposits._sum.amount || 0,
      totalUsers,
      totalRewards: totalRewards._sum.amount || 0,
      totalCommissions: totalCommissions._sum.commission || 0
    };
  } catch (error) {
    console.error('Error fetching database stats:', error);
    return {};
  }
}

async function updateContractStats(tx: any, updates: { depositAmount?: number; rewardAmount?: number }) {
  const currentStats = await tx.contractStats.findFirst({
    orderBy: { updatedAt: 'desc' }
  });

  const updateData: any = {
    totalValueLocked: currentStats?.totalValueLocked || 0,
    totalUsers: currentStats?.totalUsers || 0,
    totalDeposits: currentStats?.totalDeposits || 0,
    totalRewards: currentStats?.totalRewards || 0,
    updatedAt: new Date()
  };

  if (updates.depositAmount) {
    updateData.totalValueLocked += updates.depositAmount;
    updateData.totalDeposits += updates.depositAmount;
  }

  if (updates.rewardAmount) {
    updateData.totalRewards += updates.rewardAmount;
    updateData.totalValueLocked = Math.max(0, updateData.totalValueLocked - updates.rewardAmount);
  }

  // Update total users count
  updateData.totalUsers = await tx.user.count();

  await tx.contractStats.upsert({
    where: { id: currentStats?.id || 'default' },
    update: updateData,
    create: {
      ...updateData,
      dailyROI: 5.0,
      minInvestment: 1.0
    }
  });
}

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}

export type AppRouter = typeof appRouter;