"use client";

import React from 'react';
import dynamic from 'next/dynamic';
import { useGameStore } from '../store/useGameStore';
import { ConnectButton } from '@rainbow-me/rainbowkit';

// Dynamically import the GameCanvas to avoid SSR issues with window/canvas
const GameCanvas = dynamic(() => import('../components/GameCanvas'), { 
  ssr: false,
  loading: () => <div className="w-full h-[600px] max-w-2xl mx-auto flex items-center justify-center border-2 border-cyan-500 rounded-lg bg-black text-cyan-400 font-mono animate-pulse">Initializing System...</div>
});

export default function Home() {
  const { highScore } = useGameStore();

  return (
    <div className="min-h-screen flex flex-col font-sans selection:bg-pink-500 selection:text-white pb-10">
      <header className="w-full border-b border-cyan-500/30 bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-full bg-cyan-400 shadow-[0_0_15px_#00ffff]" />
            <h1 className="text-2xl font-bold tracking-wider neon-text-cyan uppercase">
              Turbo<span className="neon-text-pink">Drift</span>
            </h1>
          </div>
          
          <div className="flex items-center space-x-6">
            <div className="hidden sm:block text-right">
              <p className="text-xs text-gray-400 uppercase tracking-widest">High Score</p>
              <p className="text-xl font-mono font-bold neon-text-yellow">{highScore.toString().padStart(6, '0')}</p>
            </div>
            
            {/* RainbowKit Connect Button */}
            <ConnectButton />
          </div>
        </div>
      </header>

      <main className="flex-grow flex flex-col items-center justify-center px-4 pt-10">
        <div className="text-center mb-8">
          <h2 className="text-4xl sm:text-5xl font-bold uppercase tracking-[0.2em] neon-text-pink mb-4">
            Race the grid
          </h2>
          <p className="text-gray-300 max-w-xl mx-auto text-sm sm:text-base">
            Dodge obstacles, collect nitro and coins, and set the highest score. 
            Future updates will require Arc Testnet for entry fees and rewards.
          </p>
        </div>

        <div className="w-full relative">
          <div className="absolute inset-0 bg-cyan-500/10 blur-3xl rounded-full transform -translate-y-10 scale-x-150 z-0 pointer-events-none" />
          <GameCanvas />
        </div>
      </main>

      <footer className="mt-16 w-full text-center border-t border-cyan-500/30 pt-8 pb-4 bg-black/40 backdrop-blur-md">
        <div className="flex flex-col items-center justify-center space-y-2">
          <p className="text-gray-400 text-sm">
            Created by <a href="https://x.com/MSGGAMER1091" target="_blank" rel="noopener noreferrer" className="neon-text-cyan hover:neon-text-pink transition-colors">@MSGGAMER1091</a>
          </p>
          <div className="flex space-x-4 text-xs text-gray-500">
            <span>Arc Testnet</span>
            <span>•</span>
            <span>Web3 Arcade</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
