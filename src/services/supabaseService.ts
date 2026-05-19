import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Initialize Supabase only if credentials are provided
const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);
export const supabase = isSupabaseConfigured 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

export interface PlayerStats {
  wallet_address: string;
  high_score: number;
  gm_count: number;
  gn_count: number;
  races_played: number;
  last_gn_timestamp?: number;
  last_checkin_timestamp?: number;
}

export interface ActivityItem {
  id: string;
  wallet_address: string;
  action_type: 'GM' | 'GN' | 'RACE_START' | 'SCORE_SUBMIT' | 'DAILY_CHECKIN';
  score?: number;
  created_at: string;
}

// Local Storage Fallback Helpers
const LOCAL_PLAYERS_KEY = 'turbo_drift_players';
const LOCAL_ACTIVITIES_KEY = 'turbo_drift_activities';

function getLocalPlayers(): Record<string, PlayerStats> {
  if (typeof window === 'undefined') return {};
  const data = localStorage.getItem(LOCAL_PLAYERS_KEY);
  return data ? JSON.parse(data) : {};
}

function saveLocalPlayers(players: Record<string, PlayerStats>) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LOCAL_PLAYERS_KEY, JSON.stringify(players));
}

function getLocalActivities(): ActivityItem[] {
  if (typeof window === 'undefined') return [];
  const data = localStorage.getItem(LOCAL_ACTIVITIES_KEY);
  return data ? JSON.parse(data) : [];
}

function saveLocalActivities(activities: ActivityItem[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LOCAL_ACTIVITIES_KEY, JSON.stringify(activities));
}

// Service API
export const supabaseService = {
  isConfigured: () => isSupabaseConfigured,

  async getLeaderboard(): Promise<PlayerStats[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('players')
          .select('*')
          .order('high_score', { ascending: false })
          .limit(10);
        if (!error && data) return data as PlayerStats[];
      } catch (err) {
        console.warn('Supabase read failed, falling back to localStorage', err);
      }
    }

    // Local Fallback
    const players = getLocalPlayers();
    return Object.values(players)
      .sort((a, b) => b.high_score - a.high_score)
      .slice(0, 10);
  },

  async getPlayerStats(walletAddress: string): Promise<PlayerStats | null> {
    const address = walletAddress.toLowerCase();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('players')
          .select('*')
          .eq('wallet_address', address)
          .single();
        if (!error && data) return data as PlayerStats;
      } catch (err) {
        console.warn('Supabase fetch player stats failed, using localStorage', err);
      }
    }

    // Local Fallback
    const players = getLocalPlayers();
    return players[address] || {
      wallet_address: address,
      high_score: 0,
      gm_count: 0,
      gn_count: 0,
      races_played: 0,
    };
  },

  async updatePlayerStats(
    walletAddress: string, 
    updates: Partial<Omit<PlayerStats, 'wallet_address'>>
  ): Promise<PlayerStats> {
    const address = walletAddress.toLowerCase();
    let currentStats = await this.getPlayerStats(address) || {
      wallet_address: address,
      high_score: 0,
      gm_count: 0,
      gn_count: 0,
      races_played: 0,
    };

    const newStats: PlayerStats = {
      ...currentStats,
      ...updates,
      wallet_address: address, // Ensure address is correct
    };

    // If new score is lower than high score, retain old high score
    if (updates.high_score !== undefined && updates.high_score < currentStats.high_score) {
      newStats.high_score = currentStats.high_score;
    }

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('players')
          .upsert(newStats)
          .select()
          .single();
        if (!error && data) return data as PlayerStats;
      } catch (err) {
        console.warn('Supabase upsert failed, saving to localStorage', err);
      }
    }

    // Local Fallback
    const players = getLocalPlayers();
    players[address] = newStats;
    saveLocalPlayers(players);
    return newStats;
  },

  async addActivity(
    walletAddress: string,
    actionType: ActivityItem['action_type'],
    score?: number
  ): Promise<ActivityItem> {
    const address = walletAddress.toLowerCase();
    const newActivity: ActivityItem = {
      id: Math.random().toString(36).substring(2, 9),
      wallet_address: address,
      action_type: actionType,
      score,
      created_at: new Date().toISOString(),
    };

    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('activities')
          .insert(newActivity)
          .select()
          .single();
        if (!error && data) return data as ActivityItem;
      } catch (err) {
        console.warn('Supabase insert activity failed, saving to localStorage', err);
      }
    }

    // Local Fallback
    const activities = getLocalActivities();
    activities.unshift(newActivity); // Add to beginning
    // Keep last 50 activities
    if (activities.length > 50) activities.pop();
    saveLocalActivities(activities);
    return newActivity;
  },

  async getActivityFeed(): Promise<ActivityItem[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('activities')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(20);
        if (!error && data) return data as ActivityItem[];
      } catch (err) {
        console.warn('Supabase fetch activity failed, falling back to localStorage', err);
      }
    }

    // Local Fallback
    return getLocalActivities().slice(0, 20);
  }
};
