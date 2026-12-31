import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { RatGameEngine } from './game/engine';
import { GameSnapshot, NIGHT_CONFIGS } from './game/types';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'title',
  night: 1,
  nightTitle: NIGHT_CONFIGS[0].title,
  caught: 0,
  totalRats: NIGHT_CONFIGS[0].ratCount,
  chaos: 0,
  stamina: 100,
  elapsedSec: 0,
  score: 0,
  bestScore: 0,
  activeTool: 'net',
  trapsAvailable: NIGHT_CONFIGS[0].trapsMax,
  trapsMax: NIGHT_CONFIGS[0].trapsMax,
  netCooldown: 0,
  broomCooldown: 0,
  cameraMode: 'third',
  muted: false,
  currentRoom: 'Office',
  playerX: 0,
  playerZ: 0,
  playerYaw: Math.PI,
  hint: '',
  eventBanner: '',
  markers: [],
  sabotagedCount: 0,
  cagedNames: [],
  activeRatsCount: NIGHT_CONFIGS[0].ratCount,
  caughtByNet: 0,
  caughtByTrap: 0,
  repairsDone: 0,
  pointerLocked: false,
  showFloorPlan: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RatGameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new RatGameEngine(el, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1a1009] select-none">
      {/* Isolated WebGL canvas container outside React re-renders */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      <GameHUD
        snap={snap}
        onStart={(night) => engineRef.current?.startGame(night)}
        onResume={() => engineRef.current?.setPhase('playing')}
        onPause={() => engineRef.current?.setPhase('paused')}
        onTitle={() => engineRef.current?.setPhase('title')}
        onSelectTool={(tool) => engineRef.current?.selectTool(tool)}
        onTriggerAction={() => engineRef.current?.triggerPrimaryAction()}
        onTriggerInteract={() => engineRef.current?.triggerInteract()}
        onToggleCamera={() => engineRef.current?.toggleCameraMode()}
        onTogglePointerLock={() => engineRef.current?.togglePointerLock()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onToggleFloorPlan={() => engineRef.current?.toggleFloorPlan()}
      />
    </div>
  );
}
