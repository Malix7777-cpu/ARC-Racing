import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Initialize Supabase client if credentials are provided, otherwise null
export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);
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

// Local Storage Fallback Helpers to ensure the app works locally without credentials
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

// Service API implementing global leaderboard with local storage fallbacks
export const supabaseService = {
  isConfigured: () => isSupabaseConfigured,

  async getLeaderboard(): Promise<PlayerStats[]> {
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('players')
          .select('wallet_address, high_score, gm_count, gn_count, races_played, last_gn_timestamp, last_checkin_timestamp')
          .order('high_score', { ascending: false })
          .limit(10);
        if (!error && data) return data as PlayerStats[];
        if (error) console.error('Supabase query error in getLeaderboard:', error);
      } catch (err) {
        console.warn('Supabase fetch failed in getLeaderboard, using local fallback:', err);
      }
    } else {
      console.info('Supabase URL not configured. Using local storage for leaderboard.');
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
          .maybeSingle();
        if (!error && data) return data as PlayerStats;
        if (error) console.error('Supabase query error in getPlayerStats:', error);
      } catch (err) {
        console.warn('Supabase fetch failed in getPlayerStats, using local fallback:', err);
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

    // 1. Fetch current stats (either from Supabase or localStorage fallback)
    const currentStats = await this.getPlayerStats(address) || {
      wallet_address: address,
      high_score: 0,
      gm_count: 0,
      gn_count: 0,
      races_played: 0,
    };

    const newStats: PlayerStats = {
      ...currentStats,
      ...updates,
      wallet_address: address, // Ensure wallet address is correct
    };

    // 2. Only update high score if the new score is higher
    if (updates.high_score !== undefined && updates.high_score < currentStats.high_score) {
      newStats.high_score = currentStats.high_score;
    }

    // 3. Save to Supabase if configured
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('players')
          .upsert(newStats)
          .select()
          .single();
        if (!error && data) return data as PlayerStats;
        if (error) console.error('Supabase query error in updatePlayerStats:', error);
      } catch (err) {
        console.warn('Supabase upsert failed in updatePlayerStats, using local fallback:', err);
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
        if (error) console.error('Supabase query error in addActivity:', error);
      } catch (err) {
        console.warn('Supabase insert failed in addActivity, using local fallback:', err);
      }
    }

    // Local Fallback
    const activities = getLocalActivities();
    activities.unshift(newActivity);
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
        if (error) console.error('Supabase query error in getActivityFeed:', error);
      } catch (err) {
        console.warn('Supabase fetch failed in getActivityFeed, using local fallback:', err);
      }
    }

    // Local Fallback
    return getLocalActivities().slice(0, 20);
  }
};
