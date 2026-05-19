-- SQL Schema for Turbo Drift on Arc
-- Run these statements in the Supabase SQL Editor

-- 1. Create the players table
CREATE TABLE IF NOT EXISTS public.players (
    wallet_address TEXT PRIMARY KEY,
    high_score INTEGER DEFAULT 0 NOT NULL,
    gm_count INTEGER DEFAULT 0 NOT NULL,
    gn_count INTEGER DEFAULT 0 NOT NULL,
    races_played INTEGER DEFAULT 0 NOT NULL,
    last_gn_timestamp BIGINT,
    last_checkin_timestamp BIGINT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS (Row Level Security) on players
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

-- Create policies for players (allow anyone to read, allow anyone to upsert stats)
CREATE POLICY "Allow public read players" ON public.players
    FOR SELECT USING (true);

CREATE POLICY "Allow public insert/update players" ON public.players
    FOR ALL USING (true) WITH CHECK (true);


-- 2. Create the activities table
CREATE TABLE IF NOT EXISTS public.activities (
    id TEXT PRIMARY KEY,
    wallet_address TEXT NOT NULL,
    action_type TEXT CHECK (action_type IN ('GM', 'GN', 'RACE_START', 'SCORE_SUBMIT', 'DAILY_CHECKIN')) NOT NULL,
    score INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on activities
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;

-- Create policies for activities
CREATE POLICY "Allow public read activities" ON public.activities
    FOR SELECT USING (true);

CREATE POLICY "Allow public insert activities" ON public.activities
    FOR INSERT WITH CHECK (true);
