import React, { useState, useEffect } from 'react';
import { trpc } from '../trpc';
import { ethers } from 'ethers';

declare global {
  interface Window {
    ethereum?: any;
  }
}

// Smart Contract ABI
const AQPOL_ABI =[{"inputs":[],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[{"internalType":"address payable","name":"to","type":"address"},{"internalType":"uint256","name":"amount","type":"uint256"}],"name":"claim","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"claimReferralRewards","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"contractBalance","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"refCode","type":"uint256"}],"name":"deposit","outputs":[],"stateMutability":"payable","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserDividends","outputs":[{"internalType":"uint256","name":"totalProfit","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserInfo","outputs":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"","type":"uint256"}],"name":"referralCodeToAddress","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"newROI","type":"uint256"}],"name":"setDailyROI","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"","type":"address"}],"name":"users","outputs":[{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"withdrawProfit","outputs":[],"stateMutability":"nonpayable","type":"function"},{"stateMutability":"payable","type":"receive"}];

const CONTRACT_ADDRESS = "0x69099341693CE32d6E9e7AF46397Da4416EA0841";

// Contract Interactor Class
class ContractInteractor {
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
    
    return await this.signer.getAddress();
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

const contractInteractor = new ContractInteractor();

const ZANApp: React.FC = () => {
  const [userAddress, setUserAddress] = useState('');
  const [depositAmount, setDepositAmount] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showReferralInput, setShowReferralInput] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [walletConnected, setWalletConnected] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<'idle' | 'pending' | 'success' | 'error'>('idle');
  const [transactionMessage, setTransactionMessage] = useState('');
  const [availableDividends, setAvailableDividends] = useState('0');
  const [userContractData, setUserContractData] = useState<any>(null);

  // Check for referral code in URL on component mount
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const refCode = urlParams.get('ref');
    if (refCode) {
      setReferralCode(refCode);
      localStorage.setItem('referralCode', refCode);
    } else {
      const savedRefCode = localStorage.getItem('referralCode');
      if (savedRefCode) {
        setReferralCode(savedRefCode);
      }
    }

    checkWalletConnection();
  }, []);

  // Check if wallet is connected
  const checkWalletConnection = async () => {
    if (typeof window.ethereum !== 'undefined') {
      try {
        const accounts = await window.ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          setUserAddress(accounts[0]);
          setWalletConnected(true);
          // Sync user data with backend
          await trpc.connectWallet.mutate({ address: accounts[0] });
     
          // Fetch contract data
          await fetchUserContractData(accounts[0]);
        }
      } catch (error) {
        console.error('Error checking wallet connection:', error);
      }
    }
  };

  // Fetch user data from contract
  const fetchUserContractData = async (address: string) => {
    try {
      const [dividends, userInfo] = await Promise.all([
        contractInteractor.getAvailableDividends(address),
        contractInteractor.getUserInfo(address)
      ]);
      
      setAvailableDividends(dividends);
      setUserContractData(userInfo);
    } catch (error) {
      console.error('Error fetching contract data:', error);
    }
  };

  // Connect wallet function
  const connectWallet = async () => {
    if (typeof window.ethereum === 'undefined') {
      alert('Please install MetaMask!');
      return;
    }

    try {
      setIsConnecting(true);
      const address = await contractInteractor.connect();
      setUserAddress(address);
      setWalletConnected(true);
      localStorage.setItem('connectedWallet', address);
      
      // Sync user data with backend
      await trpc.connectWallet.mutate({ address });
      // Fetch contract data
      await fetchUserContractData(address);
      
      setTransactionStatus('success');
      setTransactionMessage('Wallet connected successfully!');
      setTimeout(() => setTransactionStatus('idle'), 3000);
    } catch (error: any) {
      console.error('Error connecting wallet:', error);
      setTransactionStatus('error');
      setTransactionMessage(error.message || 'Failed to connect wallet');
      setTimeout(() => setTransactionStatus('idle'), 5000);
    } finally {
      setIsConnecting(false);
    }
  };

  // Disconnect wallet
  const disconnectWallet = () => {
    setUserAddress('');
    setWalletConnected(false);
    setUserContractData(null);
    setAvailableDividends('0');
    localStorage.removeItem('connectedWallet');
  };

  // Listen for account changes
  useEffect(() => {
    if (typeof window.ethereum !== 'undefined') {
      window.ethereum.on('accountsChanged', async (accounts: string[]) => {
        if (accounts.length > 0) {
          setUserAddress(accounts[0]);
          setWalletConnected(true);
          await trpc.connectWallet.mutate({ address: accounts[0] });
          await fetchUserContractData(accounts[0]);
        } else {
          disconnectWallet();
        }
      });

      return () => {
        window.ethereum.removeListener('accountsChanged', () => {});
      };
    }
  }, []);

  // Fetch user data from backend
  const { data: userData, refetch: refetchUser } = trpc.getUser.useQuery({ 
    address: userAddress 
  }, {
    enabled: !!userAddress,
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Fetch stats
  const { data: stats } = trpc.getStats.useQuery();

  // Mutations
  const depositMutation = trpc.processDeposit.useMutation();
  const confirmWithdrawMutation = trpc.confirmWithdrawProfit.useMutation();
  const confirmReferralClaimMutation = trpc.confirmClaimReferralRewards.useMutation();

  // Handle deposit with smart contract interaction
  const handleDeposit = async () => {
    if (!userAddress) {
      alert('Please connect your wallet first!');
      return;
    }

    if (!depositAmount || parseFloat(depositAmount) < 1) {
      alert('Minimum deposit is 1 POL');
      return;
    }

    try {
      setTransactionStatus('pending');
      setTransactionMessage('Processing deposit transaction...');

      // Convert referral code to number (use 0 if no referral code)
      const refCodeNumber = referralCode ? parseInt(referralCode) : 0;

      // Execute deposit on smart contract
      const tx = await contractInteractor.deposit(depositAmount, refCodeNumber);
      
      setTransactionMessage('Transaction submitted. Waiting for confirmation...');

      // Wait for transaction confirmation
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        // Transaction successful - record in database
        await depositMutation.mutateAsync({
          address: userAddress,
          amount: parseFloat(depositAmount),
          referralCode: referralCode || undefined,
          txHash: receipt.hash
        });

        setTransactionStatus('success');
        setTransactionMessage('Deposit successful!');
        
        setDepositAmount('');
        refetchUser();
        await fetchUserContractData(userAddress);
        
        setTimeout(() => setTransactionStatus('idle'), 3000);
      } else {
        throw new Error('Transaction failed');
      }
    } catch (error: any) {
      console.error('Deposit failed:', error);
      setTransactionStatus('error');
      setTransactionMessage(error.message || 'Deposit failed. Please try again.');
      setTimeout(() => setTransactionStatus('idle'), 5000);
    }
  };

  // Handle profit withdrawal
  const handleWithdrawProfit = async () => {
    if (!userAddress) {
      alert('Please connect your wallet first!');
      return;
    }

    try {
      setTransactionStatus('pending');
      setTransactionMessage('Processing withdrawal transaction...');

      // Check available dividends
      const dividends = await contractInteractor.getAvailableDividends(userAddress);
      const dividendAmount = parseFloat(dividends);

      if (dividendAmount <= 0) {
        throw new Error('No dividends available to withdraw');
      }

      // Prepare withdrawal in backend
      const prepareResult = await trpc.prepareWithdrawProfit.mutate({ address: userAddress });
      if (!prepareResult.success) {
        throw new Error(prepareResult.error);
      }

      // Execute withdrawal on smart contract
      const tx = await contractInteractor.withdrawProfit();
      
      setTransactionMessage('Transaction submitted. Waiting for confirmation...');

      // Wait for transaction confirmation
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        // Transaction successful - confirm in backend
        await confirmWithdrawMutation.mutateAsync({
          address: userAddress,
          txHash: receipt.hash,
          amount: dividendAmount
        });

        setTransactionStatus('success');
        setTransactionMessage('Withdrawal successful!');
        
        refetchUser();
        await fetchUserContractData(userAddress);
        
        setTimeout(() => setTransactionStatus('idle'), 3000);
      } else {
        throw new Error('Transaction failed');
      }
    } catch (error: any) {
      console.error('Withdrawal failed:', error);
      setTransactionStatus('error');
      setTransactionMessage(error.message || 'Withdrawal failed. Please try again.');
      setTimeout(() => setTransactionStatus('idle'), 5000);
    }
  };

  // Handle referral rewards claim
  const handleClaimReferralRewards = async () => {
    if (!userAddress) {
      alert('Please connect your wallet first!');
      return;
    }

    try {
      setTransactionStatus('pending');
      setTransactionMessage('Processing referral rewards claim...');

      // Get referral bonus from blockchain
      const userInfo = await contractInteractor.getUserInfo(userAddress);
      const referralBonus = parseFloat(userInfo.totalBonus);

      if (referralBonus <= 0) {
        throw new Error('No referral rewards available to claim');
      }

      // Prepare claim in backend
      const prepareResult = await trpc.prepareClaimReferralRewards.mutate({ address: userAddress });
      if (!prepareResult.success) {
        throw new Error(prepareResult.error);
      }

      // Execute claim on smart contract
      const tx = await contractInteractor.claimReferralRewards();
      
      setTransactionMessage('Transaction submitted. Waiting for confirmation...');

      // Wait for transaction confirmation
      const receipt = await tx.wait();
      
      if (receipt.status === 1) {
        // Transaction successful - confirm in backend
        await confirmReferralClaimMutation.mutateAsync({
          address: userAddress,
          txHash: receipt.hash,
          amount: referralBonus
        });

        setTransactionStatus('success');
        setTransactionMessage('Referral rewards claimed successfully!');
        
        refetchUser();
        await fetchUserContractData(userAddress);
        
        setTimeout(() => setTransactionStatus('idle'), 3000);
      } else {
        throw new Error('Transaction failed');
      }
    } catch (error: any) {
      console.error('Claim referral rewards failed:', error);
      setTransactionStatus('error');
      setTransactionMessage(error.message || 'Claim failed. Please try again.');
      setTimeout(() => setTransactionStatus('idle'), 5000);
    }
  };

  // Quick percentage buttons handler
  const handlePercentageClick = (percent: number) => {
    // In real app, you would get the actual wallet balance
    const mockBalance = 10; // Mock balance
    const amount = (mockBalance * percent / 100).toFixed(4);
    setDepositAmount(amount);
  };

  // Format address for display
  const formatAddress = (address: string) => {
    if (!address) return '';
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
  };

  // Generate referral link
  const generateReferralLink = () => {
    if (!userAddress) return '';
    const baseUrl = window.location.origin;
    const refCode = userContractData?.referralCode || userAddress;
    return `${baseUrl}?ref=${refCode}`;
  };

  // Copy referral link to clipboard
  const copyReferralLink = async () => {
    try {
      await navigator.clipboard.writeText(generateReferralLink());
      setTransactionStatus('success');
      setTransactionMessage('Referral link copied to clipboard!');
      setTimeout(() => setTransactionStatus('idle'), 3000);
    } catch (error) {
      console.error('Failed to copy referral link:', error);
      setTransactionStatus('error');
      setTransactionMessage('Failed to copy referral link');
      setTimeout(() => setTransactionStatus('idle'), 3000);
    }
  };

  // Get transaction status color
  const getStatusColor = () => {
    switch (transactionStatus) {
      case 'success': return 'bg-green-500';
      case 'error': return 'bg-red-500';
      case 'pending': return 'bg-yellow-500';
      default: return 'bg-transparent';
    }
  };

  // Calculate daily reward (5% of total deposit)
  const calculateDailyReward = () => {
    const totalDeposit = userContractData?.totalDeposit ? parseFloat(userContractData.totalDeposit) : 0;
    return (totalDeposit * 0.05).toFixed(4);
  };

  return (
    <div className="relative font-body bg-black leading-normal tracking-normal text-white" data-v-app="">
      {/* Transaction Status Banner */}
      {transactionStatus !== 'idle' && (
        <div className={`fixed top-20 left-1/2 transform -translate-x-1/2 z-50 ${getStatusColor()} text-white px-6 py-3 rounded-lg shadow-lg transition-all duration-300`}>
          <div className="flex items-center gap-2">
            {transactionStatus === 'pending' && (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
            )}
            <span>{transactionMessage}</span>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="absolute top-0 w-full flex flex-col items-center px-5 lg:px-10 z-40">
        <div className="w-full container h-20 md:h-28 flex items-center justify-between gap-5">
          <div className="flex gap-20 xl:gap-24">
            <a href="/" className="flex shrink-0">
              <img src="../assets/imgs/banner.png" alt="Logo" className="w-40 sm:w-52" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            {walletConnected ? (
              <div className="flex items-center gap-3">
                <span className="bg-green-500/25 text-white text-xs md:text-sm lg:text-base font-medium whitespace-nowrap px-6 lg:px-10 py-2 md:py-2.5 lg:py-3 rounded-md md:rounded-lg lg:rounded-xl duration-300">
                  {formatAddress(userAddress)}
                </span>
                <button 
                  onClick={disconnectWallet}
                  className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg duration-300 text-sm"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button 
                onClick={connectWallet}
                disabled={isConnecting}
                className="bg-primary hover:bg-white hover:text-primary text-white text-xs md:text-sm lg:text-base font-medium whitespace-nowrap px-6 lg:px-10 py-2 md:py-2.5 lg:py-3 rounded-md md:rounded-lg lg:rounded-xl duration-300 disabled:opacity-50"
              >
                {isConnecting ? 'Connecting...' : 'Connect Wallet'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative w-full min-h-screen flex flex-col items-center justify-center lg:bg-[url('../assets/imgs/hero-pattern.svg')] bg-bottom bg-repeat-x lg:px-10 pt-44 pb-16 lg:pb-40">
        <div className="w-full container flex flex-col lg:flex-row items-center justify-between gap=20 lg:gap-5">
          {/* Left Content */}
          <div className="relative w-full lg:max-w-96 flex flex-col items-center lg:items-start gap-5 bg-[url('../assets/imgs/hero-pattern.svg')] lg:bg-none bg-bottom bg-repeat-x px-5 lg:px-0">
            <img src="../assets/imgs/hero-shape-W10DF-LR.png" className="lg:absolute lg:top-0 lg:-right-96 lg:translate-x-1/2 max-w-[60%] lg:max-w-none" alt="Hero" />
            <h1 className="text-2xl lg:text-4xl font-bold text-center lg:text-start">
              5% Daily Forever - ZAN is your path to success
            </h1>
            <hr className="w-14" />
            <p className="lg:text-2xl font-semibold text-center lg:text-start">
              Along with the daily bonus
            </p>
            <p className="text-sm lg:text-base -mt-4 text-center lg:text-start">
              Stake your assets with confidence, earn daily rewards, grow your wealth, and inspire others to join.
            </p>
            
            {/* Mobile scroll button */}
            <a href="#rewards" className="w-11 h-11 flex lg:hidden items-center justify-center bg-white hover:bg-primary rounded-full mb-14 animate-bounce mt-2 duration-300">
              <svg width="11" height="14" viewBox="0 0 11 14" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M10 8.33333L5.5 13M5.5 13L1 8.33333M5.5 13V1" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </a>
          </div>

          {/* Deposit Box */}
          <div className="flex flex-col px-5 lg:px-0">
            <div className="box relative flex flex-col gap-4 py-6 md:py-14 px-6 md:px-9 border border-white border-opacity-30 rounded-xl">
              {!walletConnected ? (
                <div className="text-center py-8">
                  <p className="text-lg mb-4">Connect your wallet to start earning</p>
                  <button 
                    onClick={connectWallet}
                    className="bg-primary hover:bg-white hover:text-primary text-white font-semibold py-3 px-8 rounded-xl duration-300"
                  >
                    Connect Wallet
                  </button>
                </div>
              ) : (
                <>
                  <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="w-full flex flex-col md:items-center gap-4 p-5 border border-white border-opacity-30 rounded-xl">
                      <span className="text-primary">Total Deposit</span>
                      <hr className="w-14" />
                      <span className="text-2xl font-bold">
                        {userContractData?.totalDeposit ? parseFloat(userContractData.totalDeposit).toFixed(4) : '0.0000'} POL
                      </span>
                    </div>
                    <div className="w-full flex flex-col md:items-center gap-4 p-5 border border-white border-opacity-30 rounded-xl">
                      <span className="text-primary">Daily Reward</span>
                      <hr className="w-14" />
                      <span className="text-2xl font-bold">
                        {calculateDailyReward()} POL
                      </span>
                    </div>
                  </div>

                  {/* Referral Input */}
                  {!referralCode && (!userContractData?.totalDeposit || parseFloat(userContractData.totalDeposit) === 0) && (
                    <div className="w-full flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <label className="text-sm text-gray-300">Referral Code (Optional)</label>
                        {!showReferralInput && (
                          <button 
                            onClick={() => setShowReferralInput(true)}
                            className="text-primary text-sm hover:underline"
                          >
                            + Add Referral
                          </button>
                        )}
                      </div>
                      {showReferralInput && (
                        <input 
                          type="text" 
                          placeholder="Enter referral code"
                          className="w-full bg-transparent border border-white border-opacity-30 rounded-xl px-4 py-3 focus:outline-none focus:border-primary"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value)}
                        />
                      )}
                    </div>
                  )}

                  {/* Show referral info if exists */}
                  {referralCode && (
                    <div className="w-full p-3 bg-green-500/20 border border-green-500/30 rounded-xl">
                      <p className="text-sm text-green-400 text-center">
                        Referral code applied: {referralCode}
                      </p>
                    </div>
                  )}

                  <div className="w-full max flex flex-col gap-2">
                    <div className="w-full h-14 flex p-2.5 border border-white focus-within:border-primary border-opacity-30 rounded-xl duration-300">
                      <input 
                        type="number" 
                        placeholder="Min invest: 1 POL" 
                        className="w-full appearance-none bg-transparent focus:outline-none px-5"
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        min="1"
                        step="0.1"
                      />
                      <span className="h-full flex shrink-0 items-center justify-center bg-primary text-sm px-4 rounded-lg duration-300">
                        POL
                      </span>
                    </div>
                    
                    <div className="w-72 flex gap-1 justify-center p-1 border border-white border-opacity-30 rounded-full mx-auto [&>*]:text-xs [&>*]:text-[#ffffff80] [&>*]:font-semibold [&>*]:px-2 [&>*]:py-1 [&>*]:rounded-full [&>*]:duration-300 [&>*:hover]:bg-white [&>*:hover]:text-black">
                      <button onClick={() => handlePercentageClick(10)}>10%</button>
                      <button onClick={() => handlePercentageClick(25)}>25%</button>
                      <button onClick={() => handlePercentageClick(50)}>50%</button>
                      <button onClick={() => handlePercentageClick(75)}>75%</button>
                      <button onClick={() => handlePercentageClick(100)}>Max</button>
                    </div>
                    
                    <p className="text-[10px] text-white text-opacity-50 font-semibold text-center">
                      Minimum deposit: 1 POL
                    </p>
                  </div>

                  <div>
                    <button 
                      className="w-full bg-primary hover:bg-white hover:text-primary font-semibold py-3 px-5 rounded-xl duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={handleDeposit}
                      disabled={depositMutation.isLoading || !depositAmount || parseFloat(depositAmount) < 1}
                    >
                      {depositMutation.isLoading ? 'Processing...' : 'Deposit'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Desktop scroll button */}
        <a href="#rewards" className="lg:absolute left-[calc(50%_-_22px)] bottom-[-22px] w-11 h-11 hidden lg:flex items-center justify-center bg-white hover:bg-primary rounded-full animate-bounce duration-300">
          <svg width="11" height="14" viewBox="0 0 11 14" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M10 8.33333L5.5 13M5.5 13L1 8.33333M5.5 13V1" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
          </svg>
        </a>
      </section>

      {/* Rewards Section */}
      <section id="rewards" className="w-full flex flex-col items-center bg-[url('../assets/imgs/bg-reward.png')] bg-no-repeat bg-left px-5 lg:px-10 py-24 lg:py-52">
        <div className="w-full container flex flex-col-reverse lg:flex-row gap-5 lg:gap-20 items-center">
          <div className="w-full lg:w-3/5 flex flex-col gap-32 lg:gap-14">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 px-5 lg:px-0">
              <div className="flex flex-col gap-3 lg:gap-5">
                <h3 className="lg:text-2xl text-primary font-semibold">Available Rewards</h3>
                <hr className="w-14" />
                <span className="text-3xl lg:text-4xl font-bold">
                  {availableDividends} POL
                </span>
                <p className="text-sm text-gray-400">
                  Total Withdrawn: {userContractData?.totalWithdraw ? parseFloat(userContractData.totalWithdraw).toFixed(4) : '0.0000'} POL
                </p>
              </div>
              <button 
                className="w-fit min-w-[180px] h-fit flex gap-4 items-center bg-white hover:bg-primary text-sm lg:text-base text-black px-5 lg:px-8 py-3 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleWithdrawProfit}
                disabled={!walletConnected || parseFloat(availableDividends) <= 0}
              >
                <span>Withdraw Rewards</span>
                <svg width="20" height="10" viewBox="0 0 20 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M19 5H1H19Z" fill="white"></path>
                  <path d="M15 1L19 5M19 5L15 9M19 5H1" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </button>
            </div>
            
            <div className="flex flex-col gap-2">
              <h2 className="text-2xl font-bold text-center lg:text-start">Reward System</h2>
              <p className="text-white text-opacity-50 leading-loose text-justify lg:text-start">
                Welcome to <strong className="text-primary">ZAN</strong> – your ultimate gateway to powerful Polygon-based investments! At ZAN, we offer a high-yield opportunity with 5% daily ROI forever — starting with just 1 POL. Our smart system ensures maximum growth through transparent, reliable, and automated returns. Plus, with our 4-level referral program, you earn even more by inviting others: 10% - 5% - 3% - 2% — directly to your wallet. Join ZAN today and experience next-level staking — where smart investing meets real rewards.
              </p>
            </div>
          </div>
          
          <div className="w-full max-w-[70%] lg:max-w-none lg:w-2/5 flex flex-col items-center lg:items-end">
            <img src="../assets/imgs/reward-shape-Bsy1GTEO.png" alt="Your Reward" />
          </div>
        </div>
      </section>

      {/* Referral Section */}
      <section className="relative w-full flex flex-col items-center bg-[#131313] lg:bg-transparent bg-[url('../assets/imgs/bg-referal-mob.png')] lg:bg-[url('../assets/imgs/bg-referal.png')] bg-no-repeat bg-right bg-cover lg:bg-[length:calc(40vw_+_80px)_100%] px-5 lg:px-10 py-20">
        <span className="hidden lg:block absolute inset-0 bg-[linear-gradient(90deg,#131313_calc(60%_-_40px),#13131300_calc(60%_-_40px))]"></span>
        <div className="relative w-full container flex flex-col-reverse lg:flex-row gap-5 lg:gap-20 items-center">
          <div className="w-full lg:w-[calc(60%_-_40px)] flex flex-col gap-4">
            <h2 className="text-2xl font-bold">Your Referral System</h2>
            <hr className="w-14" />
            <p className="text-gray-400">
              At <span className="text-primary">ZAN</span>, we offer an additional income stream through our Referral Marketing Program. This program features four rewarding levels: Level 1 provides an 10% commission, Level 2 offers a 5% commission, Level 3 grants a 3% commission, Level 4 provides an 2% commission. <br />Simply share your unique referral link with others, and watch your earnings grow as they join and invest. Start sharing today and maximize your income potential with ZAN!
            </p>
            
            {/* Referral Link */}
            <div className="w-fit min-w-full max-w-full flex items-center gap-5 bg-[#1D1D1D] bg-opacity-75 px-3 py-1.5 lg:py-2.5 rounded-2xl lg:mt-6">
              <span className="w-full text-sm px-2 truncate">
                {walletConnected ? generateReferralLink() : 'Connect wallet to generate referral link'}
              </span>
              <button 
                className="group w-10 lg:w-12 h-10 lg:h-12 flex shrink-0 items-center justify-center bg-white/20 rounded-xl duration-300 disabled:opacity-50 hover:bg-primary"
                onClick={copyReferralLink}
                disabled={!walletConnected}
              >
                <svg width="24" height="26" viewBox="0 0 24 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M6.47307 6.21527V16.8093C6.47307 17.5117 6.7556 18.1853 7.2585 18.682C7.76139 19.1787 8.44347 19.4578 9.15468 19.4578H17.1995M6.47307 6.21527V3.56677C6.47307 2.86435 6.7556 2.19069 7.2585 1.694C7.76139 1.19731 8.44347 0.918274 9.15468 0.918274H15.3036C15.6592 0.918349 16.0002 1.05792 16.2515 1.30628L22.1698 7.15151C22.4213 7.3998 22.5626 7.73657 22.5627 8.08776V16.8093C22.5627 17.5117 22.2802 18.1853 21.7773 18.682C21.2744 19.1787 20.5923 19.4578 19.8811 19.4578H17.1995M6.47307 6.21527H3.79147C3.08026 6.21527 2.39819 6.49431 1.89529 6.991C1.39239 7.48769 1.10986 8.16134 1.10986 8.86377V22.1063C1.10986 22.8087 1.39239 23.4823 1.89529 23.979C2.39819 24.4757 3.08026 24.7548 3.79147 24.7548H14.5179C15.2291 24.7548 15.9112 24.4757 16.4141 23.979C16.917 23.4823 17.1995 22.8087 17.1995 22.1063V19.4578" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
              </button>
            </div>

            {/* Referral Stats */}
            {walletConnected && userContractData && (
              <div className="grid grid-cols-2 gap-4 mt-6">
                <div className="bg-gray-800/50 p-4 rounded-xl">
                  <p className="text-gray-400 text-sm">Referral Code</p>
                  <p className="text-xl font-bold">{userContractData.referralCode || 'N/A'}</p>
                </div>
                <div className="bg-gray-800/50 p-4 rounded-xl">
                  <p className="text-gray-400 text-sm">Available Commission</p>
                  <p className="text-xl font-bold">{userContractData.totalBonus ? parseFloat(userContractData.totalBonus).toFixed(4) : '0.0000'} POL</p>
                </div>
              </div>
            )}

            {/* Claim Referral Rewards Button */}
            {walletConnected && userContractData && parseFloat(userContractData.totalBonus) > 0 && (
              <button 
                className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-5 rounded-xl duration-300 mt-4 disabled:opacity-50"
                onClick={handleClaimReferralRewards}
              >
                Claim Referral Rewards ({parseFloat(userContractData.totalBonus).toFixed(4)} POL)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Contract Stats Section */}
      <section className="w-full flex flex-col items-center bg-black px-5 lg:px-10 py-16">
        <div className="w-full container">
          <h2 className="text-2xl font-bold text-center mb-8">Contract Statistics</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-gray-800/50 p-6 rounded-xl text-center">
              <p className="text-gray-400 text-sm">Contract Balance</p>
              <p className="text-2xl font-bold text-primary">
                {stats?.data?.contractBalance ? parseFloat(stats.data.contractBalance).toFixed(4) : '0.0000'} POL
              </p>
            </div>
            <div className="bg-gray-800/50 p-6 rounded-xl text-center">
              <p className="text-gray-400 text-sm">Total Users</p>
              <p className="text-2xl font-bold text-primary">
                {stats?.data?.totalUsers || 0}
              </p>
            </div>
            <div className="bg-gray-800/50 p-6 rounded-xl text-center">
              <p className="text-gray-400 text-sm">Total Deposits</p>
              <p className="text-2xl font-bold text-primary">
                {stats?.data?.totalDeposited ? stats.data.totalDeposited.toFixed(2) : '0.00'} POL
              </p>
            </div>
            <div className="bg-gray-800/50 p-6 rounded-xl text-center">
              <p className="text-gray-400 text-sm">Daily ROI</p>
              <p className="text-2xl font-bold text-primary">
                {stats?.data?.dailyROI || '5%'}
              </p>
            </div>
          </div>
        </div>
      </section>
      {/* Referral Levels Section */}
      <section className="w-full flex flex-col items-center bg-[#0A0A0A] px-5 lg:px-10 py-16">



        {/* Referral Levels Grid */}
        <div className="relative w-full container grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Level 1 */}
          <div className="card flex items-center gap-8 py-4 lg:py-5 px-8">
            <span className="w-10 lg:w-16 h-10 lg:h-16 flex items-center justify-center bg-primary rounded-[10px]">
              <svg className="w-5 lg:w-auto" width="33" height="37" viewBox="0 0 33 37" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M15.0649 22.9999V15.0639L13.3689 15.3359V13.1759L17.6409 12.5359V22.9999H15.0649Z" fill="white"></path>
                <path fillRule="evenodd" clipRule="evenodd" d="M15.1272 0.820583C15.4314 0.646257 15.7758 0.554565 16.1262 0.554565C16.4766 0.554565 16.8209 0.646257 17.1251 0.820583L20.6497 2.8408C20.886 2.96885 21.0943 3.14298 21.2624 3.35296C21.4305 3.56294 21.5551 3.80451 21.6288 4.06349C21.7025 4.32247 21.7239 4.59361 21.6916 4.86098C21.6593 5.12835 21.5741 5.38654 21.4408 5.62038C21.3076 5.85422 21.1291 6.05898 20.9159 6.22262C20.7026 6.38626 20.4589 6.50547 20.1991 6.57326C19.9392 6.64104 19.6684 6.65602 19.4027 6.61732C19.137 6.57862 18.8817 6.48702 18.6518 6.3479L16.1262 4.90142L13.6005 6.3479C13.3706 6.48702 13.1153 6.57862 12.8496 6.61732C12.5839 6.65602 12.3131 6.64104 12.0533 6.57326C11.7934 6.50547 11.5497 6.38626 11.3364 6.22262C11.1232 6.05898 10.9447 5.85422 10.8115 5.62038C10.6783 5.38654 10.593 5.12835 10.5607 4.86098C10.5284 4.59361 10.5498 4.32247 10.6235 4.06349C10.6972 3.80451 10.8218 3.56294 10.9899 3.35296C11.1581 3.14298 11.3664 2.96885 11.6026 2.8408L15.1272 0.820583ZM7.30055 7.63276C7.56534 8.09787 7.63516 8.64941 7.49467 9.16613C7.35417 9.68286 7.01486 10.1225 6.55132 10.3883L6.08809 10.655L6.55132 10.9217C6.78753 11.0497 6.99583 11.2239 7.16397 11.4338C7.33212 11.6438 7.45671 11.8854 7.53041 12.1444C7.60412 12.4033 7.62546 12.6745 7.59318 12.9419C7.56089 13.2092 7.47564 13.4674 7.34242 13.7013C7.20921 13.9351 7.03072 14.1399 6.81747 14.3035C6.60421 14.4671 6.36049 14.5863 6.10063 14.6541C5.84077 14.7219 5.57003 14.7369 5.30431 14.6982C5.0386 14.6595 4.78328 14.5679 4.55337 14.4288L4.0418 14.1358V14.6954C4.0418 15.2312 3.82961 15.7451 3.4519 16.124C3.07419 16.5028 2.5619 16.7157 2.02774 16.7157C1.49358 16.7157 0.981295 16.5028 0.603586 16.124C0.225876 15.7451 0.0136816 15.2312 0.0136816 14.6954V10.655C0.0125544 10.2921 0.1093 9.93564 0.293672 9.62338C0.478044 9.31112 0.743178 9.05469 1.06099 8.88126L4.55337 6.88124C5.01706 6.61564 5.56692 6.5456 6.08207 6.68653C6.59722 6.82745 7.0355 7.1678 7.30055 7.63276ZM24.9518 7.63276C25.2168 7.1678 25.6551 6.82745 26.1702 6.68653C26.6854 6.5456 27.2353 6.61564 27.6989 6.88124L31.1893 8.88126C31.5067 9.05544 31.7715 9.31198 31.9561 9.62403C32.1407 9.93607 32.2383 10.2922 32.2386 10.655V14.6954C32.2386 15.2312 32.0264 15.7451 31.6487 16.124C31.271 16.5028 30.7587 16.7157 30.2246 16.7157C29.6904 16.7157 29.1781 16.5028 28.8004 16.124C28.4227 15.7451 28.2105 15.2312 28.2105 14.6954V14.1358L27.6989 14.4288C27.469 14.5679 27.2137 14.6595 26.948 14.6982C26.6823 14.7369 26.4115 14.7219 26.1517 14.6541C25.8918 14.5863 25.6481 14.4671 25.4348 14.3035C25.2216 14.1399 25.0431 13.9351 24.9099 13.7013C24.7767 13.4674 24.6914 13.2092 24.6591 12.9419C24.6269 12.6745 24.6482 12.4033 24.7219 12.1444C24.7956 11.8854 24.9202 11.6438 25.0883 11.4338C25.2565 11.2239 25.4648 11.0497 25.701 10.9217L26.1642 10.655L25.701 10.3883C25.2375 10.1225 24.8981 9.68286 24.7577 9.16613C24.6172 8.64941 24.687 8.09787 24.9518 7.63276ZM2.02774 20.7561C2.5619 20.7561 3.07419 20.9689 3.4519 21.3478C3.82961 21.7267 4.0418 22.2405 4.0418 22.7763V25.645L6.55132 27.0834C6.78753 27.2115 6.99583 27.3856 7.16397 27.5956C7.33212 27.8056 7.45671 28.0471 7.53041 28.3061C7.60412 28.5651 7.62546 28.8362 7.59318 29.1036C7.56089 29.371 7.47564 29.6292 7.34242 29.863C7.20921 30.0968 7.03072 30.3016 6.81747 30.4652C6.60421 30.6289 6.36049 30.7481 6.10063 30.8159C5.84077 30.8837 5.57003 30.8986 5.30431 30.8599C5.0386 30.8212 4.78328 30.7296 4.55337 30.5905L1.02877 28.5703C0.720507 28.3937 0.464266 28.1385 0.286005 27.8305C0.107743 27.5226 0.0137961 27.1728 0.0136816 26.8168V22.7763C0.0136816 22.2405 0.225876 21.7267 0.603586 21.3478C0.981295 20.9689 1.49358 20.7561 2.02774 20.7561ZM30.2246 20.7561C30.7587 20.7561 31.271 20.9689 31.6487 21.3478C32.0264 21.7267 32.2386 22.2405 32.2386 22.7763V26.8168C32.2385 27.1728 32.1446 27.5226 31.9663 27.8305C31.7881 28.1385 31.5318 28.3937 31.2236 28.5703L27.6989 30.5905C27.469 30.7296 27.2137 30.8212 26.948 30.8599C26.6823 30.8986 26.4115 30.8837 26.1517 30.8159C25.8918 30.7481 25.6481 30.6289 25.4348 30.4652C25.2216 30.3016 25.0431 30.0968 24.9099 29.863C24.7767 29.6292 24.6914 29.371 24.6591 29.1036C24.6269 28.8362 24.6482 28.5651 24.7219 28.3061C24.7956 28.0471 24.9202 27.8056 25.0883 27.5956C25.2565 27.3856 25.4648 27.2115 25.701 27.0834L28.2105 25.645V22.7763C28.2105 22.2405 28.4227 21.7267 28.8004 21.3478C29.1781 20.9689 29.6904 20.7561 30.2246 20.7561ZM10.8534 31.8754C11.1184 31.4104 11.5567 31.0701 12.0718 30.9291C12.587 30.7882 13.1368 30.8583 13.6005 31.1239L14.1121 31.4168V30.8572C14.1121 30.3214 14.3243 29.8075 14.702 29.4287C15.0797 29.0498 15.592 28.837 16.1262 28.837C16.6603 28.837 17.1726 29.0498 17.5503 29.4287C17.928 29.8075 18.1402 30.3214 18.1402 30.8572V31.4168L18.6518 31.1239C18.8817 30.9847 19.137 30.8931 19.4027 30.8544C19.6684 30.8157 19.9392 30.8307 20.1991 30.8985C20.4589 30.9663 20.7026 31.0855 20.9159 31.2491C21.1291 31.4128 21.3076 31.6175 21.4408 31.8514C21.5741 32.0852 21.6593 32.3434 21.6916 32.6108C21.7239 32.8782 21.7025 33.1493 21.6288 33.4083C21.5551 33.6672 21.4305 33.9088 21.2624 34.1188C21.0943 34.3288 20.886 34.5029 20.6497 34.631L17.1553 36.635C16.8443 36.8217 16.4886 36.9204 16.1262 36.9204C15.7637 36.9204 15.408 36.8217 15.097 36.635L11.6026 34.631C11.139 34.3651 10.7997 33.9255 10.6592 33.4088C10.5187 32.892 10.5886 32.3405 10.8534 31.8754Z" fill="white"></path>
              </svg>
            </span>
            <span className="lg:text-lg text-base font-semibold">10% Level 1</span>
          </div>



          {/* Level 2 */}
          <div className="card flex items-center gap-8 py-4 lg:py-5 px-8">
            <span className="w-10 lg:w-16 h-10 lg:h-16 flex items-center justify-center bg-primary rounded-[10px]">
              <svg className="w-5 lg:w-auto" width="33" height="37" viewBox="0 0 33 37" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12.7297 22.9999V21.7999C13.0177 21.2025 13.3857 20.6692 13.8337 20.1999C14.2924 19.7305 14.7884 19.2559 15.3217 18.7759C15.8124 18.3279 16.2017 17.9705 16.4897 17.7039C16.7777 17.4372 16.9804 17.1812 17.0977 16.9359C17.2257 16.6905 17.2897 16.3972 17.2897 16.0559C17.2897 15.1812 16.7244 14.7439 15.5937 14.7439C15.1564 14.7439 14.7244 14.7972 14.2977 14.9039C13.871 14.9999 13.4657 15.1225 13.0817 15.2719V13.0479C13.4977 12.8985 13.983 12.7759 14.5377 12.6799C15.103 12.5839 15.663 12.5359 16.2177 12.5359C17.423 12.5359 18.3404 12.8399 18.9697 13.4479C19.599 14.0559 19.9137 14.9092 19.9137 16.0079C19.9137 16.6265 19.7697 17.1652 19.4817 17.6239C19.1937 18.0719 18.7617 18.5465 18.1857 19.0479C17.759 19.4105 17.375 19.7465 17.0337 20.0559C16.703 20.3545 16.4204 20.6745 16.1857 21.0159H20.0097V22.9999H12.7297Z" fill="white"></path>
                <path fillRule="evenodd" clipRule="evenodd" d="M15.8318 0.820583C16.136 0.646257 16.4804 0.554565 16.8307 0.554565C17.1811 0.554565 17.5255 0.646257 17.8297 0.820583L21.3543 2.8408C21.5905 2.96885 21.7988 3.14298 21.967 3.35296C22.1351 3.56294 22.2597 3.80451 22.3334 4.06349C22.4071 4.32247 22.4285 4.59361 22.3962 4.86098C22.3639 5.12835 22.2786 5.38654 22.1454 5.62038C22.0122 5.85422 21.8337 6.05898 21.6205 6.22262C21.4072 6.38626 21.1635 6.50547 20.9036 6.57326C20.6438 6.64104 20.373 6.65602 20.1073 6.61732C19.8416 6.57862 19.5863 6.48702 19.3564 6.3479L16.8307 4.90142L14.3051 6.3479C14.0752 6.48702 13.8199 6.57862 13.5542 6.61732C13.2885 6.65602 13.0177 6.64104 12.7579 6.57326C12.498 6.50547 12.2543 6.38626 12.041 6.22262C11.8278 6.05898 11.6493 5.85422 11.5161 5.62038C11.3829 5.38654 11.2976 5.12835 11.2653 4.86098C11.233 4.59361 11.2544 4.32247 11.3281 4.06349C11.4018 3.80451 11.5264 3.56294 11.6945 3.35296C11.8627 3.14298 12.071 2.96885 12.3072 2.8408L15.8318 0.820583ZM8.00514 7.63276C8.26993 8.09787 8.33975 8.64941 8.19926 9.16613C8.05876 9.68286 7.71945 10.1225 7.25591 10.3883L6.79268 10.655L7.25591 10.9217C7.49212 11.0497 7.70042 11.2239 7.86856 11.4338C8.03671 11.6438 8.16129 11.8854 8.235 12.1444C8.30871 12.4033 8.33005 12.6745 8.29777 12.9419C8.26548 13.2092 8.18023 13.4674 8.04701 13.7013C7.9138 13.9351 7.73531 14.1399 7.52206 14.3035C7.3088 14.4671 7.06508 14.5863 6.80522 14.6541C6.54536 14.7219 6.27462 14.7369 6.0089 14.6982C5.74319 14.6595 5.48787 14.5679 5.25796 14.4288L4.74639 14.1358V14.6954C4.74639 15.2312 4.5342 15.7451 4.15649 16.124C3.77878 16.5028 3.26649 16.7157 2.73233 16.7157C2.19817 16.7157 1.68589 16.5028 1.30818 16.124C0.930466 15.7451 0.718271 15.2312 0.718271 14.6954V10.655C0.717144 10.2921 0.81389 9.93564 0.998262 9.62338C1.18263 9.31112 1.44777 9.05469 1.76558 8.88126L5.25796 6.88124C5.72165 6.61564 6.27151 6.5456 6.78666 6.68653C7.30181 6.82745 7.74009 7.1678 8.00514 7.63276ZM25.6564 7.63276C25.9214 7.1678 26.3597 6.82745 26.8748 6.68653C27.39 6.5456 27.9399 6.61564 28.4035 6.88124L31.8939 8.88126C32.2112 9.05544 32.4761 9.31198 32.6607 9.62403C32.8453 9.93607 32.9429 10.2922 32.9432 10.655V14.6954C32.9432 15.2312 32.731 15.7451 32.3533 16.124C31.9756 16.5028 31.4633 16.7157 30.9292 16.7157C30.395 16.7157 29.8827 16.5028 29.505 16.124C29.1273 15.7451 28.9151 15.2312 28.9151 14.6954V14.1358L28.4035 14.4288C28.1736 14.5679 27.9183 14.6595 27.6526 14.6982C27.3869 14.7369 27.1161 14.7219 26.8563 14.6541C26.5964 14.5863 26.3527 14.4671 26.1394 14.3035C25.9262 14.1399 25.7477 13.9351 25.6145 13.7013C25.4813 13.4674 25.396 13.2092 25.3637 12.9419C25.3314 12.6745 25.3528 12.4033 25.4265 12.1444C25.5002 11.8854 25.6248 11.6438 25.7929 11.4338C25.9611 11.2239 26.1694 11.0497 26.4056 10.9217L26.8688 10.655L26.4056 10.3883C25.9421 10.1225 25.6027 9.68286 25.4622 9.16613C25.3217 8.64941 25.3916 8.09787 25.6564 7.63276ZM2.73233 20.7561C3.26649 20.7561 3.77878 20.9689 4.15649 21.3478C4.5342 21.7267 4.74639 22.2405 4.74639 22.7763V25.645L7.25591 27.0834C7.49212 27.2115 7.70042 27.3856 7.86856 27.5956C8.03671 27.8056 8.16129 28.0471 8.235 28.3061C8.30871 28.5651 8.33005 28.8362 8.29777 29.1036C8.26548 29.371 8.18023 29.6292 8.04701 29.863C7.9138 30.0968 7.73531 30.3016 7.52206 30.4652C7.3088 30.6289 7.06508 30.7481 6.80522 30.8159C6.54536 30.8837 6.27462 30.8986 6.0089 30.8599C5.74319 30.8212 5.48787 30.7296 5.25796 30.5905L1.73336 28.5703C1.4251 28.3937 1.16886 28.1385 0.990595 27.8305C0.812333 27.5226 0.718386 27.1728 0.718271 26.8168V22.7763C0.718271 22.2405 0.930466 21.7267 1.30818 21.3478C1.68589 20.9689 2.19817 20.7561 2.73233 20.7561ZM30.9292 20.7561C31.4633 20.7561 31.9756 20.9689 32.3533 21.3478C32.731 21.7267 32.9432 22.2405 32.9432 22.7763V26.8168C32.9431 27.1728 32.8492 27.5226 32.6709 27.8305C32.4926 28.1385 32.2364 28.3937 31.9281 28.5703L28.4035 30.5905C28.1736 30.7296 27.9183 30.8212 27.6526 30.8599C27.3869 30.8986 27.1161 30.8837 26.8563 30.8159C26.5964 30.7481 26.3527 30.6289 26.1394 30.4652C25.9262 30.3016 25.7477 30.0968 25.6145 29.863C25.4813 29.6292 25.396 29.371 25.3637 29.1036C25.3314 28.8362 25.3528 28.5651 25.4265 28.3061C25.5002 28.0471 25.6248 27.8056 25.7929 27.5956C25.9611 27.3856 26.1694 27.2115 26.4056 27.0834L28.9151 25.645V22.7763C28.9151 22.2405 29.1273 21.7267 29.505 21.3478C29.8827 20.9689 30.395 20.7561 30.9292 20.7561ZM11.5579 31.8754C11.823 31.4104 12.2613 31.0701 12.7764 30.9291C13.2916 30.7882 13.8414 30.8583 14.3051 31.1239L14.8167 31.4168V30.8572C14.8167 30.3214 15.0289 29.8075 15.4066 29.4287C15.7843 29.0498 16.2966 28.837 16.8307 28.837C17.3649 28.837 17.8772 29.0498 18.2549 29.4287C18.6326 29.8075 18.8448 30.3214 18.8448 30.8572V31.4168L19.3564 31.1239C19.5863 30.9847 19.8416 30.8931 20.1073 30.8544C20.373 30.8157 20.6438 30.8307 20.9036 30.8985C21.1635 30.9663 21.4072 31.0855 21.6205 31.2491C21.8337 31.4128 22.0122 31.6175 22.1454 31.8514C22.2786 32.0852 22.3639 32.3434 22.3962 32.6108C22.4285 32.8782 22.4071 33.1493 22.3334 33.4083C22.2597 33.6672 22.1351 33.9088 21.967 34.1188C21.7988 34.3288 21.5905 34.5029 21.3543 34.631L17.8599 36.635C17.5489 36.8217 17.1932 36.9204 16.8307 36.9204C16.4683 36.9204 16.1126 36.8217 15.8016 36.635L12.3072 34.631C11.8436 34.3651 11.5043 33.9255 11.3638 33.4088C11.2233 32.892 11.2931 32.3405 11.5579 31.8754Z" fill="white"></path>
              </svg>
            </span>
            <span className="lg:text-lg text-base font-semibold">5% Level 2</span>
          </div>

          {/* Level 3 */}
          <div className="card flex items-center gap-8 py-4 lg:py-5 px-8">
            <span className="w-10 lg:w-16 h-10 lg:h-16 flex items-center justify-center bg-primary rounded-[10px]">
              <svg className="w-5 lg:w-auto" width="58" height="62" viewBox="0 0 58 62" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect y="0.432617" width="57.1261" height="60.6097" rx="10"></rect>
                <path d="M26.8441 35.1599C26.5455 35.1599 26.1935 35.1385 25.7881 35.0959C25.3828 35.0532 24.9828 34.9945 24.5881 34.9199C24.2041 34.8345 23.8841 34.7385 23.6281 34.6319V32.4879C24.0655 32.6905 24.5348 32.8345 25.0361 32.9199C25.5375 33.0052 26.0068 33.0479 26.4441 33.0479C27.1161 33.0479 27.6175 32.9572 27.9481 32.7759C28.2895 32.5945 28.4601 32.2639 28.4601 31.7839C28.4601 31.4105 28.3161 31.1385 28.0281 30.9679C27.7508 30.7972 27.3455 30.7119 26.8121 30.7119H25.1321L25.3081 28.9039H26.7001C27.2441 28.9039 27.6388 28.8185 27.8841 28.6479C28.1295 28.4665 28.2521 28.1785 28.2521 27.7839C28.2521 27.4105 28.1028 27.1279 27.8041 26.9359C27.5161 26.7439 27.0468 26.6479 26.3961 26.6479C25.9375 26.6479 25.4735 26.7012 25.0041 26.8079C24.5348 26.9039 24.1295 27.0319 23.7881 27.1919V25.0799C24.1615 24.9305 24.6255 24.8025 25.1801 24.6959C25.7455 24.5892 26.3108 24.5359 26.8761 24.5359C28.1775 24.5359 29.1695 24.8132 29.8521 25.3679C30.5455 25.9119 30.8921 26.6105 30.8921 27.4639C30.8921 27.9545 30.7855 28.4132 30.5721 28.8399C30.3695 29.2665 30.0548 29.5865 29.6281 29.7999C30.1188 29.9705 30.4815 30.2479 30.7161 30.6319C30.9615 31.0159 31.0841 31.4799 31.0841 32.0239C31.0841 32.7385 30.9028 33.3305 30.5401 33.7999C30.1775 34.2585 29.6761 34.5999 29.0361 34.8239C28.4068 35.0479 27.6761 35.1599 26.8441 35.1599Z" fill="white"></path>
                <path fillRule="evenodd" clipRule="evenodd" d="M26.8318 12.8206C27.136 12.6463 27.4804 12.5546 27.8307 12.5546C28.1811 12.5546 28.5255 12.6463 28.8297 12.8206L32.3543 14.8408C32.5905 14.9689 32.7988 15.143 32.967 15.353C33.1351 15.5629 33.2597 15.8045 33.3334 16.0635C33.4071 16.3225 33.4285 16.5936 33.3962 16.861C33.3639 17.1283 33.2786 17.3865 33.1454 17.6204C33.0122 17.8542 32.8337 18.059 32.6205 18.2226C32.4072 18.3863 32.1635 18.5055 31.9036 18.5733C31.6438 18.641 31.373 18.656 31.1073 18.6173C30.8416 18.5786 30.5863 18.487 30.3564 18.3479L27.8307 16.9014L25.3051 18.3479C25.0752 18.487 24.8199 18.5786 24.5542 18.6173C24.2885 18.656 24.0177 18.641 23.7579 18.5733C23.498 18.5055 23.2543 18.3863 23.041 18.2226C22.8278 18.059 22.6493 17.8542 22.5161 17.6204C22.3829 17.3865 22.2976 17.1283 22.2653 16.861C22.233 16.5936 22.2544 16.3225 22.3281 16.0635C22.4018 15.8045 22.5264 15.5629 22.6945 15.353C22.8627 15.143 23.071 14.9689 23.3072 14.8408L26.8318 12.8206ZM19.0051 19.6328C19.2699 20.0979 19.3398 20.6494 19.1993 21.1661C19.0588 21.6829 18.7194 22.1225 18.2559 22.3883L17.7927 22.655L18.2559 22.9217C18.4921 23.0497 18.7004 23.2239 18.8686 23.4338C19.0367 23.6438 19.1613 23.8854 19.235 24.1444C19.3087 24.4033 19.33 24.6745 19.2978 24.9419C19.2655 25.2092 19.1802 25.4674 19.047 25.7013C18.9138 25.9351 18.7353 26.1399 18.5221 26.3035C18.3088 26.4671 18.0651 26.5863 17.8052 26.6541C17.5454 26.7219 17.2746 26.7369 17.0089 26.6982C16.7432 26.6595 16.4879 26.5679 16.258 26.4288L15.7464 26.1358V26.6954C15.7464 27.2312 15.5342 27.7451 15.1565 28.124C14.7788 28.5028 14.2665 28.7157 13.7323 28.7157C13.1982 28.7157 12.6859 28.5028 12.3082 28.124C11.9305 27.7451 11.7183 27.2312 11.7183 26.6954V22.655C11.7171 22.2921 11.8139 21.9356 11.9983 21.6234C12.1826 21.3111 12.4478 21.0547 12.7656 20.8813L16.258 18.8812C16.7216 18.6156 17.2715 18.5456 17.7867 18.6865C18.3018 18.8275 18.7401 19.1678 19.0051 19.6328ZM36.6564 19.6328C36.9214 19.1678 37.3597 18.8275 37.8748 18.6865C38.39 18.5456 38.9398 18.6156 39.4035 18.8812L42.8939 20.8813C43.2112 21.0554 43.4761 21.312 43.6607 21.624C43.8453 21.9361 43.9429 22.2922 43.9432 22.655V26.6954C43.9432 27.2312 43.731 27.7451 43.3533 28.124C42.9756 28.5028 42.4633 28.7157 41.9292 28.7157C41.395 28.7157 40.8827 28.5028 40.505 28.124C40.1273 27.7451 39.9151 27.2312 39.9151 26.6954V26.1358L39.4035 26.4288C39.1736 26.5679 38.9183 26.6595 38.6526 26.6982C38.3869 26.7369 38.1161 26.7219 37.8563 26.6541C37.5964 26.5863 37.3527 26.4671 37.1394 26.3035C36.9262 26.1399 36.7477 25.9351 36.6145 25.7013C36.4813 25.4674 36.396 25.2092 36.3637 24.9419C36.3314 24.6745 36.3528 24.4033 36.4265 24.1444C36.5002 23.8854 36.6248 23.6438 36.7929 23.4338C36.9611 23.2239 37.1694 23.0497 37.4056 22.9217L37.8688 22.655L37.4056 22.3883C36.9421 22.1225 36.6027 21.6829 36.4622 21.1661C36.3217 20.6494 36.3916 20.0979 36.6564 19.6328ZM13.7323 32.7561C14.2665 32.7561 14.7788 32.9689 15.1565 33.3478C15.5342 33.7267 15.7464 34.2405 15.7464 34.7763V37.645L18.2559 39.0834C18.4921 39.2115 18.7004 39.3856 18.8686 39.5956C19.0367 39.8056 19.1613 40.0471 19.235 40.3061C19.3087 40.5651 19.33 40.8362 19.2978 41.1036C19.2655 41.371 19.1802 41.6292 19.047 41.863C18.9138 42.0968 18.7353 42.3016 18.5221 42.4652C18.3088 42.6289 18.0651 42.7481 17.8052 42.8159C17.5454 42.8837 17.2746 42.8986 17.0089 42.8599C16.7432 42.8212 16.4879 42.7296 16.258 42.5905L12.7334 40.5703C12.4251 40.3937 12.1689 40.1385 11.9906 39.8305C11.8123 39.5226 11.7184 39.1728 11.7183 38.8168V34.7763C11.7183 34.2405 11.9305 33.7267 12.3082 33.3478C12.6859 32.9689 13.1982 32.7561 13.7323 32.7561ZM41.9292 32.7561C42.4633 32.7561 42.9756 32.9689 43.3533 33.3478C43.731 33.7267 43.9432 34.2405 43.9432 34.7763V38.8168C43.9431 39.1728 43.8492 39.5226 43.6709 39.8305C43.4926 40.1385 43.2364 40.3937 42.9281 40.5703L39.4035 42.5905C39.1736 42.7296 38.9183 42.8212 38.6526 42.8599C38.3869 42.8986 38.1161 42.8837 37.8563 42.8159C37.5964 42.7481 37.3527 42.6289 37.1394 42.4652C36.9262 42.3016 36.7477 42.0968 36.6145 41.863C36.4813 41.6292 36.396 41.371 36.3637 41.1036C36.3314 40.8362 36.3528 40.5651 36.4265 40.3061C36.5002 40.0471 36.6248 39.8056 36.7929 39.5956C36.9611 39.3856 37.1694 39.2115 37.4056 39.0834L39.9151 37.645V34.7763C39.9151 34.2405 40.1273 33.7267 40.505 33.3478C40.8827 32.9689 41.395 32.7561 41.9292 32.7561ZM22.5579 43.8754C22.823 43.4104 23.2613 43.0701 23.7764 42.9291C24.2916 42.7882 24.8414 42.8583 25.3051 43.1239L25.8167 43.4168V42.8572C25.8167 42.3214 26.0289 41.8075 26.4066 41.4287C26.7843 41.0498 27.2966 40.837 27.8307 40.837C28.3649 40.837 28.8772 41.0498 29.2549 41.4287C29.6326 41.8075 29.8448 42.3214 29.8448 42.8572V43.4168L30.3564 43.1239C30.5863 42.9847 30.8416 42.8931 31.1073 42.8544C31.373 42.8157 31.6438 42.8307 31.9036 42.8985C32.1635 42.9663 32.4072 43.0855 32.6205 43.2491C32.8337 43.4128 33.0122 43.6175 33.1454 43.8514C33.2786 44.0852 33.3639 44.3434 33.3962 44.6108C33.4285 44.8782 33.4071 45.1493 33.3334 45.4083C33.2597 45.6672 33.1351 45.9088 33.967 46.1188C32.7988 46.3288 32.5905 46.5029 32.3543 46.631L28.8599 48.635C28.5489 48.8217 28.1932 48.9204 27.8307 48.9204C27.4683 48.9204 27.1126 48.8217 26.8016 48.635L23.3072 46.631C22.8436 46.3651 22.5043 45.9255 22.3638 45.4088C22.2233 44.892 22.2931 44.3405 22.5579 43.8754Z" fill="white"></path>
              </svg>
            </span>
            <span className="lg:text-lg text-base font-semibold">3% Level 3</span>
          </div>
        </div>

        {/* Level 4 */}
        <div className="relative w-full container grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card flex items-center gap-8 py-4 lg:py-5 px-8">
            <span className="w-10 lg:w-16 h-10 lg:h-16 flex items-center justify-center bg-primary rounded-[10px]">
              <svg className="w-5 lg:w-auto" width="33" height="37" viewBox="0 0 33 37" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M15.0649 22.9999V15.0639L13.3689 15.3359V13.1759L17.6409 12.5359V22.9999H15.0649Z" fill="white"></path>
                <path fillRule="evenodd" clipRule="evenodd" d="M15.1272 0.820583C15.4314 0.646257 15.7758 0.554565 16.1262 0.554565C16.4766 0.554565 16.8209 0.646257 17.1251 0.820583L20.6497 2.8408C20.886 2.96885 21.0943 3.14298 21.2624 3.35296C21.4305 3.56294 21.5551 3.80451 21.6288 4.06349C21.7025 4.32247 21.7239 4.59361 21.6916 4.86098C21.6593 5.12835 21.5741 5.38654 21.4408 5.62038C21.3076 5.85422 21.1291 6.05898 20.9159 6.22262C20.7026 6.38626 20.4589 6.50547 20.1991 6.57326C19.9392 6.64104 19.6684 6.65602 19.4027 6.61732C19.137 6.57862 18.8817 6.48702 18.6518 6.3479L16.1262 4.90142L13.6005 6.3479C13.3706 6.48702 13.1153 6.57862 12.8496 6.61732C12.5839 6.65602 12.3131 6.64104 12.0533 6.57326C11.7934 6.50547 11.5497 6.38626 11.3364 6.22262C11.1232 6.05898 10.9447 5.85422 10.8115 5.62038C10.6783 5.38654 10.593 5.12835 10.5607 4.86098C10.5284 4.59361 10.5498 4.32247 10.6235 4.06349C10.6972 3.80451 10.8218 3.56294 10.9899 3.35296C11.1581 3.14298 11.3664 2.96885 11.6026 2.8408L15.1272 0.820583ZM7.30055 7.63276C7.56534 8.09787 7.63516 8.64941 7.49467 9.16613C7.35417 9.68286 7.01486 10.1225 6.55132 10.3883L6.08809 10.655L6.55132 10.9217C6.78753 11.0497 6.99583 11.2239 7.16397 11.4338C7.33212 11.6438 7.45671 11.8854 7.53041 12.1444C7.60412 12.4033 7.62546 12.6745 7.59318 12.9419C7.56089 13.2092 7.47564 13.4674 7.34242 13.7013C7.20921 13.9351 7.03072 14.1399 6.81747 14.3035C6.60421 14.4671 6.36049 14.5863 6.10063 14.6541C5.84077 14.7219 5.57003 14.7369 5.30431 14.6982C5.0386 14.6595 4.78328 14.5679 4.55337 14.4288L4.0418 14.1358V14.6954C4.0418 15.2312 3.82961 15.7451 3.4519 16.124C3.07419 16.5028 2.5619 16.7157 2.02774 16.7157C1.49358 16.7157 0.981295 16.5028 0.603586 16.124C0.225876 15.7451 0.0136816 15.2312 0.0136816 14.6954V10.655C0.0125544 10.2921 0.1093 9.93564 0.293672 9.62338C0.478044 9.31112 0.743178 9.05469 1.06099 8.88126L4.55337 6.88124C5.01706 6.61564 5.56692 6.5456 6.08207 6.68653C6.59722 6.82745 7.0355 7.1678 7.30055 7.63276ZM24.9518 7.63276C25.2168 7.1678 25.6551 6.82745 26.1702 6.68653C26.6854 6.5456 27.2353 6.61564 27.6989 6.88124L31.1893 8.88126C31.5067 9.05544 31.7715 9.31198 31.9561 9.62403C32.1407 9.93607 32.2383 10.2922 32.2386 10.655V14.6954C32.2386 15.2312 32.0264 15.7451 31.6487 16.124C31.271 16.5028 30.7587 16.7157 30.2246 16.7157C29.6904 16.7157 29.1781 16.5028 28.8004 16.124C28.4227 15.7451 28.2105 15.2312 28.2105 14.6954V14.1358L27.6989 14.4288C27.469 14.5679 27.2137 14.6595 26.948 14.6982C26.6823 14.7369 26.4115 14.7219 26.1517 14.6541C25.8918 14.5863 25.6481 14.4671 25.4348 14.3035C25.2216 14.1399 25.0431 13.9351 24.9099 13.7013C24.7767 13.4674 24.6914 13.2092 24.6591 12.9419C24.6269 12.6745 24.6482 12.4033 24.7219 12.1444C24.7956 11.8854 24.9202 11.6438 25.0883 11.4338C25.2565 11.2239 25.4648 11.0497 25.701 10.9217L26.1642 10.655L25.701 10.3883C25.2375 10.1225 24.8981 9.68286 24.7577 9.16613C24.6172 8.64941 24.687 8.09787 24.9518 7.63276ZM2.02774 20.7561C2.5619 20.7561 3.07419 20.9689 3.4519 21.3478C3.82961 21.7267 4.0418 22.2405 4.0418 22.7763V25.645L6.55132 27.0834C6.78753 27.2115 6.99583 27.3856 7.16397 27.5956C7.33212 27.8056 7.45671 28.0471 7.53041 28.3061C7.60412 28.5651 7.62546 28.8362 7.59318 29.1036C7.56089 29.371 7.47564 29.6292 7.34242 29.863C7.20921 30.0968 7.03072 30.3016 6.81747 30.4652C6.60421 30.6289 6.36049 30.7481 6.10063 30.8159C5.84077 30.8837 5.57003 30.8986 5.30431 30.8599C5.0386 30.8212 4.78328 30.7296 4.55337 30.5905L1.02877 28.5703C0.720507 28.3937 0.464266 28.1385 0.286005 27.8305C0.107743 27.5226 0.0137961 27.1728 0.0136816 26.8168V22.7763C0.0136816 22.2405 0.225876 21.7267 0.603586 21.3478C0.981295 20.9689 1.49358 20.7561 2.02774 20.7561ZM30.2246 20.7561C30.7587 20.7561 31.271 20.9689 31.6487 21.3478C32.0264 21.7267 32.2386 22.2405 32.2386 22.7763V26.8168C32.2385 27.1728 32.1446 27.5226 31.9663 27.8305C31.7881 28.1385 31.5318 28.3937 31.2236 28.5703L27.6989 30.5905C27.469 30.7296 27.2137 30.8212 26.948 30.8599C26.6823 30.8986 26.4115 30.8837 26.1517 30.8159C25.8918 30.7481 25.6481 30.6289 25.4348 30.4652C25.2216 30.3016 25.0431 30.0968 24.9099 29.863C24.7767 29.6292 24.6914 29.371 24.6591 29.1036C24.6269 28.8362 24.6482 28.5651 24.7219 28.3061C24.7956 28.0471 24.9202 27.8056 25.0883 27.5956C25.2565 27.3856 25.4648 27.2115 25.701 27.0834L28.2105 25.645V22.7763C28.2105 22.2405 28.4227 21.7267 28.8004 21.3478C29.1781 20.9689 29.6904 20.7561 30.2246 20.7561ZM10.8534 31.8754C11.1184 31.4104 11.5567 31.0701 12.0718 30.9291C12.587 30.7882 13.1368 30.8583 13.6005 31.1239L14.1121 31.4168V30.8572C14.1121 30.3214 14.3243 29.8075 14.702 29.4287C15.0797 29.0498 15.592 28.837 16.1262 28.837C16.6603 28.837 17.1726 29.0498 17.5503 29.4287C17.928 29.8075 18.1402 30.3214 18.1402 30.8572V31.4168L18.6518 31.1239C18.8817 30.9847 19.137 30.8931 19.4027 30.8544C19.6684 30.8157 19.9392 30.8307 20.1991 30.8985C20.4589 30.9663 20.7026 31.0855 20.9159 31.2491C21.1291 31.4128 21.3076 31.6175 21.4408 31.8514C21.5741 32.0852 21.6593 32.3434 21.6916 32.6108C21.7239 32.8782 21.7025 33.1493 21.6288 33.4083C21.5551 33.6672 21.4305 33.9088 21.2624 34.1188C21.0943 34.3288 20.886 34.5029 20.6497 34.631L17.1553 36.635C16.8443 36.8217 16.4886 36.9204 16.1262 36.9204C15.7637 36.9204 15.408 36.8217 15.097 36.635L11.6026 34.631C11.139 34.3651 10.7997 33.9255 10.6592 33.4088C10.5187 32.892 10.5886 32.3405 10.8534 31.8754Z" fill="white"></path>
              </svg>
            </span>
            <span className="lg:text-lg text-base font-semibold">2% Level 4</span>
          </div>
        </div>

        <p className="text-center text-gray-300 max-w-4xl mx-auto">
          It's simple — invite, earn, and grow. The more you share, the more you gain. <br />
          Start referring today and turn your network into a growing source of income with ZAN!
        </p>
      </section>


      {/* Footer */}

<footer className="w-full flex flex-col items-center px-5 lg:px-10 py-10 bg-black border-t border-gray-800">
  <div className="w-full container flex flex-col items-center gap-5 lg:gap-8">
    <a href="#" className="w-11 h-11 flex items-center justify-center bg-white hover:bg-primary rounded-full duration-300">
      <svg width="14" height="16" viewBox="0 0 14 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M1.81814 6.34855L6.93177 1.04552M6.93177 1.04552L12.0454 6.34855M6.93177 1.04552L6.93177 14.6819" stroke="black" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
      </svg>
    </a>
    
    <p className="text-sm lg:text-base text-white text-opacity-50 lg:leading-loose text-center">
      <b>ZAN</b> is powered by blockchain-based staking to generate steady and sustainable income. By locking your POL tokens into our smart contract, you earn a fixed 5% daily return — automatically, securely, and without any trading risk. <br />
      Join ZAN today and let your crypto grow passively through the power of decentralized staking!
    </p>

    <div className="flex flex-col gap-3 w-full max-w-md">
      <a href="https://t.me/" className="card group w-full flex items-center justify-center gap-5 px-4 lg:px-5 py-2 lg:py-3 bg-gray-800 hover:bg-gray-700 rounded-xl duration-300">
        <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold">T</span>
        </div>
        <span className="group-hover:text-primary duration-300">Telegram Channel</span>
      </a>
      
      <a href="https://polygonscan.com" className="card group w-full flex items-center justify-center gap-5 px-4 lg:px-5 py-2 lg:py-3 bg-gray-800 hover:bg-gray-700 rounded-xl duration-300">
        <div className="w-8 h-8 bg-purple-500 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold">M</span>
        </div>
        <span className="group-hover:text-primary duration-300">Verified Contract</span>
      </a>
      
      <a href="https://rewards" className="card group w-full flex items-center justify-center gap-5 px-4 lg:px-5 py-2 lg:py-3 bg-gray-800 hover:bg-gray-700 rounded-xl duration-300">
        <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center">
          <span className="text-white font-bold">R</span>
        </div>
        <span className="group-hover:text-primary duration-300">View your Total Rewards</span>
      </a>
    </div>

    <p className="text-sm lg:text-base text-white text-opacity-50 lg:leading-loose text-center">
      Disclaimer: Only stake funds you can afford to lose. This is not a get-rich-quick scheme.
    </p>
    
    <p className="text-[#A1A1AA] text-xs text-center">
      ©2025 | All Rights Reserved | Version: #179b05b
    </p>
  </div>

</footer>
    </div>
  );
};

export default ZANApp;