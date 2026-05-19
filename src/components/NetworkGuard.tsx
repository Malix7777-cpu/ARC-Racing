"use client";

import React, { useEffect } from 'react';
import { useAccount, useSwitchChain } from 'wagmi';
import { arcTestnet } from '../config/arcTestnet';
import { useGameStore } from '../store/useGameStore';

export function NetworkGuard({ children }: { children: React.ReactNode }) {
  const { chain, isConnected } = useAccount();
  const { switchChain } = useSwitchChain();
  const { isPlaying, endGame } = useGameStore();

  const isWrongNetwork = isConnected && chain?.id !== arcTestnet.id;

  // Real-time chain monitoring: pause/end game if network changes during race
  useEffect(() => {
    if (isPlaying && isWrongNetwork) {
      endGame();
    }
  }, [chain?.id, isPlaying, isWrongNetwork, endGame]);

  return (
    <>
      {isWrongNetwork && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 backdrop-blur-md">
          <div className="cyber-panel p-8 max-w-md w-full text-center rounded-xl border-red-500">
            <h2 className="text-3xl font-bold text-red-500 mb-4 uppercase tracking-wider" style={{ textShadow: '0 0 10px red' }}>
              Warning
            </h2>
            <p className="text-lg text-gray-200 mb-8">
              Please switch to Arc Testnet to continue.
            </p>
            <button
              onClick={() => switchChain({ chainId: arcTestnet.id })}
              className="w-full py-4 text-xl font-bold uppercase tracking-wider neon-button rounded-md"
            >
              Switch Network
            </button>
          </div>
        </div>
      )}
      
      {/* Disable interaction if wrong network but still render underneath */}
      <div className={isWrongNetwork ? 'pointer-events-none opacity-50 blur-sm transition-all' : ''}>
        {children}
      </div>
    </>
  );
}
