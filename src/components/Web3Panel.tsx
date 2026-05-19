"use client";

import React, { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { parseUnits } from 'viem';
import { Sparkles, Calendar, Zap, MessageSquare, Trophy, Radio, RefreshCw } from 'lucide-react';

const USDC_CONTRACT = '0x3600000000000000000000000000000000000000';
const TREASURY_ADDRESS = '0x000000000000000000000000000000000000dEaD'; // Developer Treasury

const ERC20_ABI = [
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'recipient', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

export default function Web3Panel() {
  const { address, isConnected } = useAccount();
  const { 
    leaderboard, 
    activities, 
    playerStats, 
    isLoading,
    fetchLeaderboard, 
    fetchActivityFeed, 
    fetchPlayerStats,
    recordGM,
    recordGN,
    recordDailyCheckin
  } = useGameStore();

  const { writeContract, data: txHash, error: txError, isPending: isTxPending } = useWriteContract();
  const [activeAction, setActiveAction] = useState<'none' | 'GM' | 'GN' | 'CHECKIN'>('none');
  const [actionError, setActionError] = useState('');

  // Cooldown timers state
  const [gnCooldown, setGnCooldown] = useState<string | null>(null);
  const [checkinCooldown, setCheckinCooldown] = useState<string | null>(null);

  const { isLoading: isTxConfirming, isSuccess: isTxSuccess } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  // Fetch initial data
  useEffect(() => {
    fetchLeaderboard();
    fetchActivityFeed();
  }, [fetchLeaderboard, fetchActivityFeed]);

  // Fetch player stats when wallet connects
  useEffect(() => {
    if (isConnected && address) {
      fetchPlayerStats(address);
    }
  }, [isConnected, address, fetchPlayerStats]);

  // Calculate cooldowns in real-time
  useEffect(() => {
    const interval = setInterval(() => {
      if (!playerStats) return;

      const now = Date.now();
      const oneDay = 24 * 60 * 60 * 1000;

      // GN cooldown
      if (playerStats.last_gn_timestamp) {
        const diff = oneDay - (now - playerStats.last_gn_timestamp);
        if (diff > 0) {
          const hours = Math.floor(diff / (60 * 60 * 1000));
          const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
          const secs = Math.floor((diff % (60 * 1000)) / 1000);
          setGnCooldown(`${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
        } else {
          setGnCooldown(null);
        }
      } else {
        setGnCooldown(null);
      }

      // Check-in cooldown
      if (playerStats.last_checkin_timestamp) {
        const diff = oneDay - (now - playerStats.last_checkin_timestamp);
        if (diff > 0) {
          const hours = Math.floor(diff / (60 * 60 * 1000));
          const mins = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
          const secs = Math.floor((diff % (60 * 1000)) / 1000);
          setCheckinCooldown(`${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`);
        } else {
          setCheckinCooldown(null);
        }
      } else {
        setCheckinCooldown(null);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [playerStats]);

  // Handle successful transaction execution
  useEffect(() => {
    if (isTxSuccess && activeAction !== 'none') {
      const runAction = async () => {
        if (!address) return;
        if (activeAction === 'GM') {
          await recordGM(address);
        } else if (activeAction === 'GN') {
          await recordGN(address);
        } else if (activeAction === 'CHECKIN') {
          await recordDailyCheckin(address);
        }
        setActiveAction('none');
        await fetchPlayerStats(address);
      };
      runAction();
    }
  }, [isTxSuccess, activeAction, address, recordGM, recordGN, recordDailyCheckin, fetchPlayerStats]);

  // Handle transaction errors
  useEffect(() => {
    if (txError) {
      setActionError(txError.message || 'Transaction rejected by user.');
      setActiveAction('none');
    }
  }, [txError]);

  const executeTx = async (action: 'GM' | 'GN' | 'CHECKIN') => {
    if (!isConnected || !address) {
      setActionError('Wallet not connected.');
      return;
    }
    setActionError('');
    setActiveAction(action);

    try {
      writeContract({
        address: USDC_CONTRACT,
        abi: ERC20_ABI,
        functionName: 'transfer',
        args: [TREASURY_ADDRESS, parseUnits('0.1', 6)], // 0.1 USDC
      });
    } catch (err: any) {
      setActionError(err.message || 'Failed to initiate transaction.');
      setActiveAction('none');
    }
  };

  const formatAddress = (addr: string) => {
    if (!addr) return '';
    return `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;
  };

  return (
    <div className="w-full max-w-6xl mx-auto mt-12 grid grid-cols-1 lg:grid-cols-3 gap-8 px-4">
      {/* COLUMN 1: Web3 Controls & Player Stats */}
      <div className="flex flex-col space-y-6">
        <div className="cyber-panel p-6 rounded-xl border border-cyan-500/25">
          <div className="flex items-center space-x-2 mb-6">
            <Zap className="text-cyan-400 w-5 h-5 filter drop-shadow-[0_0_5px_cyan]" />
            <h3 className="text-xl font-bold uppercase tracking-wider text-white">Daily Actions</h3>
          </div>

          <div className="space-y-4">
            {/* Daily Check-In */}
            <div className="p-4 rounded-lg bg-gray-950/40 border border-cyan-500/10">
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm font-mono text-cyan-300 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-cyan-400" /> Daily Check-In
                </span>
                <span className="text-xs text-yellow-400 font-bold font-mono">+10 Points</span>
              </div>
              <button
                disabled={activeAction !== 'none' || isTxConfirming || !!checkinCooldown || !isConnected}
                onClick={() => executeTx('CHECKIN')}
                className="w-full py-2.5 px-4 rounded font-bold uppercase tracking-wider text-sm text-center neon-button disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {checkinCooldown ? `Cooldown: ${checkinCooldown}` : 'Check-In (0.1 USDC)'}
              </button>
            </div>

            {/* Send GM */}
            <div className="p-4 rounded-lg bg-gray-950/40 border border-cyan-500/10">
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm font-mono text-cyan-300 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-cyan-400" /> Send Good Morning (GM)
                </span>
                <span className="text-xs text-yellow-400 font-bold font-mono">+5 Points</span>
              </div>
              <button
                disabled={activeAction !== 'none' || isTxConfirming || !isConnected}
                onClick={() => executeTx('GM')}
                className="w-full py-2.5 px-4 rounded font-bold uppercase tracking-wider text-sm text-center neon-button disabled:opacity-50"
              >
                Send GM (0.1 USDC)
              </button>
            </div>

            {/* Send GN (with 24h Cooldown) */}
            <div className="p-4 rounded-lg bg-gray-950/40 border border-cyan-500/10">
              <div className="flex justify-between items-center mb-3">
                <span className="text-sm font-mono text-cyan-300 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-pink-400" /> Send Good Night (GN)
                </span>
                <span className="text-xs text-yellow-400 font-bold font-mono">+5 Points</span>
              </div>
              <button
                disabled={activeAction !== 'none' || isTxConfirming || !!gnCooldown || !isConnected}
                onClick={() => executeTx('GN')}
                className="w-full py-2.5 px-4 rounded font-bold uppercase tracking-wider text-sm text-center neon-button-pink disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {gnCooldown ? `Cooldown: ${gnCooldown}` : 'Send GN (0.1 USDC)'}
              </button>
            </div>
          </div>

          {activeAction !== 'none' && (
            <div className="mt-4 p-3 rounded bg-cyan-950/20 border border-cyan-500/20 text-center animate-pulse">
              <p className="text-xs text-cyan-400 font-mono">
                {isTxConfirming ? 'Confirming receipt...' : `Processing ${activeAction} transaction...`}
              </p>
            </div>
          )}

          {actionError && (
            <p className="mt-4 text-xs text-red-500 text-center font-mono">{actionError}</p>
          )}
        </div>

        {/* Player Stats Panel */}
        {isConnected && playerStats && (
          <div className="cyber-panel p-6 rounded-xl border border-pink-500/25">
            <div className="flex items-center space-x-2 mb-4">
              <Sparkles className="text-pink-400 w-5 h-5 filter drop-shadow-[0_0_5px_pink]" />
              <h3 className="text-xl font-bold uppercase tracking-wider text-white">Your Stats</h3>
            </div>
            <div className="grid grid-cols-2 gap-4 text-center font-mono">
              <div className="p-3 bg-gray-950/50 rounded border border-gray-900">
                <p className="text-xs text-gray-500 uppercase">High Score</p>
                <p className="text-lg font-bold text-yellow-400">{playerStats.high_score}</p>
              </div>
              <div className="p-3 bg-gray-950/50 rounded border border-gray-900">
                <p className="text-xs text-gray-500 uppercase">Races Played</p>
                <p className="text-lg font-bold text-cyan-400">{playerStats.races_played}</p>
              </div>
              <div className="p-3 bg-gray-950/50 rounded border border-gray-900">
                <p className="text-xs text-gray-500 uppercase">GMs Sent</p>
                <p className="text-lg font-bold text-pink-400">{playerStats.gm_count}</p>
              </div>
              <div className="p-3 bg-gray-950/50 rounded border border-gray-900">
                <p className="text-xs text-gray-500 uppercase">GNs Sent</p>
                <p className="text-lg font-bold text-purple-400">{playerStats.gn_count}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* COLUMN 2: Leaderboard */}
      <div className="cyber-panel p-6 rounded-xl border border-cyan-500/25 flex flex-col h-[520px]">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <Trophy className="text-yellow-400 w-5 h-5 filter drop-shadow-[0_0_5px_#eab308]" />
            <h3 className="text-xl font-bold uppercase tracking-wider text-white">High Scores</h3>
          </div>
          <button 
            onClick={() => fetchLeaderboard()}
            disabled={isLoading}
            className="text-gray-400 hover:text-cyan-400 transition-colors p-1"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex-grow overflow-y-auto space-y-3 pr-1 scrollbar-thin scrollbar-thumb-cyan-500/20">
          {leaderboard.length === 0 ? (
            <p className="text-center text-sm text-gray-500 font-mono mt-20">No scores recorded yet</p>
          ) : (
            leaderboard.map((player, index) => {
              const isCurrentUser = address && player.wallet_address.toLowerCase() === address.toLowerCase();
              return (
                <div 
                  key={player.wallet_address}
                  className={`p-3 rounded-lg border flex items-center justify-between ${
                    isCurrentUser 
                      ? 'bg-cyan-950/30 border-cyan-400 shadow-[0_0_10px_rgba(0,255,255,0.1)]' 
                      : 'bg-gray-950/40 border-gray-900'
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <span className={`w-6 text-center font-bold font-mono ${
                      index === 0 ? 'text-yellow-400 text-lg' : index === 1 ? 'text-gray-300' : index === 2 ? 'text-amber-600' : 'text-gray-500'
                    }`}>
                      #{index + 1}
                    </span>
                    <div className="flex flex-col">
                      <span className={`text-sm font-mono ${isCurrentUser ? 'text-cyan-300 font-bold' : 'text-gray-300'}`}>
                        {formatAddress(player.wallet_address)}
                      </span>
                      <span className="text-[10px] text-gray-500 font-mono">
                        {player.races_played} races | GM: {player.gm_count} | GN: {player.gn_count}
                      </span>
                    </div>
                  </div>
                  <span className="text-lg font-bold font-mono text-yellow-400 tracking-wider">
                    {player.high_score.toString().padStart(5, '0')}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* COLUMN 3: Live Activity Feed */}
      <div className="cyber-panel p-6 rounded-xl border border-cyan-500/25 flex flex-col h-[520px]">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <Radio className="text-pink-500 w-5 h-5 filter drop-shadow-[0_0_5px_#ec4899] animate-pulse" />
            <h3 className="text-xl font-bold uppercase tracking-wider text-white">Live Grid Feed</h3>
          </div>
          <button 
            onClick={() => fetchActivityFeed()}
            className="text-gray-400 hover:text-pink-400 transition-colors p-1"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-grow overflow-y-auto space-y-3 pr-1 scrollbar-thin scrollbar-thumb-pink-500/20">
          {activities.length === 0 ? (
            <p className="text-center text-sm text-gray-500 font-mono mt-20">Monitoring the grid...</p>
          ) : (
            activities.map((act) => {
              let text = '';
              let badgeColor = '';
              
              if (act.action_type === 'RACE_START') {
                text = 'deployed a custom speed engine';
                badgeColor = 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
              } else if (act.action_type === 'SCORE_SUBMIT') {
                text = `submitted score: ${act.score}`;
                badgeColor = 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20';
              } else if (act.action_type === 'GM') {
                text = 'cast GM to the network grid';
                badgeColor = 'bg-green-500/10 text-green-400 border-green-500/20';
              } else if (act.action_type === 'GN') {
                text = 'completed GN grid upload';
                badgeColor = 'bg-purple-500/10 text-purple-400 border-purple-500/20';
              } else if (act.action_type === 'DAILY_CHECKIN') {
                text = 'initiated daily warp recharge';
                badgeColor = 'bg-pink-500/10 text-pink-400 border-pink-500/20';
              }

              return (
                <div key={act.id} className="p-3 rounded-lg bg-gray-950/40 border border-gray-900/60 flex flex-col space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-400 font-mono">
                      {formatAddress(act.wallet_address)}
                    </span>
                    <span className={`text-[9px] uppercase px-1.5 py-0.5 rounded border ${badgeColor} font-mono font-semibold`}>
                      {act.action_type}
                    </span>
                  </div>
                  <p className="text-xs text-gray-300">{text}</p>
                  <span className="text-[9px] text-gray-500 text-right font-mono">
                    {new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
