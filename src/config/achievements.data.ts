import type { AchievementDefinition } from '../core/types';

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'first_blood', title: 'First Breach', description: 'Clear your very first vault.', rewardDiamonds: 5 },
  { id: 'no_peek_3', title: 'Blind Instinct', description: 'Clear 3 vaults without using Flash.', rewardDiamonds: 10 },
  { id: 'phantom_1', title: 'Razor Edge', description: 'Achieve your first Phantom Graze.', rewardDiamonds: 10 },
  { id: 'phantom_rank_1', title: 'True Phantom', description: 'Earn a Phantom Rank on any vault.', rewardDiamonds: 15 },
  { id: 'graze_streak_5', title: 'Laser Surgeon', description: 'Land 5 consecutive Phantom Grazes.', rewardDiamonds: 25 },
  { id: 'ch1_clear', title: 'Vault Initiate', description: 'Complete all 10 vaults of Chapter 1.', rewardDiamonds: 20 },
  { id: 'ch2_clear', title: 'Rail Dancer', description: 'Complete Chapter 2: Patrol District.', rewardDiamonds: 25 },
  { id: 'ch3_clear', title: 'Pulse Ghost', description: 'Complete Chapter 3: Pulse Grid.', rewardDiamonds: 30 },
  { id: 'ch4_clear', title: 'Keymaster', description: 'Complete Chapter 4: Lockdown Sector.', rewardDiamonds: 35 },
  { id: 'ch5_clear', title: 'Void Jumper', description: 'Complete Chapter 5: Warp Vaults.', rewardDiamonds: 40 },
  { id: 'ch6_clear', title: 'Grand Phantom', description: 'Conquer Chapter 6: Phantom Citadel.', rewardDiamonds: 60 },
  { id: 'daily_1', title: 'Daily Operative', description: 'Complete a Daily Vault run.', rewardDiamonds: 15 },
  { id: 'daily_streak_5', title: 'Iron Habit', description: 'Reach a 5-day Daily Streak.', rewardDiamonds: 30 },
  { id: 'daily_streak_14', title: 'Shadow Legend', description: 'Reach a 14-day Daily Streak.', rewardDiamonds: 60 },
  { id: 'endless_5', title: 'Deep Runner', description: 'Survive 5 rooms in Endless Blackout.', rewardDiamonds: 20 },
  { id: 'endless_15', title: 'Abyssal Thief', description: 'Survive 15 rooms in Endless Blackout.', rewardDiamonds: 50 },
  { id: 'graze_100', title: 'Spark Collector', description: 'Accumulate 100 total Close Grazes.', rewardDiamonds: 25 },
  { id: 'stars_50', title: 'Perfectionist', description: 'Collect 50 stars across Campaign.', rewardDiamonds: 30 },
  { id: 'stars_150', title: 'Mastermind', description: 'Collect 150 stars across Campaign.', rewardDiamonds: 60 },
  { id: 'collector_3', title: 'Style & Stealth', description: 'Unlock 3 cosmetic blueprints.', rewardDiamonds: 20 },
];
