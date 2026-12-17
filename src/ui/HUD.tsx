import { useEffect, useState } from 'react';
import { useHudStore } from '../state/hudStore';
import { Minimap } from './Minimap';
import {
  formatShareText,
  getGrade,
  loadLeaderboard,
  loadPersonalBest,
  parseChallengeFromUrl,
  recordPersonalBest,
  type ChallengeData,
  type LeaderboardEntry,
  type RunSummaryStats,
} from '../game/leaderboard';
import { sfx } from '../game/sound';
import {
  BoltIcon,
  CheckIcon,
  CrateIcon,
  CrosshairIcon,
  FlameIcon,
  PalmIcon,
  RadioIcon,
  RestartIcon,
  ShareIcon,
  SoundOffIcon,
  SoundOnIcon,
  TrophyIcon,
  TruckIcon,
} from './GameIcons';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function HUD() {
  const hud = useHudStore();
  const [muted, setMuted] = useState(sfx.muted);
  const [musicOn, setMusicOn] = useState(sfx.musicEnabled);
  const [leaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [challenge] = useState<ChallengeData | null>(() => parseChallengeFromUrl());
  const [prevBest, setPrevBest] = useState<number>(() => loadPersonalBest());
  const [playerName, setPlayerName] = useState('');
  const [copied, setCopied] = useState(false);

  // Automatically save personal best when a shift finishes
  useEffect(() => {
    if (hud.phase === 'finished' && hud.score > 0) {
      recordPersonalBest(hud.score);
    }
  }, [hud.phase, hud.score]);

  const toggleMute = () => {
    sfx.setMuted(!sfx.muted);
    setMuted(sfx.muted);
  };

  const toggleMusic = () => {
    setMusicOn(sfx.toggleMusic());
  };

  const handleCycleRadio = () => {
    hud.cycleRadio();
    setMusicOn(true);
  };

  const handleStart = () => {
    setPrevBest(loadPersonalBest());
    setCopied(false);
    hud.requestStartShift();
  };

  const urgent = hud.phase === 'playing' && hud.timeLeft <= 15;
  const grade = getGrade(hud.score);

  const runStats: RunSummaryStats = {
    score: hud.score,
    deliveries: hud.deliveries,
    bullseyes: hud.bullseyes,
    vipDeliveries: hud.vipDeliveries,
    bagsThrown: hud.bagsThrown,
    eggsBumped: hud.eggsBumped,
    topSpeedMph: Math.round(hud.topSpeed * 2.24),
    bonusTimeEarned: hud.bonusTimeEarned,
    bestStreak: hud.bestStreak,
  };

  const isNewBest = hud.score > 0 && (prevBest === 0 || hud.score > prevBest);
  const displayBest = Math.max(prevBest, hud.score);

  const handleShareChallenge = () => {
    const text = formatShareText(runStats, playerName || 'DRIVER');
    if (navigator.share) {
      navigator.share({ title: 'Blue Truck Blast', text }).catch(() => {});
    }
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }).catch(() => {});
  };

  return (
    <>
      {/* Top-Left Score & Truck Telemetry */}
      <div className="hud">
        <div className="hud-score-block">
          <div className="hud-label">SCORE</div>
          <div className="hud-score-big">{hud.score.toLocaleString()}</div>
        </div>

        <div className="hud-stats-row">
          <span className="hud-pill hud-pill-cyan" title="Deliveries">
            <CrateIcon size={14} /> {hud.deliveries}
          </span>
          <span className="hud-pill hud-pill-pink" title="Bullseyes">
            <CrosshairIcon size={14} /> {hud.bullseyes}
          </span>
          <span className={`hud-pill ${hud.multiplier > 1 ? 'hud-pill-hot' : ''}`} title="Combo Multiplier">
            <FlameIcon size={14} /> x{hud.multiplier}
          </span>
        </div>

        <div className={`hud-cargo-row ${hud.cargo === 0 ? 'hud-cargo-empty' : hud.cargo <= 2 ? 'hud-cargo-low' : ''}`}>
          <span className="hud-cargo-label">
            <CrateIcon size={13} /> {hud.cargo === 0 ? 'EMPTY! GO TO DEPOT' : 'CARGO'}
          </span>
          <div className="cargo-pips">
            {Array.from({ length: hud.maxCargo }).map((_, i) => (
              <span key={i} className={`cargo-pip ${i < hud.cargo ? 'cargo-pip-full' : ''}`} />
            ))}
          </div>
          <span className="hud-cargo-count">{hud.cargo}/{hud.maxCargo}</span>
        </div>

        <div className="hud-boost-row">
          <span className="hud-mini-label">
            <BoltIcon size={13} /> NITRO
          </span>
          <div className="boost-track">
            <div className="boost-fill" style={{ width: `${Math.round(hud.boostEnergy)}%` }} />
          </div>
          <span className="hud-speed">{Math.round(hud.speed * 2.24)} MPH</span>
        </div>

        <button
          type="button"
          className="hud-radio-bar"
          onClick={handleCycleRadio}
          title="Change radio station (R)"
          style={{ borderColor: musicOn ? hud.radioStation.color : undefined }}
        >
          <span className="hud-radio-icon" style={{ color: hud.radioStation.color }}>
            <RadioIcon size={14} />
          </span>
          <span className="hud-radio-info">
            <b style={{ color: hud.radioStation.color }}>{hud.radioStation.name}</b>
            <small>{hud.radioStation.subtitle}</small>
          </span>
          <kbd className="hud-radio-key">R</kbd>
        </button>

        <div className="hud-actions-row">
          <button type="button" className="hud-btn" onClick={toggleMute} title="Toggle all audio">
            {muted ? <SoundOffIcon size={13} /> : <SoundOnIcon size={13} />}
            <span>{muted ? 'MUTE' : 'SFX'}</span>
          </button>
          <button type="button" className="hud-btn" onClick={toggleMusic} title="Toggle radio music">
            <span>{musicOn ? 'RADIO ON' : 'RADIO OFF'}</span>
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={hud.toggleEasySteer}
            title="Switch between Easy screen-directional driving and Classic car steering"
          >
            <span>{hud.easySteer ? 'EASY' : 'CLASSIC'}</span>
          </button>
          {hud.phase === 'playing' && (
            <button type="button" className="hud-btn" onClick={handleStart} title="Restart shift">
              <RestartIcon size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Top-Center Countdown Timer & Live Event Feed */}
      <div className="hud-center">
        <div className={`hud-timer ${urgent ? 'hud-timer-urgent' : ''}`}>
          <span className="hud-timer-label">SHIFT CLOCK</span>
          <span className="hud-timer-value">{formatTime(hud.timeLeft)}</span>
        </div>

        {hud.phase === 'playing' && hud.events.length > 0 && (
          <div className="event-feed">
            {hud.events.slice(0, 3).map((ev, idx) => (
              <div
                key={ev.id}
                className="event-toast"
                style={{ color: ev.color, opacity: 1 - idx * 0.28 }}
              >
                {ev.text}
                {ev.timeBonus > 0 && <span className="event-time-bonus">+{ev.timeBonus}s</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top-Right Delivery Radar */}
      <Minimap />

      {/* Bottom Controls Bar */}
      {hud.phase === 'playing' && (
        <div className="hud-controls">
          <span><kbd>WASD</kbd> {hud.easySteer ? 'STEER ANY DIR' : 'DRIVE'}</span>
          <span><kbd>SPACE</kbd> SMART TOSS</span>
          <span><kbd>Q</kbd>/<kbd>E</kbd> LEFT/RIGHT</span>
          <span><kbd>SHIFT</kbd> NITRO</span>
          <span><kbd>R</kbd> RADIO</span>
          <span><kbd>H</kbd> HORN</span>
        </div>
      )}

      {/* Start Screen Overlay — 80s Miami Vice Sunset Theme */}
      {hud.phase === 'ready' && (
        <div className="arcade-modal-backdrop">
          <div className="arcade-modal">
            <div className="vice-hero">
              <div className="vice-eyebrow">FRESH EXPRESS DELIVERY</div>
              {challenge && (
                <div className="challenge-incoming-pill">
                  <TrophyIcon size={13} />
                  <span>
                    CHALLENGE FROM {challenge.name}: BEAT {challenge.score.toLocaleString()} PTS!
                  </span>
                </div>
              )}
              <div className="vice-title-lockup">
                <PalmIcon size={34} className="vice-palm vice-palm-left" />
                <div className="vice-title-stack">
                  <div className="vice-title-chrome">BLUE TRUCK</div>
                  <div className="vice-title-script">Blast</div>
                </div>
                <PalmIcon size={34} className="vice-palm vice-palm-right" />
              </div>
              <p className="arcade-subtitle">
                One minute on the clock and a <b>Blue Truck</b> packed with groceries.{' '}
                <b>Stop, drop, shut &apos;em down</b>—or launch bags at 60 MPH to earn bonus time!
              </p>
            </div>

            <div className="arcade-rules-grid">
              <div className="rule-card">
                <div className="rule-icon rule-icon-blue"><TruckIcon size={20} /></div>
                <div className="rule-title">STOP &amp; DROP</div>
                <div className="rule-desc">
                  Slow by any glowing driveway for a polite <b>+150</b> drop-off. Nice and civil.
                </div>
              </div>
              <div className="rule-card">
                <div className="rule-icon rule-icon-cyan"><CrosshairIcon size={20} /></div>
                <div className="rule-title">OR TOSS ON THE FLY</div>
                <div className="rule-desc">
                  Hit <b>SPACE</b> (or <b>Q/E</b>) to fling bags mid-drive. Bullseyes pay <b>+250</b> + bonus time. Misses leave a mess.
                </div>
              </div>
              <div className="rule-card">
                <div className="rule-icon rule-icon-pink"><FlameIcon size={20} /></div>
                <div className="rule-title">SHUT &apos;EM DOWN</div>
                <div className="rule-desc">
                  Hit pink <b>2x VIP</b> houses, chain streaks up to <b>x8</b>, and don&apos;t scramble the eggs.
                </div>
              </div>
            </div>

            <div className="mini-lb">
              <div className="mini-lb-title">
                <TrophyIcon size={14} /> TOP DRIVERS
              </div>
              <div className="mini-lb-rows">
                {leaderboard.slice(0, 5).map((row, i) => (
                  <div key={row.id} className="mini-lb-row">
                    <span className="lb-rank">#{i + 1}</span>
                    <span className="lb-name">{row.name}</span>
                    <span className="lb-meta">
                      <CrateIcon size={12} /> {row.deliveries} · <CrosshairIcon size={12} /> {row.bullseyes}
                    </span>
                    <span className="lb-score">{row.score.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <button type="button" className="arcade-cta" onClick={handleStart}>
              <TruckIcon size={18} />
              <span>START 1:00 SHIFT (ENTER)</span>
            </button>
          </div>
        </div>
      )}

      {/* Clean, Shareable Google-Doodle-Style End Card */}
      {hud.phase === 'finished' && (
        <div className="arcade-modal-backdrop">
          <div className="arcade-modal doodle-finish-card">
            <div className={`vice-eyebrow ${hud.endReason === 'dog' ? 'eyebrow-danger' : ''}`}>
              {hud.endReason === 'dog' ? 'CAUGHT BY THE WATCHDOG!' : 'SHIFT COMPLETE'}
            </div>

            <div className="doodle-hero">
              <div className="doodle-grade" style={{ color: grade.color, borderColor: grade.color }}>
                {grade.letter}
              </div>
              <div className="doodle-score">{hud.score.toLocaleString()}</div>
              <div className="doodle-grade-sub" style={{ color: grade.color }}>
                {grade.label}
              </div>
              <div className="doodle-best-pill">
                <TrophyIcon size={12} />
                {isNewBest ? (
                  <span>NEW PERSONAL BEST!</span>
                ) : (
                  <span>BEST: {displayBest.toLocaleString()} PTS</span>
                )}
              </div>
            </div>

            {/* Clean 3-stat strip */}
            <div className="doodle-stats-row">
              <div>
                <span><CrateIcon size={13} /> DELIVERIES</span>
                <b>{runStats.deliveries}</b>
              </div>
              <div>
                <span><CrosshairIcon size={13} /> BULLSEYES</span>
                <b>{runStats.bullseyes}</b>
              </div>
              <div>
                <span><FlameIcon size={13} /> STREAK</span>
                <b>{runStats.bestStreak}x</b>
              </div>
            </div>

            {/* Head-to-head comparison when opened from a friend's challenge link */}
            {challenge && (
              <div className="doodle-h2h">
                <div className="doodle-h2h-title">
                  {hud.score > challenge.score ? (
                    <>YOU BEAT {challenge.name} BY <b>+{(hud.score - challenge.score).toLocaleString()} PTS!</b></>
                  ) : hud.score === challenge.score ? (
                    <>DEAD TIE WITH {challenge.name}!</>
                  ) : (
                    <>{challenge.name} STILL LEADS BY <b>{(challenge.score - hud.score).toLocaleString()} PTS</b></>
                  )}
                </div>
                <div className="doodle-h2h-bars">
                  <div className="doodle-h2h-row">
                    <span>YOU</span>
                    <div className="compare-bar-track">
                      <div
                        className="compare-bar-fill compare-bar-you"
                        style={{ width: `${Math.max(10, Math.round((hud.score / Math.max(1, hud.score, challenge.score)) * 100))}%` }}
                      />
                    </div>
                    <b>{hud.score.toLocaleString()}</b>
                  </div>
                  <div className="doodle-h2h-row">
                    <span>{challenge.name}</span>
                    <div className="compare-bar-track">
                      <div
                        className="compare-bar-fill"
                        style={{ width: `${Math.max(10, Math.round((challenge.score / Math.max(1, hud.score, challenge.score)) * 100))}%` }}
                      />
                    </div>
                    <b>{challenge.score.toLocaleString()}</b>
                  </div>
                </div>
              </div>
            )}

            {/* Simple Name + Share Challenge Link */}
            <div className="doodle-share-box">
              <input
                type="text"
                maxLength={10}
                placeholder="YOUR NAME (OPTIONAL)"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
              />
              <button type="button" className="arcade-secondary doodle-share-btn" onClick={handleShareChallenge}>
                {copied ? <CheckIcon size={16} /> : <ShareIcon size={16} />}
                <span>{copied ? 'CHALLENGE LINK COPIED!' : 'SHARE CHALLENGE LINK'}</span>
              </button>
            </div>

            <button type="button" className="arcade-cta" onClick={handleStart}>
              <RestartIcon size={17} />
              <span>PLAY AGAIN</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
