import { create } from 'zustand';
import type { ScoreEvent, ShiftPhase } from '../game/world';
import { SHIFT_DURATION } from '../game/world';

export interface MinimapTarget {
  id: number;
  x: number;
  z: number;
  vip: boolean;
}

export interface HudState {
  phase: ShiftPhase;
  timeLeft: number;
  health: number;
  weapon: string | null;
  ammo: number;
  score: number;
  deliveries: number;
  bullseyes: number;
  vipDeliveries: number;
  bagsThrown: number;
  eggsBumped: number;
  topSpeed: number;
  bonusTimeEarned: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  boostEnergy: number;
  inVehicle: boolean;
  speed: number;
  events: ScoreEvent[];
  playerX: number;
  playerZ: number;
  playerHeading: number;
  targets: MinimapTarget[];
}

interface HudStore extends HudState {
  startRequested: number;
  easySteer: boolean;
  requestStartShift: () => void;
  toggleEasySteer: () => void;
  update: (s: HudState) => void;
}

export const useHudStore = create<HudStore>((set) => ({
  phase: 'ready',
  timeLeft: SHIFT_DURATION,
  health: 100,
  weapon: null,
  ammo: 0,
  score: 0,
  deliveries: 0,
  bullseyes: 0,
  vipDeliveries: 0,
  bagsThrown: 0,
  eggsBumped: 0,
  topSpeed: 0,
  bonusTimeEarned: 0,
  streak: 0,
  bestStreak: 0,
  multiplier: 1,
  boostEnergy: 100,
  inVehicle: true,
  speed: 0,
  events: [],
  playerX: 52,
  playerZ: 52,
  playerHeading: 0,
  targets: [],
  startRequested: 0,
  easySteer: true,
  requestStartShift: () => set((s) => ({ startRequested: s.startRequested + 1 })),
  toggleEasySteer: () => set((s) => ({ easySteer: !s.easySteer })),
  update: (s) => set(s),
}));
