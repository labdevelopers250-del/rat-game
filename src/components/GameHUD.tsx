import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameSnapshot, NIGHT_CONFIGS, ToolId } from '../game/types';
import { FloorPlanMap } from './FloorPlanMap';

interface GameHUDProps {
  snap: GameSnapshot;
  onStart: (night?: number) => void;
  onResume: () => void;
  onPause: () => void;
  onTitle: () => void;
  onSelectTool: (tool: ToolId) => void;
  onTriggerAction: () => void;
  onTriggerInteract: () => void;
  onToggleCamera: () => void;
  onTogglePointerLock: () => void;
  onToggleMute: () => void;
  onToggleFloorPlan: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function GameHUD({
  snap,
  onStart,
  onResume,
  onPause,
  onTitle,
  onSelectTool,
  onTriggerAction,
  onTriggerInteract,
  onToggleCamera,
  onTogglePointerLock,
  onToggleMute,
  onToggleFloorPlan,
}: GameHUDProps) {
  const [selectedNight, setSelectedNight] = useState(snap.night);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // === TITLE SCREEN (Full-bleed live Office diorama with Lisa, Tom & Floor Plan!) ===
  if (snap.phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
        {/* Top subtle emblem positioned in upper calm space */}
        <div className="flex flex-col items-start gap-4 max-w-md">
          <div className="pointer-events-auto">
            {/* Bespoke inline SVG Title Lockup */}
            <svg viewBox="0 0 420 128" className="w-[min(86vw,390px)] h-auto drop-shadow-[0_6px_16px_rgba(0,0,0,0.65)]">
              <defs>
                <linearGradient id="titleCream" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff4d6" />
                  <stop offset="100%" stopColor="#e6b963" />
                </linearGradient>
              </defs>
              {/* Subtle wood plaque ribbon */}
              <rect x="6" y="10" width="388" height="104" rx="14" fill="rgba(41, 23, 12, 0.84)" stroke="#d9a44b" strokeWidth="3.5" />
              {/* Cute rat silhouette icon */}
              <g transform="translate(46, 62)">
                <ellipse cx="0" cy="5" rx="22" ry="15" fill="#9b5a3c" stroke="#23140b" strokeWidth="2.5" />
                <circle cx="-12" cy="-10" r="8" fill="#9b5a3c" stroke="#23140b" strokeWidth="2" />
                <circle cx="-12" cy="-10" r="4.5" fill="#e59aaa" />
                <circle cx="19" cy="4" r="4" fill="#ee8ea1" />
                <circle cx="11" cy="0" r="2.6" fill="#120c08" />
                <path d="M-21 7 Q-32 14 -34 2" fill="none" stroke="#ee8ea1" strokeWidth="3.5" strokeLinecap="round" />
              </g>
              <text
                x="88"
                y="56"
                fill="url(#titleCream)"
                fontFamily="Georgia, serif"
                fontWeight="900"
                fontSize="36"
                letterSpacing="1.5"
              >
                RAT CATCHER
              </text>
              <text
                x="90"
                y="91"
                fill="#f2c97d"
                fontFamily="Trebuchet MS, sans-serif"
                fontWeight="800"
                fontSize="24"
                letterSpacing="5.5"
              >
                HOUSE
              </text>
            </svg>
          </div>

          <div className="pointer-events-auto flex flex-col gap-3 rounded-xl border-2 border-[#b98a42] bg-[#2a180d]/90 p-4 shadow-2xl">
            <div className="flex flex-wrap gap-2">
              {NIGHT_CONFIGS.map((cfg) => {
                const active = selectedNight === cfg.night;
                return (
                  <button
                    key={cfg.night}
                    type="button"
                    onClick={() => setSelectedNight(cfg.night)}
                    className={`rounded-lg border px-3 py-1.5 text-left transition-all ${
                      active
                        ? 'border-[#f7c858] bg-[#784722] text-[#fff6df] shadow-md'
                        : 'border-[#5a3b22] bg-[#1e1109] text-[#c7ae8b] hover:border-[#a27842]'
                    }`}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                      Night {cfg.night}
                    </div>
                    <div className="text-xs font-extrabold">{cfg.ratCount} Rats</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onStart(selectedNight)}
              className="flex items-center justify-center gap-2 rounded-lg border-2 border-[#ffe29a] bg-[#c96228] px-6 py-3 text-base font-black tracking-wide text-[#fff8eb] shadow-lg transition-transform hover:scale-[1.02] hover:bg-[#da7033] active:scale-[0.98]"
            >
              <Play className="h-5 w-5 fill-current" />
              START HUNT
            </button>

            {snap.bestScore > 0 && (
              <div className="text-center text-xs font-bold tracking-wide text-[#e8c682] tabular-nums">
                Best Score: {snap.bestScore}
              </div>
            )}
          </div>
        </div>

        {/* Single flat bottom control-hint line */}
        <div className="flex justify-center">
          <div className="rounded-lg border border-[#7c562f] bg-[#21130b]/88 px-4 py-1.5 text-xs font-bold tracking-wide text-[#ecd6ad]">
            WASD Move · Mouse Drag / L Free Look · Wheel Zoom · V Camera View · Space Catch · Tab Map
          </div>
        </div>
      </div>
    );
  }

  // === PLAYING HUD (Unobstructed >= 85% viewport, zero backdrop-filter!) ===
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left Compact Score & Objective Cluster */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border-2 border-[#8c6233] bg-[#26160c]/92 px-3.5 py-2 text-[#f9ebd0] shadow-xl">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#d9b272]">
              Night {snap.night} · {snap.currentRoom}
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-black tabular-nums text-[#ffe08a]">
                {snap.caught}/{snap.totalRats}
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#e5cfa8]">
                Rats Caged
              </span>
            </div>
          </div>
          <div className="h-7 w-px bg-[#614122]" />
          <div className="text-right tabular-nums">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#d9b272]">
              {formatTime(snap.elapsedSec)}
            </div>
            <div className="text-sm font-black text-[#fff3d6]">{snap.score} pts</div>
          </div>
        </div>

        {/* Top-Right House Chaos Bar & Utility Icons */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-[#8c6233] bg-[#26160c]/92 px-3 py-2 text-[#f9ebd0] shadow-xl">
            <div className="w-28 sm:w-36">
              <div className="mb-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                <span className="text-[#e7bd7e]">House Chaos</span>
                <span
                  className={`tabular-nums ${
                    snap.chaos >= 70 ? 'text-[#ff7854]' : snap.chaos >= 40 ? 'text-[#f6c445]' : 'text-[#8ee07e]'
                  }`}
                >
                  {snap.chaos}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-sm border border-[#5d3d20] bg-[#160d07]">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${snap.chaos}%`,
                    background:
                      snap.chaos >= 70
                        ? 'linear-gradient(90deg, #e0522b, #c92a2a)'
                        : snap.chaos >= 40
                          ? 'linear-gradient(90deg, #f2b735, #e66e22)'
                          : 'linear-gradient(90deg, #6cc45e, #d8c247)',
                  }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleFloorPlan}
              title="Floor Plan (Tab)"
              className="rounded-lg border border-[#724e2b] bg-[#3a2313] p-1.5 text-[#f4d89b] hover:bg-[#4f311b]"
            >
              <MapIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              title="Mute (M)"
              className="rounded-lg border border-[#724e2b] bg-[#3a2313] p-1.5 text-[#f4d89b] hover:bg-[#4f311b]"
            >
              {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              title="Pause (Esc)"
              className="rounded-lg border border-[#724e2b] bg-[#3a2313] p-1.5 text-[#f4d89b] hover:bg-[#4f311b]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Compact Corner Floor Plan Minimap (hidden when expanded or collapsed) */}
          {!snap.showFloorPlan && snap.phase === 'playing' && !dockCollapsed && (
            <div className="pointer-events-auto hidden sm:block cursor-pointer" onClick={onToggleFloorPlan} title="Click or press Tab to expand">
              <FloorPlanMap
                playerX={snap.playerX}
                playerZ={snap.playerZ}
                playerYaw={snap.playerYaw}
                markers={snap.markers}
              />
            </div>
          )}
        </div>
      </div>

      {/* Subtle top-center event toast (never blocking middle viewport!) */}
      {snap.eventBanner && snap.phase === 'playing' && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2">
          <div className="rounded-lg border border-[#d69f44] bg-[#2a170b]/92 px-4 py-1.5 text-sm font-extrabold tracking-wide text-[#ffe8ad] shadow-lg">
            {snap.eventBanner}
          </div>
        </div>
      )}

      {/* Subtle Center Crosshair for First-Person Mode */}
      {snap.phase === 'playing' && snap.cameraMode === 'first' && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="h-2.5 w-2.5 rounded-full border-2 border-[#fff5db] bg-[#c96228]/70 shadow" />
        </div>
      )}

      {/* Bottom Area: Contextual Action Hint + Collapsible Tool Dock */}
      <div className="flex flex-col items-center gap-2">
        {snap.hint && snap.phase === 'playing' && (
          <button
            type="button"
            onClick={onTriggerInteract}
            className="pointer-events-auto rounded-lg border-2 border-[#ffe28a] bg-[#b8501c] px-4 py-1.5 text-sm font-black text-[#fff7e6] shadow-lg transition-transform hover:scale-105"
          >
            {snap.hint}
          </button>
        )}

        {/* Slim Stamina Strip */}
        {snap.phase === 'playing' && snap.stamina < 99 && (
          <div className="h-1.5 w-44 overflow-hidden rounded-full border border-[#5d3d20] bg-[#1b1008]/90">
            <div
              className="h-full bg-[#f4c95d] transition-all duration-100"
              style={{ width: `${snap.stamina}%` }}
            />
          </div>
        )}

        {/* Collapsible Toggle Tab */}
        {snap.phase === 'playing' && (
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              className="flex items-center gap-1 rounded-t-lg border-x-2 border-t-2 border-[#8c6233] bg-[#2a180d]/92 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#e5c280] hover:bg-[#3d2414]"
            >
              {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {dockCollapsed ? 'Show Tools' : 'Hide Tools'}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-[#8c6233] bg-[#24150c]/94 px-3 py-2 shadow-2xl">
                <ToolButton
                  active={snap.activeTool === 'net'}
                  hotkey="1"
                  label="Rat Net"
                  sub="LMB / Space"
                  cooldown={snap.netCooldown}
                  onClick={() => {
                    onSelectTool('net');
                    onTriggerAction();
                  }}
                  icon={
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="15" cy="8" r="5" />
                      <line x1="11.5" y1="11.5" x2="4" y2="19" strokeLinecap="round" />
                      <path d="M12 6 Q15 11 19 9" opacity="0.7" />
                    </svg>
                  }
                />
                <ToolButton
                  active={snap.activeTool === 'trap'}
                  hotkey="2"
                  label="Cheese Trap"
                  sub={`E · ${snap.trapsAvailable}/${snap.trapsMax} Left`}
                  cooldown={0}
                  onClick={() => {
                    onSelectTool('trap');
                    onTriggerInteract();
                  }}
                  icon={
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <polygon points="4,17 20,17 16,7" fill="#f4b929" stroke="#2c1c08" />
                      <circle cx="11" cy="14" r="1.4" fill="#9a630a" stroke="none" />
                      <circle cx="15" cy="15" r="1.2" fill="#9a630a" stroke="none" />
                    </svg>
                  }
                />
                <ToolButton
                  active={snap.activeTool === 'broom'}
                  hotkey="3"
                  label="Broom Bonk"
                  sub="RMB / F"
                  cooldown={snap.broomCooldown}
                  onClick={() => {
                    onSelectTool('broom');
                    onTriggerAction();
                  }}
                  icon={
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <line x1="18" y1="4" x2="9" y2="13" strokeLinecap="round" />
                      <polygon points="9,12 12,15 6,21 3,18" fill="#dfb656" />
                    </svg>
                  }
                />

                <div className="mx-1 h-8 w-px bg-[#5a3b20]" />

                <button
                  type="button"
                  onClick={onToggleCamera}
                  className="flex flex-col items-center rounded-lg border border-[#74512e] bg-[#362112] px-2.5 py-1.5 text-[#f2dba9] hover:bg-[#492c18]"
                  title="Switch Camera View (V)"
                >
                  <Camera className="h-4 w-4" />
                  <span className="text-[10px] font-bold">
                    {snap.cameraMode === 'third' ? '3rd Cam' : snap.cameraMode === 'first' ? '1st Cam' : 'Orbit Cam'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePointerLock}
                  className={`flex flex-col items-center rounded-lg border px-2.5 py-1.5 transition-colors ${
                    snap.pointerLocked
                      ? 'border-[#ffd972] bg-[#804820] text-[#fff6df]'
                      : 'border-[#74512e] bg-[#362112] text-[#f2dba9] hover:bg-[#492c18]'
                  }`}
                  title="Toggle Free Mouse Look (L or Double-Click)"
                >
                  <MousePointer2 className="h-4 w-4" />
                  <span className="text-[10px] font-bold">{snap.pointerLocked ? 'Locked' : 'Mouse Look'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expanded Parchment Floor Plan Overlay (Tab) */}
      {snap.showFloorPlan && (
        <FloorPlanMap
          expanded
          playerX={snap.playerX}
          playerZ={snap.playerZ}
          playerYaw={snap.playerYaw}
          markers={snap.markers}
          onClose={onToggleFloorPlan}
        />
      )}

      {/* === PAUSE / VICTORY / GAME OVER PARCHMENT MODAL === */}
      {(snap.phase === 'paused' || snap.phase === 'victory' || snap.phase === 'gameover') && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#140b06]/72 p-4">
          <div
            className="relative w-full max-w-md rounded-xl border-4 border-[#5a371c] p-6 text-center shadow-2xl"
            style={{
              background: 'linear-gradient(155deg, #f5e2b0 0%, #e4c47e 100%)',
              color: '#2b1b0f',
            }}
          >
            {/* Thumbtacks */}
            <div className="absolute -left-2.5 -top-2.5 h-6 w-6 rounded-full border-2 border-[#591510] bg-[#d63b2b] shadow" />
            <div className="absolute -right-2.5 -top-2.5 h-6 w-6 rounded-full border-2 border-[#6e2f0a] bg-[#e37328] shadow" />

            <div className="mb-1 flex items-center justify-center gap-2">
              {snap.phase === 'victory' && <Sparkles className="h-6 w-6 text-[#b35c0a]" />}
              <h2 className="font-serif text-3xl font-black tracking-tight">
                {snap.phase === 'paused'
                  ? 'Hunt Paused'
                  : snap.phase === 'victory'
                    ? 'House Cleared!'
                    : 'Rats Took Over!'}
              </h2>
            </div>

            <p className="mb-5 text-sm font-bold text-[#5a3d24]">
              {snap.phase === 'paused'
                ? `Night ${snap.night}: ${snap.nightTitle} · ${snap.caught}/${snap.totalRats} caged`
                : snap.phase === 'victory'
                  ? `Every sneaky rat is safe inside the Storage cage.`
                  : `House Chaos hit 100%! Clean messes faster with the Broom.`}
            </p>

            {/* Run stats */}
            <div className="mb-5 grid grid-cols-3 gap-2 rounded-lg border-2 border-[#7c5630] bg-[#ecd191] p-3 tabular-nums">
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6a4827]">Score</div>
                <div className="text-xl font-black text-[#2b1b0f]">{snap.score}</div>
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6a4827]">Time</div>
                <div className="text-xl font-black text-[#2b1b0f]">{formatTime(snap.elapsedSec)}</div>
              </div>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6a4827]">Best</div>
                <div className="text-xl font-black text-[#a64711]">{snap.bestScore}</div>
              </div>
            </div>

            {snap.phase !== 'paused' && (
              <div className="mb-5 flex justify-center gap-4 text-xs font-extrabold text-[#4f341d]">
                <span>Net: {snap.caughtByNet}</span>
                <span>Traps: {snap.caughtByTrap}</span>
                <span>Cleaned: {snap.repairsDone}</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {snap.phase === 'paused' && (
                <button
                  type="button"
                  onClick={onResume}
                  className="flex items-center justify-center gap-2 rounded-lg border-2 border-[#3f6f4c] bg-[#2a6b43] px-5 py-2.5 text-base font-black text-[#f9f2e1] shadow hover:bg-[#32804f]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Resume Hunt
                </button>
              )}

              {snap.phase === 'victory' && snap.night < NIGHT_CONFIGS.length && (
                <button
                  type="button"
                  onClick={() => onStart(snap.night + 1)}
                  className="flex items-center justify-center gap-2 rounded-lg border-2 border-[#47250d] bg-[#c96228] px-5 py-2.5 text-base font-black text-[#fff7e4] shadow hover:bg-[#db6f32]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play Night {snap.night + 1}
                </button>
              )}

              <button
                type="button"
                onClick={() => onStart(snap.night)}
                className="flex items-center justify-center gap-2 rounded-lg border-2 border-[#5a371c] bg-[#784722] px-5 py-2.5 text-sm font-black text-[#fff5df] shadow hover:bg-[#8d5529]"
              >
                <RotateCcw className="h-4 w-4" />
                {snap.phase === 'paused' ? 'Restart Night' : 'Play Again'}
              </button>

              <button
                type="button"
                onClick={onTitle}
                className="rounded-lg border border-[#7b5530] bg-transparent px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#4b3119] hover:bg-[#dec07c]"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ToolButtonProps {
  active: boolean;
  hotkey: string;
  label: string;
  sub: string;
  cooldown: number;
  icon: React.ReactNode;
  onClick: () => void;
}

function ToolButton({ active, hotkey, label, sub, cooldown, icon, onClick }: ToolButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex items-center gap-2 overflow-hidden rounded-lg border-2 px-3 py-1.5 text-left transition-all ${
        active
          ? 'border-[#ffd972] bg-[#804820] text-[#fff6df] shadow-md'
          : 'border-[#614124] bg-[#311d10] text-[#d9c095] hover:border-[#9e7039]'
      }`}
    >
      {cooldown > 0 && (
        <div
          className="pointer-events-none absolute inset-0 bg-[#140b06]/55"
          style={{ transform: `scaleY(${cooldown})`, transformOrigin: 'bottom' }}
        />
      )}
      <span className="relative flex h-6 w-6 items-center justify-center rounded bg-[#211309]/80 text-[#ffdb78]">
        {icon}
      </span>
      <span className="relative">
        <span className="flex items-center gap-1.5 text-xs font-black">
          <span className="rounded bg-[#1a0f08] px-1 text-[10px] text-[#e7bd6d]">{hotkey}</span>
          {label}
        </span>
        <span className="block text-[10px] font-bold opacity-80 tabular-nums">{sub}</span>
      </span>
    </button>
  );
}
