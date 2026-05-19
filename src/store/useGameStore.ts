import { create } from 'zustand';
import { supabaseService, PlayerStats, ActivityItem } from '../services/supabaseService';

interface GameState {
  // Game Play State
  score: number;
  highScore: number;
  isPlaying: boolean;
  isGameOver: boolean;
  nitroActive: boolean;
  combo: number;
  maxCombo: number;

  // Web3 & Player State
  leaderboard: PlayerStats[];
  activities: ActivityItem[];
  playerStats: PlayerStats | null;
  isLoading: boolean;

  // Setters & Core Game Actions
  setScore: (score: number) => void;
  setHighScore: (score: number) => void;
  setCombo: (combo: number) => void;
  setMaxCombo: (maxCombo: number) => void;
  startGame: () => void;
  endGame: () => void;
  activateNitro: (active: boolean) => void;

  // Async Backend Actions
  fetchLeaderboard: () => Promise<void>;
  fetchActivityFeed: () => Promise<void>;
  fetchPlayerStats: (walletAddress: string) => Promise<void>;
  
  recordRaceStarted: (walletAddress: string) => Promise<void>;
  recordScoreSubmitted: (walletAddress: string, finalScore: number) => Promise<void>;
  recordGM: (walletAddress: string) => Promise<void>;
  recordGN: (walletAddress: string) => Promise<void>;
  recordDailyCheckin: (walletAddress: string) => Promise<void>;
}

export const useGameStore = create<GameState>((set, get) => ({
  // Initial States
  score: 0,
  highScore: 0,
  isPlaying: false,
  isGameOver: false,
  nitroActive: false,
  combo: 1,
  maxCombo: 1,

  leaderboard: [],
  activities: [],
  playerStats: null,
  isLoading: false,

  // Core Setters
  setScore: (score) => {
    const currentMaxCombo = get().maxCombo;
    const currentCombo = get().combo;
    set({ score });
    if (currentCombo > currentMaxCombo) {
      set({ maxCombo: currentCombo });
    }
  },
  setHighScore: (highScore) => set({ highScore }),
  setCombo: (combo) => set({ combo }),
  setMaxCombo: (maxCombo) => set({ maxCombo }),
  
  startGame: () => set({ isPlaying: true, isGameOver: false, score: 0, combo: 1, maxCombo: 1 }),
  endGame: () => set({ isPlaying: false, isGameOver: true }),
  activateNitro: (active) => set({ nitroActive: active }),

  // Async Sync Methods
  async fetchLeaderboard() {
    set({ isLoading: true });
    try {
      const leaderboard = await supabaseService.getLeaderboard();
      set({ leaderboard });
    } catch (err) {
      console.error('Failed to fetch leaderboard:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  async fetchActivityFeed() {
    try {
      const activities = await supabaseService.getActivityFeed();
      set({ activities });
    } catch (err) {
      console.error('Failed to fetch activity feed:', err);
    }
  },

  async fetchPlayerStats(walletAddress: string) {
    if (!walletAddress) return;
    try {
      const playerStats = await supabaseService.getPlayerStats(walletAddress);
      set({ 
        playerStats,
        highScore: playerStats?.high_score || 0
      });
    } catch (err) {
      console.error('Failed to fetch player stats:', err);
    }
  },

  async recordRaceStarted(walletAddress: string) {
    if (!walletAddress) return;
    const address = walletAddress.toLowerCase();
    try {
      const current = await supabaseService.getPlayerStats(address) || {
        wallet_address: address,
        high_score: 0,
        gm_count: 0,
        gn_count: 0,
        races_played: 0,
      };
      const racesPlayed = current.races_played + 1;
      
      const updated = await supabaseService.updatePlayerStats(address, {
        races_played: racesPlayed
      });
      
      set({ playerStats: updated });
      await supabaseService.addActivity(address, 'RACE_START');
      
      // Refresh state
      await get().fetchActivityFeed();
      await get().fetchLeaderboard();
    } catch (err) {
      console.error('Failed to record race start:', err);
    }
  },

  async recordScoreSubmitted(walletAddress: string, finalScore: number) {
    if (!walletAddress) return;
    const address = walletAddress.toLowerCase();
    try {
      const current = await supabaseService.getPlayerStats(address) || {
        wallet_address: address,
        high_score: 0,
        gm_count: 0,
        gn_count: 0,
        races_played: 0,
      };
      const currentHighScore = Math.max(current.high_score, finalScore);
      
      const updated = await supabaseService.updatePlayerStats(address, {
        high_score: currentHighScore
      });
      
      set({ 
        playerStats: updated,
        highScore: updated.high_score
      });
      
      await supabaseService.addActivity(address, 'SCORE_SUBMIT', finalScore);
      
      // Refresh
      await get().fetchActivityFeed();
      await get().fetchLeaderboard();
    } catch (err) {
      console.error('Failed to submit score:', err);
    }
  },

  async recordGM(walletAddress: string) {
    if (!walletAddress) return;
    const address = walletAddress.toLowerCase();
    try {
      const current = await supabaseService.getPlayerStats(address) || {
        wallet_address: address,
        high_score: 0,
        gm_count: 0,
        gn_count: 0,
        races_played: 0,
      };
      const gms = current.gm_count + 1;
      
      // Add +5 points to high score too!
      const currentHighScore = current.high_score + 5;

      const updated = await supabaseService.updatePlayerStats(address, {
        gm_count: gms,
        high_score: currentHighScore
      });

      set({ 
        playerStats: updated,
        highScore: updated.high_score
      });

      await supabaseService.addActivity(address, 'GM');
      
      // Refresh
      await get().fetchActivityFeed();
      await get().fetchLeaderboard();
    } catch (err) {
      console.error('Failed to record GM:', err);
    }
  },

  async recordGN(walletAddress: string) {
    if (!walletAddress) return;
    const address = walletAddress.toLowerCase();
    try {
      const current = await supabaseService.getPlayerStats(address) || {
        wallet_address: address,
        high_score: 0,
        gm_count: 0,
        gn_count: 0,
        races_played: 0,
      };
      const gns = current.gn_count + 1;
      
      // Add +5 points to high score too!
      const currentHighScore = current.high_score + 5;

      const updated = await supabaseService.updatePlayerStats(address, {
        gn_count: gns,
        high_score: currentHighScore,
        last_gn_timestamp: Date.now()
      });

      set({ 
        playerStats: updated,
        highScore: updated.high_score
      });

      await supabaseService.addActivity(address, 'GN');
      
      // Refresh
      await get().fetchActivityFeed();
      await get().fetchLeaderboard();
    } catch (err) {
      console.error('Failed to record GN:', err);
    }
  },

  async recordDailyCheckin(walletAddress: string) {
    if (!walletAddress) return;
    const address = walletAddress.toLowerCase();
    try {
      const current = await supabaseService.getPlayerStats(address) || {
        wallet_address: address,
        high_score: 0,
        gm_count: 0,
        gn_count: 0,
        races_played: 0,
      };
      
      // Add +10 points
      const currentHighScore = current.high_score + 10;

      const updated = await supabaseService.updatePlayerStats(address, {
        high_score: currentHighScore,
        last_checkin_timestamp: Date.now()
      });

      set({ 
        playerStats: updated,
        highScore: updated.high_score
      });

      await supabaseService.addActivity(address, 'DAILY_CHECKIN');
      
      // Refresh
      await get().fetchActivityFeed();
      await get().fetchLeaderboard();
    } catch (err) {
      console.error('Failed to record Daily Check-in:', err);
    }
  }
}));
export type { PlayerStats, ActivityItem };
