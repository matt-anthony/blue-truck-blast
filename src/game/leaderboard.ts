export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  deliveries: number;
  bullseyes: number;
  bestStreak: number;
  date: string;
}

export interface RunSummaryStats {
  score: number;
  deliveries: number;
  bullseyes: number;
  vipDeliveries: number;
  bagsThrown: number;
  eggsBumped: number;
  topSpeedMph: number;
  bonusTimeEarned: number;
  bestStreak: number;
}

export interface DriverBadge {
  label: string;
  tone: 'gold' | 'cyan' | 'pink' | 'blue';
}

const STORAGE_KEY = 'blue-truck-blast-leaderboard-v1';
const PB_KEY = 'blue-truck-blast-personal-best-v1';

const DEFAULT_ENTRIES: LeaderboardEntry[] = [
  { id: 'seed-1', name: 'ACE', score: 6400, deliveries: 18, bullseyes: 10, bestStreak: 7, date: '2026-12-01' },
  { id: 'seed-2', name: 'BLU', score: 4850, deliveries: 14, bullseyes: 7, bestStreak: 5, date: '2026-12-01' },
  { id: 'seed-3', name: 'FRZ', score: 3300, deliveries: 11, bullseyes: 4, bestStreak: 4, date: '2026-12-01' },
  { id: 'seed-4', name: 'EGG', score: 2100, deliveries: 8, bullseyes: 2, bestStreak: 3, date: '2026-12-01' },
  { id: 'seed-5', name: 'VAN', score: 1250, deliveries: 5, bullseyes: 1, bestStreak: 2, date: '2026-12-01' },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ENTRIES;
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_ENTRIES;
    return parsed.sort((a, b) => b.score - a.score).slice(0, 10);
  } catch {
    return DEFAULT_ENTRIES;
  }
}

export function loadPersonalBest(): number {
  try {
    const raw = localStorage.getItem(PB_KEY);
    return raw ? Math.max(0, Number(raw) || 0) : 0;
  } catch {
    return 0;
  }
}

export function recordPersonalBest(score: number): number {
  const prev = loadPersonalBest();
  const next = Math.max(prev, score);
  try {
    localStorage.setItem(PB_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  return prev;
}

export function saveScore(entry: Omit<LeaderboardEntry, 'id' | 'date'>): {
  updated: LeaderboardEntry[];
  savedId: string;
} {
  const cleanName = entry.name.trim().toUpperCase().slice(0, 10) || 'DRV';
  const savedId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const next: LeaderboardEntry = {
    ...entry,
    name: cleanName,
    id: savedId,
    date: new Date().toISOString().slice(0, 10),
  };
  const updated = [...loadLeaderboard(), next]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    recordPersonalBest(entry.score);
  } catch {
    // ignore storage quota errors
  }
  return { updated, savedId };
}

export function getGrade(score: number): { letter: string; label: string; color: string } {
  if (score >= 6000) return { letter: 'S', label: 'BLUE TRUCK LEGEND', color: '#ffd166' };
  if (score >= 4000) return { letter: 'A', label: 'FRESHNESS PRO', color: '#22e6ff' };
  if (score >= 2200) return { letter: 'B', label: 'EXPRESS DRIVER', color: '#4ade80' };
  if (score >= 1000) return { letter: 'C', label: 'ROOKIE ROUTE', color: '#ffad73' };
  return { letter: 'D', label: 'SCRAMBLED EGGS', color: '#ff4fa3' };
}

export function computeDriverBadges(stats: RunSummaryStats): DriverBadge[] {
  const badges: DriverBadge[] = [];
  if (stats.bullseyes >= 5) badges.push({ label: 'SHARPSHOOTER', tone: 'gold' });
  if (stats.eggsBumped === 0 && stats.deliveries >= 4) badges.push({ label: 'UNCRACKED EGGS', tone: 'cyan' });
  if (stats.vipDeliveries >= 2) badges.push({ label: 'VIP EXPRESS', tone: 'pink' });
  if (stats.bestStreak >= 5) badges.push({ label: 'HOT STREAK', tone: 'pink' });
  if (stats.topSpeedMph >= 78) badges.push({ label: 'NITRO DEMON', tone: 'blue' });
  if (stats.deliveries >= 12) badges.push({ label: 'BLOCK CAPTAIN', tone: 'gold' });
  if (badges.length === 0) {
    badges.push({
      label: stats.deliveries > 0 ? 'FRESH DELIVERY' : 'SCENIC CRUISE',
      tone: 'blue',
    });
  }
  return badges.slice(0, 4);
}

export interface ChallengeData {
  name: string;
  score: number;
  deliveries: number;
}

/** Reads an incoming ?c=NAME:SCORE:DEL challenge from the URL if present. */
export function parseChallengeFromUrl(): ChallengeData | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('c');
    if (!raw) return null;
    const [rawName, rawScore, rawDel] = raw.split(':');
    const score = Number(rawScore);
    const deliveries = Number(rawDel) || 0;
    if (!Number.isFinite(score) || score <= 0) return null;
    const name = decodeURIComponent(rawName || 'RIVAL').toUpperCase().slice(0, 10) || 'RIVAL';
    return { name, score, deliveries };
  } catch {
    return null;
  }
}

/** Builds a shareable Google-Doodle-style challenge link encoding your score. */
export function buildChallengeUrl(name: string, score: number, deliveries: number): string {
  const cleanName = encodeURIComponent((name.trim().toUpperCase() || 'DRIVER').slice(0, 10));
  const url = new URL(window.location.href);
  url.search = `?c=${cleanName}:${Math.round(score)}:${Math.round(deliveries)}`;
  return url.toString();
}

export function formatShareText(stats: RunSummaryStats, name: string): string {
  const grade = getGrade(stats.score);
  const link = buildChallengeUrl(name, stats.score, stats.deliveries);
  return `I scored ${stats.score.toLocaleString()} PTS (Grade ${grade.letter}, ${stats.deliveries} deliveries) in Blue Truck Blast! Can you beat me?\n${link}`;
}
