import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Fallback to placeholders to prevent Next.js build-time errors when env vars are missing.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key'
);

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

// Service API implementing global leaderboard using Supabase
export const supabaseService = {
  isConfigured: () => !!(supabaseUrl && supabaseAnonKey),

  async getLeaderboard(): Promise<PlayerStats[]> {
    const { data, error } = await supabase
      .from('players')
      .select('wallet_address, high_score, gm_count, gn_count, races_played, last_gn_timestamp, last_checkin_timestamp')
      .order('high_score', { ascending: false })
      .limit(10);

    if (error) {
      console.error('Error fetching global leaderboard:', error);
      return [];
    }

    return (data || []) as PlayerStats[];
  },

  async getPlayerStats(walletAddress: string): Promise<PlayerStats | null> {
    const address = walletAddress.toLowerCase();
    const { data, error } = await supabase
      .from('players')
      .select('*')
      .eq('wallet_address', address)
      .maybeSingle();

    if (error) {
      console.error('Error fetching player stats from Supabase:', error);
      return null;
    }

    return data as PlayerStats | null;
  },

  async updatePlayerStats(
    walletAddress: string, 
    updates: Partial<Omit<PlayerStats, 'wallet_address'>>
  ): Promise<PlayerStats> {
    const address = walletAddress.toLowerCase();

    // 1. Fetch fresh player stats directly from Supabase
    const currentStats = await this.getPlayerStats(address);

    const baseStats = currentStats || {
      wallet_address: address,
      high_score: 0,
      gm_count: 0,
      gn_count: 0,
      races_played: 0,
    };

    const newStats: PlayerStats = {
      ...baseStats,
      ...updates,
      wallet_address: address, // Ensure wallet address is correct
    };

    // 2. Only update score if the new score is higher
    if (updates.high_score !== undefined && updates.high_score < baseStats.high_score) {
      newStats.high_score = baseStats.high_score;
    }

    // 3. Upsert into Supabase
    const { data, error } = await supabase
      .from('players')
      .upsert(newStats)
      .select()
      .single();

    if (error) {
      console.error('Error updating player stats in Supabase:', error);
      throw error;
    }

    return data as PlayerStats;
  },

  async addActivity(
    walletAddress: string,
    actionType: ActivityItem['action_type'],
    score?: number
  ): Promise<ActivityItem> {
    const address = walletAddress.toLowerCase();
    const newActivity = {
      id: Math.random().toString(36).substring(2, 9),
      wallet_address: address,
      action_type: actionType,
      score,
      created_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('activities')
      .insert(newActivity)
      .select()
      .single();

    if (error) {
      console.error('Error adding activity in Supabase:', error);
      throw error;
    }

    return data as ActivityItem;
  },

  async getActivityFeed(): Promise<ActivityItem[]> {
    const { data, error } = await supabase
      .from('activities')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) {
      console.error('Error fetching global activity feed:', error);
      return [];
    }

    return (data || []) as ActivityItem[];
  }
};
