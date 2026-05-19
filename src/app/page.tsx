"use client";

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useGameStore } from '../store/useGameStore';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount } from 'wagmi';
import Web3Panel from '../components/Web3Panel';

// Dynamically import the GameCanvas to avoid SSR issues with window/canvas
const GameCanvas = dynamic(() => import('../components/GameCanvas'), { 
  ssr: false,
  loading: () => <div className="w-full h-[600px] max-w-2xl mx-auto flex items-center justify-center border-2 border-cyan-500 rounded-lg bg-black text-cyan-400 font-mono animate-pulse">Initializing Speed Systems...</div>
});

export default function Home() {
  const { highScore, fetchPlayerStats } = useGameStore();
  const { address, isConnected } = useAccount();

  // Fetch/sync user data once connected
  useEffect(() => {
    if (isConnected && address) {
      fetchPlayerStats(address);
    }
  }, [isConnected, address, fetchPlayerStats]);

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-pink-500 selection:text-white pb-10">
      {/* Sleek Futuristic Navbar */}
      <header className="w-full border-b border-cyan-500/30 bg-black/50 backdrop-blur-md sticky top-0 z-50 shadow-[0_4px_20px_rgba(0,255,255,0.05)]">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-full bg-cyan-400 shadow-[0_0_15px_#00ffff] animate-pulse" />
            <h1 className="text-2xl font-black tracking-wider neon-text-cyan uppercase">
              Turbo<span className="neon-text-pink">Drift</span> <span className="text-[10px] tracking-widest text-yellow-400 border border-yellow-400 px-1.5 py-0.5 rounded ml-2 font-mono">ARC</span>
            </h1>
          </div>
          
          <div className="flex items-center space-x-6">
            {isConnected && (
              <div className="hidden sm:block text-right font-mono">
                <p className="text-[10px] text-gray-500 uppercase tracking-widest">Personal High</p>
                <p className="text-lg font-bold text-yellow-400">{highScore}</p>
              </div>
            )}
            
            {/* RainbowKit Connect Button */}
            <ConnectButton showBalance={false} />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col items-center px-4 pt-10">
        <div className="text-center mb-8">
          <h2 className="text-4xl sm:text-5xl font-extrabold uppercase tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-pink-500 mb-4" style={{ filter: 'drop-shadow(0 0 10px rgba(0,255,255,0.15))' }}>
            GRID RACER
          </h2>
          <p className="text-gray-400 max-w-xl mx-auto text-sm sm:text-base font-mono">
            Deploy your speed engine onto the Arc Testnet. 0.1 USDC to race. Avoid obstacles, earn multipliers, check-in daily, and rule the grid.
          </p>
        </div>

        {/* The Game Canvas Container */}
        <div className="w-full relative px-2">
          <div className="absolute inset-0 bg-cyan-500/5 blur-3xl rounded-full transform -translate-y-10 scale-x-150 z-0 pointer-events-none" />
          <GameCanvas />
        </div>

        {/* Web3 Dashboards, Leaderboards, Feeds, and Actions */}
        <Web3Panel />
      </main>

      {/* Retro Cyberpunk Footer */}
      <footer className="mt-20 w-full text-center border-t border-cyan-500/20 pt-8 pb-4 bg-black/60 backdrop-blur-md">
        <div className="flex flex-col items-center justify-center space-y-3">
          <p className="text-gray-500 text-sm">
            Created by{' '}
            <a 
              href="https://x.com/MSGGAMER1091" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="neon-text-cyan hover:neon-text-pink transition-colors font-bold"
            >
              @MSGGAMER1091
            </a>
          </p>
          <div className="flex space-x-6 text-[10px] text-gray-600 font-mono">
            <span>NETWORK: ARC TESTNET</span>
            <span>•</span>
            <span>TOKEN: USDC (0x3600...)</span>
            <span>•</span>
            <span>CONTRACTS: VERIFIED</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
