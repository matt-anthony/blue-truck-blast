import { create } from 'zustand';
import type { ScoreEvent, ShiftPhase } from '../game/world';
import { MAX_CARGO, SHIFT_DURATION } from '../game/world';
import { RADIO_STATIONS, sfx, type RadioStation } from '../game/sound';

export interface MinimapTarget {
  id: number;
  x: number;
  z: number;
  vip: boolean;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface HudState {
  phase: ShiftPhase;
  endReason: 'time' | 'dog';
  timeLeft: number;
  cargo: number;
  maxCargo: number;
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
  depot: MinimapPoint | null;
  dogs: MinimapPoint[];
}

interface HudStore extends HudState {
  startRequested: number;
  easySteer: boolean;
  radioStation: RadioStation;
  requestStartShift: () => void;
  toggleEasySteer: () => void;
  cycleRadio: () => RadioStation;
  update: (s: HudState) => void;
}

export const useHudStore = create<HudStore>((set) => ({
  phase: 'ready',
  endReason: 'time',
  timeLeft: SHIFT_DURATION,
  cargo: MAX_CARGO,
  maxCargo: MAX_CARGO,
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
  depot: null,
  dogs: [],
  startRequested: 0,
  easySteer: true,
  radioStation: RADIO_STATIONS[0],
  requestStartShift: () => set((s) => ({ startRequested: s.startRequested + 1 })),
  toggleEasySteer: () => set((s) => ({ easySteer: !s.easySteer })),
  cycleRadio: () => {
    const next = sfx.nextStation();
    set({ radioStation: next });
    return next;
  },
  update: (s) => set(s),
}));
