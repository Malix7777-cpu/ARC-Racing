"use client";

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { useAccount, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { parseUnits } from 'viem';

const LANE_COUNT = 3;
const CAR_WIDTH = 42;
const CAR_HEIGHT = 84;
const OBSTACLE_WIDTH = 40;
const OBSTACLE_HEIGHT = 40;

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

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  size: number;
  decay: number;
}

interface GameObject {
  x: number;
  y: number;
  lane: number;
  type: 'obstacle' | 'coin' | 'nitro';
  active: boolean;
}

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  
  const { 
    isPlaying, 
    isGameOver, 
    score, 
    setScore, 
    endGame, 
    nitroActive, 
    activateNitro, 
    combo, 
    setCombo,
    maxCombo,
    setMaxCombo,
    recordRaceStarted,
    recordScoreSubmitted
  } = useGameStore();

  const { address, isConnected } = useAccount();
  const { writeContract, data: txHash, error: txError, isPending: isTxPending } = useWriteContract();
  
  // Track transaction receipt
  const { isLoading: isTxConfirming, isSuccess: isTxSuccess } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'pending' | 'success' | 'failed'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [touchStartX, setTouchStartX] = useState(0);
  const [touchStartY, setTouchStartY] = useState(0);

  const gameState = useRef({
    playerLane: 1, // 0: left, 1: center, 2: right
    speed: 6,
    baseSpeed: 6,
    distance: 0,
    objects: [] as GameObject[],
    particles: [] as Particle[],
    lastObjectSpawn: 0,
    nitroTimer: 0,
    laneWidth: 0,
    canvasWidth: 0,
    canvasHeight: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    roadOffset: 0,
  });

  // Handle transaction confirmation for Race Start
  useEffect(() => {
    if (isTxSuccess && paymentStatus === 'pending') {
      setPaymentStatus('success');
      gameState.current = {
        playerLane: 1,
        speed: 6,
        baseSpeed: 6,
        distance: 0,
        objects: [],
        particles: [],
        lastObjectSpawn: 0,
        nitroTimer: 0,
        laneWidth: gameState.current.laneWidth,
        canvasWidth: gameState.current.canvasWidth,
        canvasHeight: gameState.current.canvasHeight,
        shakeTime: 0,
        shakeIntensity: 0,
        roadOffset: 0,
      };
      
      // Start game
      useGameStore.getState().startGame();
      if (address) {
        recordRaceStarted(address);
      }
      setPaymentStatus('idle');
    }
  }, [isTxSuccess, paymentStatus, address, recordRaceStarted]);

  useEffect(() => {
    if (txError) {
      setPaymentStatus('failed');
      setErrorMessage(txError.message || 'Transaction rejected.');
    }
  }, [txError]);

  const initiatePayment = async () => {
    if (!isConnected || !address) {
      setErrorMessage('Please connect your wallet first.');
      return;
    }
    setPaymentStatus('pending');
    setErrorMessage('');
    
    try {
      writeContract({
        address: USDC_CONTRACT,
        abi: ERC20_ABI,
        functionName: 'transfer',
        args: [TREASURY_ADDRESS, parseUnits('0.1', 6)], // 0.1 USDC
      });
    } catch (err: any) {
      setPaymentStatus('failed');
      setErrorMessage(err.message || 'Payment failed to initiate.');
    }
  };

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isPlaying || isGameOver) return;
    
    if (e.key === 'ArrowLeft' || e.key === 'a') {
      gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
    } else if (e.key === 'ArrowRight' || e.key === 'd') {
      gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
    }
  }, [isPlaying, isGameOver]);

  // Touch controls - Tapping sides or Swipe
  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (!isPlaying || isGameOver) return;
    const touch = e.touches[0];
    setTouchStartX(touch.clientX);
    setTouchStartY(touch.clientY);
  }, [isPlaying, isGameOver]);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    if (!isPlaying || isGameOver) return;
    const touch = e.changedTouches[0];
    const diffX = touch.clientX - touchStartX;
    const diffY = touch.clientY - touchStartY;
    
    // Detect Swipe Left / Right
    if (Math.abs(diffX) > 40 && Math.abs(diffY) < 60) {
      if (diffX < 0) {
        gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
      } else {
        gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
      }
      return;
    }

    // Tap fallback (left/right side)
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    if (x < rect.width / 2) {
      gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
    } else {
      gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
    }
  }, [isPlaying, isGameOver, touchStartX, touchStartY]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.addEventListener('touchstart', handleTouchStart);
      canvas.addEventListener('touchend', handleTouchEnd);
    }
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (canvas) {
        canvas.removeEventListener('touchstart', handleTouchStart);
        canvas.removeEventListener('touchend', handleTouchEnd);
      }
    };
  }, [handleKeyDown, handleTouchStart, handleTouchEnd]);

  // Particle Spawner
  const spawnExplosion = (x: number, y: number, color: string, count = 15) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 2;
      gameState.current.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        alpha: 1.0,
        size: Math.random() * 4 + 2,
        decay: Math.random() * 0.03 + 0.015,
      });
    }
  };

  const spawnSparkles = (x: number, y: number, color: string) => {
    gameState.current.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 2,
      vy: Math.random() * 2 + 1,
      color,
      alpha: 0.8,
      size: Math.random() * 2 + 1,
      decay: 0.02,
    });
  };

  const spawnObject = () => {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const rand = Math.random();
    let type: GameObject['type'] = 'obstacle';
    
    if (rand > 0.93) type = 'nitro';
    else if (rand > 0.75) type = 'coin';

    gameState.current.objects.push({
      x: 0,
      y: -OBSTACLE_HEIGHT,
      lane,
      type,
      active: true,
    });
  };

  const triggerShake = (duration: number, intensity: number) => {
    gameState.current.shakeTime = duration;
    gameState.current.shakeIntensity = intensity;
  };

  const update = () => {
    if (!isPlaying || isGameOver) return;

    const state = gameState.current;
    
    // Moving road offset
    state.roadOffset = (state.roadOffset + state.speed) % 80;
    state.distance += state.speed;
    
    // Dynamic Speed progression
    if (!nitroActive) {
      state.speed = state.baseSpeed + Math.floor(state.distance / 1200);
    } else {
      state.speed = state.baseSpeed * 2.3;
      state.nitroTimer--;
      if (state.nitroTimer <= 0) {
        activateNitro(false);
      }
    }

    // Dynamic camera shake decay
    if (state.shakeTime > 0) {
      state.shakeTime--;
    }

    // Score updates
    const scoreBase = Math.floor(state.distance / 12);
    if (scoreBase > score) {
      setScore(scoreBase);
    }

    // Spawn objects
    state.lastObjectSpawn++;
    const spawnRate = Math.max(25, 90 - state.speed * 2);
    if (state.lastObjectSpawn > spawnRate) {
      spawnObject();
      state.lastObjectSpawn = 0;
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        state.particles.splice(i, 1);
      }
    }

    // Update objects & Collision logic
    const playerX = state.laneWidth * state.playerLane + (state.laneWidth - CAR_WIDTH) / 2;
    const playerY = state.canvasHeight - CAR_HEIGHT - 35;

    // Spawn engine trails
    if (isPlaying) {
      const exhaustX1 = playerX + CAR_WIDTH * 0.25;
      const exhaustX2 = playerX + CAR_WIDTH * 0.75;
      const exhaustY = playerY + CAR_HEIGHT;
      if (nitroActive) {
        spawnSparkles(exhaustX1, exhaustY, '#00ffff');
        spawnSparkles(exhaustX2, exhaustY, '#00ffff');
      } else {
        spawnSparkles(exhaustX1, exhaustY, '#ff00ff');
        spawnSparkles(exhaustX2, exhaustY, '#ff00ff');
      }
    }

    for (let i = state.objects.length - 1; i >= 0; i--) {
      const obj = state.objects[i];
      if (!obj.active) continue;

      obj.y += state.speed;
      obj.x = state.laneWidth * obj.lane + (state.laneWidth - OBSTACLE_WIDTH) / 2;

      // Collision box check
      if (
        playerX < obj.x + OBSTACLE_WIDTH &&
        playerX + CAR_WIDTH > obj.x &&
        playerY < obj.y + OBSTACLE_HEIGHT &&
        playerY + CAR_HEIGHT > obj.y
      ) {
        if (obj.type === 'obstacle') {
          if (!nitroActive) {
            // Trigger crash visual
            triggerShake(35, 12);
            spawnExplosion(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, '#ff3b30', 30);
            spawnExplosion(playerX + CAR_WIDTH/2, playerY + CAR_HEIGHT/2, '#ffcc00', 20);
            setCombo(1);
            endGame(); // Crash
            if (address) {
              recordScoreSubmitted(address, score);
            }
          } else {
            // Destroy obstacle in nitro mode
            obj.active = false;
            triggerShake(15, 6);
            spawnExplosion(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, '#00f6ff', 15);
            setScore(score + 100 * combo);
            setCombo(combo + 1);
          }
        } else if (obj.type === 'coin') {
          obj.active = false;
          triggerShake(5, 2);
          spawnExplosion(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, '#ffcc00', 10);
          setScore(score + 150 * combo);
          setCombo(combo + 1);
        } else if (obj.type === 'nitro') {
          obj.active = false;
          triggerShake(20, 8);
          spawnExplosion(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, '#00ffff', 20);
          activateNitro(true);
          state.nitroTimer = 220; // boost time
          setCombo(combo + 2);
        }
      }

      // Remove off-screen objects
      if (obj.y > state.canvasHeight) {
        // Objs that pass without crashing
        if (obj.type === 'obstacle' && obj.active) {
          // Increment combos nicely on clear
        }
        state.objects.splice(i, 1);
      }
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const state = gameState.current;
    
    // Save state for screen shaking
    ctx.save();
    if (state.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * state.shakeIntensity;
      const dy = (Math.random() - 0.5) * state.shakeIntensity;
      ctx.translate(dx, dy);
    }

    // 1. Draw rich retro background grid/horizon
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);

    // Neon side glows/sky gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, state.canvasHeight);
    gradient.addColorStop(0, 'rgba(255, 0, 128, 0.15)');
    gradient.addColorStop(0.3, 'rgba(0, 240, 255, 0.05)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.canvasWidth, state.canvasHeight);

    // 2. Draw Moving Road lanes (Neon Retro Cyber Grid)
    const roadColor = 'rgba(0, 255, 240, 0.2)';
    ctx.strokeStyle = roadColor;
    ctx.lineWidth = 4;
    
    // Road borders
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.lineTo(5, state.canvasHeight);
    ctx.moveTo(state.canvasWidth - 5, 0);
    ctx.lineTo(state.canvasWidth - 5, state.canvasHeight);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Moving horizontal stripes
    ctx.strokeStyle = 'rgba(255, 0, 240, 0.15)';
    ctx.lineWidth = 6;
    for (let y = state.roadOffset - 80; y < state.canvasHeight; y += 80) {
      ctx.beginPath();
      ctx.moveTo(5, y);
      ctx.lineTo(state.canvasWidth - 5, y);
      ctx.stroke();
    }

    // Lane dashes
    ctx.strokeStyle = 'rgba(0, 255, 240, 0.35)';
    ctx.lineWidth = 3;
    for (let i = 1; i < LANE_COUNT; i++) {
      ctx.beginPath();
      ctx.setLineDash([30, 30]);
      ctx.moveTo(state.laneWidth * i, 0);
      ctx.lineTo(state.laneWidth * i, state.canvasHeight);
      ctx.lineDashOffset = -state.distance;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Draw particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Draw Obstacles, Coins, Nitros
    for (const obj of state.objects) {
      if (!obj.active) continue;
      
      if (obj.type === 'obstacle') {
        // Red futuristic neon obstacle block
        ctx.fillStyle = '#ff0055';
        ctx.shadowColor = '#ff0055';
        ctx.shadowBlur = 12;
        
        ctx.fillRect(obj.x, obj.y, OBSTACLE_WIDTH, OBSTACLE_HEIGHT);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(obj.x + 4, obj.y + 4, OBSTACLE_WIDTH - 8, OBSTACLE_HEIGHT - 8);
      } else if (obj.type === 'coin') {
        // Glowing gold coin
        ctx.fillStyle = '#ffff00';
        ctx.shadowColor = '#ffff00';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.type === 'nitro') {
        // Neon cyan boost pyramid
        ctx.fillStyle = '#00ffff';
        ctx.shadowColor = '#00ffff';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.moveTo(obj.x + OBSTACLE_WIDTH/2, obj.y);
        ctx.lineTo(obj.x + OBSTACLE_WIDTH, obj.y + OBSTACLE_HEIGHT);
        ctx.lineTo(obj.x, obj.y + OBSTACLE_HEIGHT);
        ctx.closePath();
        ctx.fill();
        
        // Inner arrow
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(obj.x + OBSTACLE_WIDTH/2, obj.y + 10);
        ctx.lineTo(obj.x + OBSTACLE_WIDTH - 10, obj.y + OBSTACLE_HEIGHT - 8);
        ctx.lineTo(obj.x + 10, obj.y + OBSTACLE_HEIGHT - 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    // 5. Draw Player Car with premium visual glow
    const playerX = state.laneWidth * state.playerLane + (state.laneWidth - CAR_WIDTH) / 2;
    const playerY = state.canvasHeight - CAR_HEIGHT - 35;

    ctx.save();
    ctx.shadowColor = nitroActive ? '#00ffff' : '#ff00ff';
    ctx.shadowBlur = nitroActive ? 30 : 20;
    
    // Core cyber car body
    ctx.fillStyle = nitroActive ? '#ffffff' : '#141426';
    ctx.beginPath();
    ctx.roundRect(playerX, playerY, CAR_WIDTH, CAR_HEIGHT, 8);
    ctx.fill();

    // Car futuristic neon outline
    ctx.strokeStyle = nitroActive ? '#00ffff' : '#ff00ff';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Futuristic spoilers/rear fins
    ctx.fillStyle = nitroActive ? '#00e1ff' : '#bd00ff';
    ctx.fillRect(playerX - 4, playerY + CAR_HEIGHT - 22, 4, 18);
    ctx.fillRect(playerX + CAR_WIDTH, playerY + CAR_HEIGHT - 22, 4, 18);

    // Glowing windshield cockpit
    ctx.fillStyle = nitroActive ? 'rgba(0, 255, 255, 0.7)' : 'rgba(255, 0, 255, 0.6)';
    ctx.beginPath();
    ctx.roundRect(playerX + 6, playerY + 22, CAR_WIDTH - 12, CAR_HEIGHT * 0.28, 4);
    ctx.fill();

    // Front glowing headlights
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.fillRect(playerX + 5, playerY - 4, 8, 5);
    ctx.fillRect(playerX + CAR_WIDTH - 13, playerY - 4, 8, 5);

    // Rear brake/neon thrusters lights
    ctx.fillStyle = '#ff0055';
    ctx.shadowColor = '#ff0055';
    ctx.shadowBlur = 8;
    ctx.fillRect(playerX + 4, playerY + CAR_HEIGHT - 3, 10, 4);
    ctx.fillRect(playerX + CAR_WIDTH - 14, playerY + CAR_HEIGHT - 3, 10, 4);

    ctx.restore();
    ctx.restore(); // Restore global context for screen shake
  };

  const gameLoop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    if (canvas.width !== rect.width || canvas.height !== rect.height) {
      canvas.width = rect.width;
      canvas.height = rect.height;
      gameState.current.canvasWidth = rect.width;
      gameState.current.canvasHeight = rect.height;
      gameState.current.laneWidth = rect.width / LANE_COUNT;
    }

    if (isPlaying && !isGameOver) {
      update();
    }
    
    draw(ctx);
    requestRef.current = requestAnimationFrame(gameLoop);
  }, [isPlaying, isGameOver, score, nitroActive, combo, setScore, setCombo, activateNitro, endGame, address]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(requestRef.current);
  }, [gameLoop]);

  return (
    <div className="relative w-full h-[600px] max-w-2xl mx-auto rounded-lg overflow-hidden cyber-panel shadow-[0_0_30px_rgba(0,255,255,0.15)]">
      <canvas
        ref={canvasRef}
        className="w-full h-full block bg-[#050508]"
        style={{ touchAction: 'none' }}
      />
      
      {/* Starting Overlay with 0.1 USDC entry fee */}
      {!isPlaying && !isGameOver && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 backdrop-blur-md z-10 p-6 text-center">
          <h2 className="text-5xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-pink-500 mb-2 tracking-widest uppercase" style={{ textShadow: '0 0 15px rgba(0,255,255,0.3)' }}>
            Turbo Drift Arc
          </h2>
          <p className="text-gray-400 text-sm tracking-widest uppercase mb-8">Official Arc Testnet Mini Game</p>
          
          <div className="max-w-sm mb-8 border border-cyan-500/20 bg-cyan-950/20 p-4 rounded-lg">
            <p className="text-cyan-300 text-sm font-mono mb-2">Race Entry Requirements</p>
            <p className="text-gray-300 text-xs">
              This Web3 game charges exactly <span className="text-yellow-400 font-bold">0.1 USDC</span> to enter a race. The fee goes directly to the treasury to fund leaderboard rewards.
            </p>
          </div>

          {paymentStatus === 'pending' || isTxConfirming ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-cyan-400 font-mono animate-pulse">
                {isTxConfirming ? 'Confirming On-Chain...' : 'Waiting for Wallet Approval...'}
              </p>
            </div>
          ) : (
            <button 
              onClick={initiatePayment}
              disabled={!isConnected}
              className="px-10 py-5 text-2xl font-bold uppercase tracking-wider neon-button rounded-xl shadow-lg shadow-cyan-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isConnected ? 'Pay 0.1 USDC to Start' : 'Connect Wallet to Play'}
            </button>
          )}

          {errorMessage && (
            <p className="mt-4 text-xs text-red-500 font-mono max-w-xs">{errorMessage}</p>
          )}

          <p className="mt-8 text-xs text-gray-500">Controls: A / D, Arrow Keys, Swipe Left/Right, or tap side halves</p>
        </div>
      )}

      {/* Crashed Overlay */}
      {isGameOver && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 backdrop-blur-md z-10 text-center">
          <h2 className="text-5xl font-extrabold text-red-500 mb-2 uppercase tracking-widest animate-bounce" style={{textShadow: '0 0 20px red'}}>
            CRASHED!
          </h2>
          <p className="text-gray-400 text-xs tracking-widest uppercase mb-8">Warp core unstable</p>
          
          <div className="grid grid-cols-2 gap-8 mb-8">
            <div className="p-4 bg-gray-950/40 rounded-lg border border-red-500/20">
              <p className="text-xs text-gray-500 uppercase tracking-widest">Final Score</p>
              <p className="text-3xl font-mono font-bold neon-text-cyan">{score}</p>
            </div>
            <div className="p-4 bg-gray-950/40 rounded-lg border border-red-500/20">
              <p className="text-xs text-gray-500 uppercase tracking-widest">Max Combo</p>
              <p className="text-3xl font-mono font-bold neon-text-yellow">{maxCombo}x</p>
            </div>
          </div>

          <button 
            onClick={() => {
              setPaymentStatus('idle');
              setErrorMessage('');
              // Just trigger replay page by forcing initial state
              useGameStore.setState({ isGameOver: false, isPlaying: false });
            }}
            className="px-8 py-4 text-xl font-bold uppercase tracking-wider neon-button-pink rounded-xl shadow-lg shadow-pink-500/20"
          >
            Start New Race
          </button>
        </div>
      )}

      {/* On-Screen Touch Controls Overlay (Semi-transparent neon tap buttons for mobile) */}
      {isPlaying && (
        <>
          {/* Top HUD Stats Overlay */}
          <div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-none z-10 font-mono">
            <div className="flex flex-col space-y-1">
              <p className="text-xs text-gray-400">SCORE</p>
              <p className="text-3xl font-black text-white" style={{ textShadow: '0 0 10px #00ffff' }}>
                {score.toString().padStart(6, '0')}
              </p>
            </div>

            <div className="flex flex-col items-end space-y-1">
              <p className="text-xs text-gray-400 text-right">SPEED</p>
              <p className="text-2xl font-bold neon-text-yellow">
                {Math.floor(gameState.current.speed * 18)} <span className="text-xs">km/h</span>
              </p>
            </div>
          </div>

          {/* Combo Alert Overlay */}
          {combo > 1 && (
            <div className="absolute top-20 left-4 pointer-events-none z-10 font-mono">
              <p className="text-lg font-extrabold text-yellow-400 animate-pulse uppercase tracking-wider" style={{ textShadow: '0 0 8px #ffcc00' }}>
                {combo}x MULTIPLIER
              </p>
            </div>
          )}

          {/* On-Screen Mobile Touch Arrows */}
          <div className="absolute bottom-6 left-6 right-6 flex justify-between pointer-events-none z-10 sm:hidden">
            <button 
              className="w-16 h-16 rounded-full border-2 border-cyan-500/40 bg-cyan-950/20 backdrop-blur-sm pointer-events-auto flex items-center justify-center text-cyan-400 hover:bg-cyan-500/20 active:scale-90 transition-all shadow-[0_0_10px_rgba(0,255,255,0.15)]"
              onTouchStart={() => {
                gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-8 h-8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
            </button>
            <button 
              className="w-16 h-16 rounded-full border-2 border-cyan-500/40 bg-cyan-950/20 backdrop-blur-sm pointer-events-auto flex items-center justify-center text-cyan-400 hover:bg-cyan-500/20 active:scale-90 transition-all shadow-[0_0_10px_rgba(0,255,255,0.15)]"
              onTouchStart={() => {
                gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
              }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-8 h-8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </div>
        </>
      )}

      {/* Nitro active notification */}
      {nitroActive && (
        <div className="absolute bottom-6 left-0 right-0 text-center z-10 pointer-events-none">
          <p className="text-2xl font-black neon-text-cyan italic animate-pulse tracking-widest" style={{ textShadow: '0 0 15px #00ffff' }}>
            HYPER NITRO BOOSTER ACTIVE!
          </p>
          <div className="w-48 h-1.5 bg-gray-900 mx-auto mt-2 rounded-full overflow-hidden border border-cyan-400/30">
            <div 
              className="h-full bg-cyan-400 transition-all duration-100"
              style={{ width: `${(gameState.current.nitroTimer / 220) * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
