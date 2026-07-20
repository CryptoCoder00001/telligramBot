import React, { useState, useEffect } from 'react';
import { trpc } from '../trpc';
import { ethers } from 'ethers';

declare global {
  interface Window {
    ethereum?: any;
  }
}

// Smart Contract ABI
const AQPOL_ABI = [{"inputs":[],"stateMutability":"nonpayable","type":"constructor"},{"inputs":[{"internalType":"address payable","name":"to","type":"address"},{"internalType":"uint256","name":"amount","type":"uint256"}],"name":"claim","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"claimReferralRewards","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[],"name":"contractBalance","outputs":[{"internalType":"uint256","name":"","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"refCode","type":"uint256"}],"name":"deposit","outputs":[],"stateMutability":"payable","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserDividends","outputs":[{"internalType":"uint256","name":"totalProfit","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"address","name":"userAddr","type":"address"}],"name":"getUserInfo","outputs":[{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"","type":"uint256"}],"name":"referralCodeToAddress","outputs":[{"internalType":"address","name":"","type":"address"}],"stateMutability":"view","type":"function"},{"inputs":[{"internalType":"uint256","name":"newROI","type":"uint256"}],"name":"setDailyROI","outputs":[],"stateMutability":"nonpayable","type":"function"},{"inputs":[{"internalType":"address","name":"","type":"address"}],"name":"users","outputs":[{"internalType":"uint256","name":"totalDeposit","type":"uint256"},{"internalType":"uint256","name":"totalWithdraw","type":"uint256"},{"internalType":"uint256","name":"id","type":"uint256"},{"internalType":"uint256","name":"referralCode","type":"uint256"},{"internalType":"uint256","name":"referrerCode","type":"uint256"},{"internalType":"address","name":"referrer","type":"address"},{"internalType":"uint256","name":"totalBonus","type":"uint256"},{"internalType":"uint256","name":"totalReferralRewards","type":"uint256"}],"stateMutability":"view","type":"function"},{"inputs":[],"name":"withdrawProfit","outputs":[],"stateMutability":"nonpayable","type":"function"},{"stateMutability":"payable","type":"receive"}];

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
        }
      } catch (error) {
        console.error('Error checking wallet connection:', error);
      }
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
    localStorage.removeItem('connectedWallet');
  };

  // Listen for account changes
  useEffect(() => {
    if (typeof window.ethereum !== 'undefined') {
      window.ethereum.on('accountsChanged', (accounts: string[]) => {
        if (accounts.length > 0) {
          setUserAddress(accounts[0]);
          setWalletConnected(true);
          trpc.connectWallet.mutate({ address: accounts[0] });
        } else {
          disconnectWallet();
        }
      });

      return () => {
        window.ethereum.removeListener('accountsChanged', () => {});
      };
    }
  }, []);

  // Fetch user data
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
          amount: prepareResult.data.amount
        });

        setTransactionStatus('success');
        setTransactionMessage('Withdrawal successful!');
        
        refetchUser();
        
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
          amount: prepareResult.data.amount
        });

        setTransactionStatus('success');
        setTransactionMessage('Referral rewards claimed successfully!');
        
        refetchUser();
        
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
    return `${baseUrl}?ref=${userData?.referralCode || userAddress}`;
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
        <div className="w-full container flex flex-col lg:flex-row items-center justify-between gap-20 lg:gap-5">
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
                        {userData?.totalDeposit ? parseFloat(userData.totalDeposit).toFixed(4) : '0.0000'} POL
                      </span>
                    </div>
                    <div className="w-full flex flex-col md:items-center gap-4 p-5 border border-white border-opacity-30 rounded-xl">
                      <span className="text-primary">Daily Reward</span>
                      <hr className="w-14" />
                      <span className="text-2xl font-bold">
                        {userData?.totalDeposit ? (parseFloat(userData.totalDeposit) * 0.05).toFixed(4) : '0.0000'} POL
                      </span>
                    </div>
                  </div>

                  {/* Referral Input */}
                  {!referralCode && (!userData?.totalDeposit || parseFloat(userData.totalDeposit) === 0) && (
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
                  {userData?.availableDividends ? parseFloat(userData.availableDividends).toFixed(8) : '0.00000000'} POL
                </span>
                <p className="text-sm text-gray-400">
                  Total Withdrawn: {userData?.totalWithdraw ? parseFloat(userData.totalWithdraw).toFixed(4) : '0.0000'} POL
                </p>
              </div>
              <button 
                className="w-fit min-w-[180px] h-fit flex gap-4 items-center bg-white hover:bg-primary text-sm lg:text-base text-black px-5 lg:px-8 py-3 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={handleWithdrawProfit}
                disabled={!walletConnected || !userData?.availableDividends || parseFloat(userData.availableDividends) <= 0}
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
            {walletConnected && userData && (
              <div className="grid grid-cols-2 gap-4 mt-6">
                <div className="bg-gray-800/50 p-4 rounded-xl">
                  <p className="text-gray-400 text-sm">Total Referrals</p>
                  <p className="text-xl font-bold">{userData.totalReferrals || 0}</p>
                </div>
                <div className="bg-gray-800/50 p-4 rounded-xl">
                  <p className="text-gray-400 text-sm">Available Commission</p>
                  <p className="text-xl font-bold">{userData.totalBonus ? parseFloat(userData.totalBonus).toFixed(4) : '0.0000'} POL</p>
                </div>
              </div>
            )}

            {/* Claim Referral Rewards Button */}
            {walletConnected && userData && parseFloat(userData.totalBonus) > 0 && (
              <button 
                className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-3 px-5 rounded-xl duration-300 mt-4 disabled:opacity-50"
                onClick={handleClaimReferralRewards}
              >
                Claim Referral Rewards ({parseFloat(userData.totalBonus).toFixed(4)} POL)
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
            <a href="https://t.me/ZAN" className="card group w-full flex items-center justify-center gap-5 px-4 lg:px-5 py-2 lg:py-3 bg-gray-800 hover:bg-gray-700 rounded-xl duration-300">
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