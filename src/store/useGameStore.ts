import { create } from 'zustand';

interface GameState {
  score: number;
  highScore: number;
  isPlaying: boolean;
  isGameOver: boolean;
  nitroActive: boolean;
  setScore: (score: number) => void;
  setHighScore: (score: number) => void;
  startGame: () => void;
  endGame: () => void;
  activateNitro: (active: boolean) => void;
}

export const useGameStore = create<GameState>((set) => ({
  score: 0,
  highScore: 0,
  isPlaying: false,
  isGameOver: false,
  nitroActive: false,
  setScore: (score) => set({ score }),
  setHighScore: (score) => set({ highScore: score }),
  startGame: () => set({ isPlaying: true, isGameOver: false, score: 0 }),
  endGame: () => set({ isPlaying: false, isGameOver: true }),
  activateNitro: (active) => set({ nitroActive: active }),
}));
