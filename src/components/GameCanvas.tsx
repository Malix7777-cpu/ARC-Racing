"use client";

import React, { useEffect, useRef, useCallback } from 'react';
import { useGameStore } from '../store/useGameStore';

const LANE_COUNT = 3;
const CAR_WIDTH = 40;
const CAR_HEIGHT = 80;
const OBSTACLE_WIDTH = 40;
const OBSTACLE_HEIGHT = 40;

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
  const { isPlaying, isGameOver, score, setScore, endGame, nitroActive, activateNitro } = useGameStore();

  const gameState = useRef({
    playerLane: 1, // 0: left, 1: center, 2: right
    speed: 5,
    baseSpeed: 5,
    distance: 0,
    objects: [] as GameObject[],
    lastObjectSpawn: 0,
    nitroTimer: 0,
    laneWidth: 0,
    canvasWidth: 0,
    canvasHeight: 0,
  });

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!isPlaying || isGameOver) return;
    
    if (e.key === 'ArrowLeft' || e.key === 'a') {
      gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
    } else if (e.key === 'ArrowRight' || e.key === 'd') {
      gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
    }
  }, [isPlaying, isGameOver]);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    if (!isPlaying || isGameOver) return;
    const touch = e.touches[0];
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    
    if (x < rect.width / 2) {
      gameState.current.playerLane = Math.max(0, gameState.current.playerLane - 1);
    } else {
      gameState.current.playerLane = Math.min(LANE_COUNT - 1, gameState.current.playerLane + 1);
    }
  }, [isPlaying, isGameOver]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.addEventListener('touchstart', handleTouchStart);
    }
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (canvas) {
        canvas.removeEventListener('touchstart', handleTouchStart);
      }
    };
  }, [handleKeyDown, handleTouchStart]);

  const spawnObject = () => {
    const lane = Math.floor(Math.random() * LANE_COUNT);
    const rand = Math.random();
    let type: GameObject['type'] = 'obstacle';
    
    if (rand > 0.95) type = 'nitro';
    else if (rand > 0.8) type = 'coin';

    gameState.current.objects.push({
      x: 0, // Calculated during render
      y: -OBSTACLE_HEIGHT,
      lane,
      type,
      active: true,
    });
  };

  const update = () => {
    if (!isPlaying || isGameOver) return;

    const state = gameState.current;
    state.distance += state.speed;
    
    // Speed progression
    if (!nitroActive) {
      state.speed = state.baseSpeed + Math.floor(state.distance / 1000);
    } else {
      state.speed = state.baseSpeed * 2.5;
      state.nitroTimer--;
      if (state.nitroTimer <= 0) {
        activateNitro(false);
      }
    }

    // Score update
    if (Math.floor(state.distance / 10) > score) {
      setScore(Math.floor(state.distance / 10));
    }

    // Spawn objects
    state.lastObjectSpawn++;
    const spawnRate = Math.max(30, 100 - state.speed * 2);
    if (state.lastObjectSpawn > spawnRate) {
      spawnObject();
      state.lastObjectSpawn = 0;
    }

    // Update objects & collision
    const playerX = state.laneWidth * state.playerLane + (state.laneWidth - CAR_WIDTH) / 2;
    const playerY = state.canvasHeight - CAR_HEIGHT - 20;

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
            endGame(); // Crash
          } else {
            // Destroy obstacle in nitro mode
            obj.active = false;
            setScore(score + 50);
          }
        } else if (obj.type === 'coin') {
          obj.active = false;
          setScore(score + 100);
        } else if (obj.type === 'nitro') {
          obj.active = false;
          activateNitro(true);
          state.nitroTimer = 180; // ~3 seconds at 60fps
        }
      }

      // Remove off-screen objects
      if (obj.y > state.canvasHeight) {
        state.objects.splice(i, 1);
      }
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    const state = gameState.current;
    
    // Clear
    ctx.clearRect(0, 0, state.canvasWidth, state.canvasHeight);

    // Draw lanes
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    for (let i = 1; i < LANE_COUNT; i++) {
      ctx.beginPath();
      ctx.setLineDash([20, 20]);
      ctx.moveTo(state.laneWidth * i, 0);
      ctx.lineTo(state.laneWidth * i, state.canvasHeight);
      ctx.lineDashOffset = -state.distance;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw objects
    for (const obj of state.objects) {
      if (!obj.active) continue;
      
      if (obj.type === 'obstacle') {
        ctx.fillStyle = '#ff0055';
        ctx.shadowColor = '#ff0055';
        ctx.shadowBlur = 10;
        ctx.fillRect(obj.x, obj.y, OBSTACLE_WIDTH, OBSTACLE_HEIGHT);
      } else if (obj.type === 'coin') {
        ctx.fillStyle = '#ffff00';
        ctx.shadowColor = '#ffff00';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(obj.x + OBSTACLE_WIDTH/2, obj.y + OBSTACLE_HEIGHT/2, 15, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.type === 'nitro') {
        ctx.fillStyle = '#00ffff';
        ctx.shadowColor = '#00ffff';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.moveTo(obj.x + 20, obj.y);
        ctx.lineTo(obj.x + 40, obj.y + 40);
        ctx.lineTo(obj.x, obj.y + 40);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    // Draw Player Car
    const playerX = state.laneWidth * state.playerLane + (state.laneWidth - CAR_WIDTH) / 2;
    const playerY = state.canvasHeight - CAR_HEIGHT - 20;

    // Car shadow/glow
    ctx.shadowColor = nitroActive ? '#00ffff' : '#ff00ff';
    ctx.shadowBlur = nitroActive ? 25 : 15;
    
    // Car body
    ctx.fillStyle = nitroActive ? '#ffffff' : '#1a1a2e';
    ctx.fillRect(playerX, playerY, CAR_WIDTH, CAR_HEIGHT);
    
    // Car borders
    ctx.strokeStyle = nitroActive ? '#00ffff' : '#ff00ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(playerX, playerY, CAR_WIDTH, CAR_HEIGHT);
    ctx.shadowBlur = 0;

    // Headlights
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.fillRect(playerX + 5, playerY - 10, 10, 10);
    ctx.fillRect(playerX + CAR_WIDTH - 15, playerY - 10, 10, 10);
    ctx.shadowBlur = 0;
  };

  const gameLoop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Update dimensions in case of resize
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
  }, [isPlaying, isGameOver, score, nitroActive, setScore, activateNitro, endGame]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(requestRef.current);
  }, [gameLoop]);

  return (
    <div className="relative w-full h-[600px] max-w-2xl mx-auto rounded-lg overflow-hidden cyber-panel">
      <canvas
        ref={canvasRef}
        className="w-full h-full block bg-[#050508]"
        style={{ touchAction: 'none' }}
      />
      
      {!isPlaying && !isGameOver && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm z-10">
          <h2 className="text-4xl font-bold neon-text-pink mb-8 uppercase tracking-widest">Turbo Drift</h2>
          <button 
            onClick={() => useGameStore.getState().startGame()}
            className="px-8 py-4 text-xl font-bold uppercase tracking-wider neon-button rounded-md"
          >
            Start Race (Local)
          </button>
          <p className="mt-6 text-sm text-gray-400">Controls: A/D, Left/Right Arrows, or Touch sides</p>
        </div>
      )}

      {isGameOver && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-md z-10">
          <h2 className="text-4xl font-bold text-red-500 mb-2 uppercase tracking-widest" style={{textShadow: '0 0 10px red'}}>CRASHED!</h2>
          <p className="text-2xl neon-text-cyan mb-8">Score: {score}</p>
          <button 
            onClick={() => {
              gameState.current = {
                ...gameState.current,
                playerLane: 1,
                speed: 5,
                distance: 0,
                objects: [],
                nitroTimer: 0,
              };
              useGameStore.getState().startGame();
            }}
            className="px-8 py-4 text-xl font-bold uppercase tracking-wider neon-button-pink rounded-md mb-4"
          >
            Play Again
          </button>
        </div>
      )}

      {isPlaying && (
        <div className="absolute top-4 left-4 z-10">
          <p className="text-2xl font-bold neon-text-cyan font-mono">
            {score.toString().padStart(6, '0')}
          </p>
        </div>
      )}

      {nitroActive && (
        <div className="absolute bottom-4 left-0 right-0 text-center z-10">
          <p className="text-xl font-bold neon-text-pink italic animate-pulse tracking-widest">
            NITRO BOOST ACTIVE!
          </p>
        </div>
      )}
    </div>
  );
}
