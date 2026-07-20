import { ethers } from 'ethers';

const AQPOL_ABI =[{"inputs":[],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[{"internalType":"address payable","name":"to","type":"address"},{"internalType":"uint256","name":"amount","type":"uint256"}],"name":"claim","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"claimReferralRewards","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"contractBalance","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"refCode","type":"uint256"}],"name":"deposit","outputs":[],"stateMutability":"payable","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserDividends","outputs":[{"internalType":"uint256","name":"totalProfit","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserInfo","outputs":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"","type":"uint256"}],"name":"referralCodeToAddress","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"newROI","type":"uint256"}],"name":"setDailyROI","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"","type":"address"}],"name":"users","outputs":[{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"withdrawProfit","outputs":[],"stateMutability":"nonpayable","type":"function"},{"stateMutability":"payable","type":"receive"}];

const CONTRACT_ADDRESS = "0x69099341693CE32d6E9e7AF46397Da4416EA0841";

export class ContractInteractor {
  private provider: ethers.BrowserProvider | null = null;
  private signer: ethers.Signer | null = null;
  private contract: ethers.Contract | null = null;

  async connect() {
    if (typeof window.ethereum === 'undefined') {
      throw new Error('Please install MetaMask');
    }

    this.provider = new ethers.BrowserProvider(window.ethereum);
    this.signer = await this.provider.getSigner();
    this.contract = new ethers.Contract(CONTRACT_ADDRESS, AQPOL_ABI, this.signer);
    
    return this.signer.getAddress();
  }

  async deposit(amount: string, refCode: number = 0) {
    if (!this.contract) throw new Error('Contract not connected');
    
    const tx = await this.contract.deposit(refCode, {
      value: ethers.parseEther(amount)
    });
    
    return tx;
  }

  async withdrawProfit() {
    if (!this.contract) throw new Error('Contract not connected');
    
    const tx = await this.contract.withdrawProfit();
    return tx;
  }

  async claimReferralRewards() {
    if (!this.contract) throw new Error('Contract not connected');
    
    const tx = await this.contract.claimReferralRewards();
    return tx;
  }

  async getAvailableDividends(address: string) {
    if (!this.contract) throw new Error('Contract not connected');
    
    const dividends = await this.contract.getUserDividends(address);
    return ethers.formatEther(dividends);
  }

  async getUserInfo(address: string) {
    if (!this.contract) throw new Error('Contract not connected');
    
    const userInfo = await this.contract.getUserInfo(address);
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
  }

  async getContractBalance() {
    if (!this.contract) throw new Error('Contract not connected');
    
    const balance = await this.contract.contractBalance();
    return ethers.formatEther(balance);
  }
}

export const contractInteractor = new ContractInteractor();