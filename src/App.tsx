import { useCallback, useEffect, useRef, useState } from 'react';
import { ElectricityPuzzleModal } from './components/ElectricityPuzzleModal';
import { GameHUD } from './components/GameHUD';
import { MenuOverlays } from './components/MenuOverlays';
import { MobileControls } from './components/MobileControls';
import { HorrorAudioEngine } from './game/audio';
import { WhisperHallEngine } from './game/engine';
import type {
  DifficultyMode,
  GameScreenState,
  HudSnapshot,
  LevelResult,
  Vec2,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  levelId: 1,
  levelName: 'Level 1 · Whisper Training',
  health: 100,
  maxHealth: 100,
  timeRemaining: null,
  elapsedTime: 0,
  whisper: {
    direction: 'FORWARD',
    strength: 0.5,
    isMisleadingNearby: false,
    activePulseAge: 0,
    hintPrompt: null,
  },
  interactPrompt: null,
  statusBanner: null,
  trueWhispersFollowed: 0,
  damageFlash: 0,
  cardsCollected: 0,
  totalCards: 0,
  powerRestored: false,
  isHiding: false,
  flashlightOn: true,
  flashlightBattery: 100,
  flashlightLowBattery: false,
  flashlightBrightness: 'MEDIUM',
  monsterState: null,
  difficulty: 'SURVIVAL',
  jumpScareAlpha: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WhisperHallEngine | null>(null);
  const audioRef = useRef<HorrorAudioEngine | null>(null);

  const [screen, setScreen] = useState<GameScreenState>('TITLE_MENU');
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [difficulty, setDifficulty] = useState<DifficultyMode>('SURVIVAL');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<LevelResult | null>(null);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(true);

  // Initialize audio & canvas engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const audio = new HorrorAudioEngine();
    audioRef.current = audio;

    const engine = new WhisperHallEngine(canvas, audio, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onVictory: (result) => {
        setLastResult(result);
        setScreen('VICTORY');
      },
      onGameOver: (result) => {
        setLastResult(result);
        setScreen('GAME_OVER');
      },
      onOpenPuzzle: () => {
        setScreen('PUZZLE');
      },
    });
    engineRef.current = engine;

    const handleResize = () => {
      engine.resizeViewport(window.innerWidth, window.innerHeight);
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.stop();
    };
  }, []);

  const handleStartGame = useCallback(
    (levelId: number) => {
      const engine = engineRef.current;
      const audio = audioRef.current;
      if (!engine || !audio) return;

      audio.init();
      setSelectedLevel(levelId);
      setLastResult(null);
      setScreen('PLAYING');
      engine.resizeViewport(window.innerWidth, window.innerHeight);
      engine.start(levelId, difficulty);
    },
    [difficulty]
  );

  const handleRestart = useCallback(() => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!engine || !audio) return;

    audio.init();
    setLastResult(null);
    setScreen('PLAYING');
    engine.start(selectedLevel, difficulty);
  }, [selectedLevel, difficulty]);

  const handlePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.clearInputs();
    engine.setPaused(true);
    setScreen('PAUSED');
  }, []);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPaused(false);
    setScreen('PLAYING');
  }, []);

  const handleMainMenu = useCallback(() => {
    const engine = engineRef.current;
    if (engine) {
      engine.stop();
      engine.clearInputs();
    }
    setScreen('TITLE_MENU');
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = audio.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleToggleFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlight();
  }, []);

  const handleCycleBrightness = useCallback(() => {
    engineRef.current?.cycleFlashlightBrightness();
  }, []);

  const handleSolvePuzzle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.completePowerPuzzle();
    engine.setPaused(false);
    setScreen('PLAYING');
  }, []);

  const handleCancelPuzzle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPaused(false);
    setScreen('PLAYING');
  }, []);

  const handleTouchMove = useCallback((vec: Vec2) => {
    engineRef.current?.setTouchVector(vec);
  }, []);

  // Global keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'Escape') {
        if (screen === 'PLAYING') {
          e.preventDefault();
          handlePause();
          return;
        }
        if (screen === 'PAUSED') {
          e.preventDefault();
          handleResume();
          return;
        }
        if (screen === 'PUZZLE') {
          e.preventDefault();
          handleCancelPuzzle();
          return;
        }
      }

      if (e.code === 'KeyR' && (screen === 'PLAYING' || screen === 'PAUSED' || screen === 'GAME_OVER')) {
        e.preventDefault();
        handleRestart();
        return;
      }

      if (screen !== 'PLAYING') return;

      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.toggleFlashlight();
        return;
      }

      if (e.code === 'KeyB' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.cycleFlashlightBrightness();
        return;
      }

      if (e.code === 'BracketLeft' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.adjustFlashlightBrightness(-1);
        return;
      }

      if (e.code === 'BracketRight' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.adjustFlashlightBrightness(1);
        return;
      }

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (e.code === 'KeyE' || e.code === 'Space') {
        if (!e.repeat) {
          engineRef.current?.triggerInteract();
        }
        return;
      }

      engineRef.current?.setKeyState(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.setKeyState(e.code, false);
    };

    const onBlur = () => {
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screen, handlePause, handleResume, handleRestart, handleToggleMute, handleCancelPuzzle]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050609] select-none">
      {/* Main 2D HTML5 Game Canvas */}
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => {
          if (screen === 'PLAYING') {
            engineRef.current?.setMouseScreenPosition(e.clientX, e.clientY);
          }
        }}
        onWheel={(e) => {
          if (screen === 'PLAYING') {
            engineRef.current?.adjustFlashlightBrightness(e.deltaY < 0 ? 1 : -1);
          }
        }}
        className="block h-full w-full cursor-crosshair"
      />

      {/* Active Gameplay HUD & Optional Mobile Touch Controls */}
      {(screen === 'PLAYING' || screen === 'PAUSED' || screen === 'PUZZLE') && (
        <>
          <GameHUD
            hud={hud}
            isMuted={isMuted}
            showTouchControls={showTouchControls}
            onToggleMute={handleToggleMute}
            onToggleFlashlight={handleToggleFlashlight}
            onCycleBrightness={handleCycleBrightness}
            onPause={handlePause}
            onRestart={handleRestart}
            onToggleTouchControls={() => setShowTouchControls((prev) => !prev)}
            onInteract={handleInteract}
          />
          {showTouchControls && screen === 'PLAYING' && (
            <MobileControls
              onMoveVector={handleTouchMove}
              onInteract={handleInteract}
            />
          )}
        </>
      )}

      {/* Hospital Electricity Breaker Puzzle */}
      {screen === 'PUZZLE' && (
        <ElectricityPuzzleModal
          onSolve={handleSolvePuzzle}
          onCancel={handleCancelPuzzle}
          onSwitchSound={() => audioRef.current?.playSwitchClick()}
        />
      )}

      {/* Main Menu, Pause, Victory & Game Over Screens */}
      {screen !== 'PUZZLE' && (
        <MenuOverlays
          screen={screen}
          selectedLevel={selectedLevel}
          difficulty={difficulty}
          isMuted={isMuted}
          lastResult={lastResult}
          onSelectLevel={(lvl) => setSelectedLevel(lvl)}
          onSelectDifficulty={(d) => {
            setDifficulty(d);
            engineRef.current?.setDifficulty(d);
          }}
          onStartGame={handleStartGame}
          onResume={handleResume}
          onRestart={handleRestart}
          onMainMenu={handleMainMenu}
          onToggleMute={handleToggleMute}
        />
      )}
    </div>
  );
}
