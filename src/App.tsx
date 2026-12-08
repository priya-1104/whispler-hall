import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { GameHUD } from './components/GameHUD';
import { MenuOverlays } from './components/MenuOverlays';
import { MobileControls } from './components/MobileControls';
import { PuzzleModal, type PuzzleModalContext } from './components/PuzzleModal';
import { DEFAULT_AUDIO_SETTINGS, HorrorAudioEngine } from './game/audio';
import { WhisperHallEngine } from './game/engine';
import type {
  AudioSettings,
  DifficultyMode,
  GameScreenState,
  HudSnapshot,
  LevelResult,
  PuzzleStation,
  Vec2,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  levelId: 1,
  levelName: 'Level 1 · Whisper Training',
  health: 100,
  maxHealth: 100,
  stamina: 100,
  maxStamina: 100,
  isSprinting: false,
  isCrouching: false,
  isExhausted: false,
  adrenalineRemaining: 0,
  regenRemaining: 0,
  decoyCount: 2,
  noiseLevel: 0,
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
  hasMasterKey: false,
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
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(
    DEFAULT_AUDIO_SETTINGS
  );
  const [showAudioSettings, setShowAudioSettings] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastResult, setLastResult] = useState<LevelResult | null>(null);
  const [activePuzzle, setActivePuzzle] = useState<{
    station: PuzzleStation;
    context: PuzzleModalContext;
  } | null>(null);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(true);

  // Initialize audio & canvas engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const audio = new HorrorAudioEngine();
    audioRef.current = audio;
    setAudioSettings(audio.getSettings());

    const engine = new WhisperHallEngine(canvas, audio, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onVictory: (result) => {
        setActivePuzzle(null);
        setLastResult(result);
        setScreen('VICTORY');
      },
      onGameOver: (result) => {
        setActivePuzzle(null);
        setLastResult(result);
        setScreen('GAME_OVER');
      },
      onOpenPuzzle: (station, context) => {
        setActivePuzzle({ station, context });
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
      setActivePuzzle(null);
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
    setActivePuzzle(null);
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
    setActivePuzzle(null);
    setScreen('TITLE_MENU');
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.toggleMute();
    setAudioSettings(audio.getSettings());
  }, []);

  const handleUpdateAudioSettings = useCallback(
    (partial: Partial<AudioSettings>) => {
      const audio = audioRef.current;
      if (!audio) return;
      const next = audio.updateSettings(partial);
      setAudioSettings(next);
    },
    []
  );

  const handleResetAudioSettings = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = audio.resetSettings();
    setAudioSettings(next);
  }, []);

  const handleOpenAudioSettings = useCallback(() => {
    audioRef.current?.init();
    if (screen === 'PLAYING') {
      engineRef.current?.clearInputs();
      engineRef.current?.setPaused(true);
    }
    setShowAudioSettings(true);
  }, [screen]);

  const handleCloseAudioSettings = useCallback(() => {
    setShowAudioSettings(false);
    if (screen === 'PLAYING') {
      engineRef.current?.setPaused(false);
    }
  }, [screen]);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleToggleFlashlight = useCallback(() => {
    engineRef.current?.toggleFlashlight();
  }, []);

  const handleCycleBrightness = useCallback(() => {
    engineRef.current?.cycleFlashlightBrightness();
  }, []);

  const handleDropDecoy = useCallback(() => {
    engineRef.current?.dropDecoyObject();
  }, []);

  const handleToggleCrouch = useCallback(() => {
    engineRef.current?.toggleCrouch();
  }, []);

  const handleSolvePuzzle = useCallback(
    (stationId: string, extra?: { terminalAction?: string }) => {
      const engine = engineRef.current;
      if (!engine) return;
      setActivePuzzle(null);
      setScreen('PLAYING');
      engine.setPaused(false);
      engine.completePuzzleStation(stationId, extra);
    },
    []
  );

  const handleCancelPuzzle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setActivePuzzle(null);
    engine.setPaused(false);
    setScreen('PLAYING');
  }, []);

  const handleTouchMove = useCallback((vec: Vec2) => {
    engineRef.current?.setTouchVector(vec);
  }, []);

  const handleTouchSprint = useCallback((sprinting: boolean) => {
    engineRef.current?.setTouchSprinting(sprinting);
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
        if (showAudioSettings) {
          e.preventDefault();
          handleCloseAudioSettings();
          return;
        }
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

      if (showAudioSettings) return;

      if (
        e.code === 'KeyR' &&
        (screen === 'PLAYING' ||
          screen === 'PAUSED' ||
          screen === 'GAME_OVER' ||
          screen === 'VICTORY')
      ) {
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

      if (e.code === 'KeyQ' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.dropDecoyObject();
        return;
      }

      if (e.code === 'KeyC' && !e.repeat) {
        e.preventDefault();
        engineRef.current?.toggleCrouch();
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
  }, [
    screen,
    showAudioSettings,
    handlePause,
    handleResume,
    handleRestart,
    handleToggleMute,
    handleCancelPuzzle,
    handleCloseAudioSettings,
  ]);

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
            isMuted={audioSettings.muted}
            showTouchControls={showTouchControls}
            onToggleMute={handleToggleMute}
            onOpenAudioSettings={handleOpenAudioSettings}
            onToggleFlashlight={handleToggleFlashlight}
            onCycleBrightness={handleCycleBrightness}
            onPause={handlePause}
            onRestart={handleRestart}
            onToggleTouchControls={() => setShowTouchControls((prev) => !prev)}
            onInteract={handleInteract}
            onDropDecoy={handleDropDecoy}
          />
          {showTouchControls && screen === 'PLAYING' && !showAudioSettings && (
            <MobileControls
              onMoveVector={handleTouchMove}
              onInteract={handleInteract}
              onSprintChange={handleTouchSprint}
              onToggleCrouch={handleToggleCrouch}
              isCrouching={hud.isCrouching}
              onDropDecoy={handleDropDecoy}
              decoyCount={hud.decoyCount}
            />
          )}
        </>
      )}

      {/* Unified Interactive Puzzle Modal */}
      {screen === 'PUZZLE' && activePuzzle && (
        <PuzzleModal
          station={activePuzzle.station}
          context={activePuzzle.context}
          onSolve={handleSolvePuzzle}
          onCancel={handleCancelPuzzle}
          onBeep={(isError) => audioRef.current?.playPuzzleKeyBeep(isError)}
          onSolvedAudio={() => audioRef.current?.playPuzzleSolved()}
        />
      )}

      {/* Main Menu, Pause, Victory & Game Over Screens */}
      {screen !== 'PUZZLE' && (
        <MenuOverlays
          screen={screen}
          selectedLevel={selectedLevel}
          difficulty={difficulty}
          isMuted={audioSettings.muted}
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
          onOpenAudioSettings={handleOpenAudioSettings}
        />
      )}

      {/* Audio & Volume Settings Modal */}
      {showAudioSettings && (
        <AudioSettingsModal
          settings={audioSettings}
          onUpdate={handleUpdateAudioSettings}
          onReset={handleResetAudioSettings}
          onClose={handleCloseAudioSettings}
        />
      )}
    </div>
  );
}
