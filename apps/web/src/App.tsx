import { useEffect, useRef, useState } from "react";
import {
  BotDifficulty,
  ClientToRoomMsg,
  GameState,
  MapId,
  RoomState,
  RoomToClientMsg,
} from "@bomb/shared";
import { BotSetupScreen } from "./components/BotSetupScreen.js";
import { GameScreen } from "./components/GameScreen.js";
import { HomeScreen } from "./components/HomeScreen.js";
import { OnlineLobbyListScreen } from "./components/OnlineLobbyListScreen.js";
import { OnlineRoomScreen } from "./components/OnlineRoomScreen.js";
import { ScoreboardModal } from "./components/ScoreboardModal.js";
import { AssetAtlas, loadAllAssets } from "./game/assets.js";
import { JoystickVisual } from "./game/controls.js";
import { LocalMatchConfig, LocalMatchRunner } from "./game/localRunner.js";
import { OnlineMatchRunner } from "./game/onlineRunner.js";
import { sound } from "./game/sound.js";

type Screen = "home" | "bot-setup" | "bot-playing" | "online-list" | "online-room" | "online-playing";

const USERNAME_KEY = "bomb_username";
const CHAR_KEY = "bomb_char_id";
const MAP_KEY = "bomb_map_id";

function getStoredCharId(): string {
  try {
    return localStorage.getItem(CHAR_KEY) ?? "blaze";
  } catch {
    return "blaze";
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function App() {
  const [username, setUsername] = useState<string>(() => {
    try {
      return localStorage.getItem(USERNAME_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [screen, setScreen] = useState<Screen>("home");
  const [atlas, setAtlas] = useState<AssetAtlas | null>(null);
  const [loadPct, setLoadPct] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  // Bot mode state
  const [botCfg, setBotCfg] = useState<LocalMatchConfig | null>(null);
  const [matchKey, setMatchKey] = useState(0);

  // Online mode state
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<RoomState | null>(null);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [initialOnlineGame, setInitialOnlineGame] = useState<GameState | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);

  // Shared HUD / Stage state
  const [hudState, setHudState] = useState<GameState | null>(null);
  const [finalState, setFinalState] = useState<GameState | null>(null);
  const [spectatingName, setSpectatingName] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => sound.isMuted());
  const [joystick, setJoystick] = useState<JoystickVisual>({
    active: false,
    originX: 0,
    originY: 0,
    curX: 0,
    curY: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const localRunnerRef = useRef<LocalMatchRunner | null>(null);
  const onlineRunnerRef = useRef<OnlineMatchRunner | null>(null);
  const roomWsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    loadAllAssets(setLoadPct)
      .then(setAtlas)
      .catch((err) => setLoadError(err instanceof Error ? err.message : String(err)));

    const onBip = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  // Local Bot Match lifecycle
  useEffect(() => {
    if (screen !== "bot-playing" || !botCfg || !atlas || !canvasRef.current || !stageRef.current) {
      return;
    }
    setFinalState(null);
    const runner = new LocalMatchRunner(botCfg, canvasRef.current, stageRef.current, atlas, {
      onHudUpdate: (s, spec) => {
        setHudState({ ...s });
        setSpectatingName(spec);
      },
      onMatchEnd: (s) => {
        setFinalState({ ...s });
      },
      onJoystickChange: setJoystick,
    });
    localRunnerRef.current = runner;
    runner.start();
    return () => {
      runner.destroy();
      localRunnerRef.current = null;
    };
  }, [screen, botCfg, atlas, matchKey]);

  // Online Room WebSocket lifecycle (persists across online-room <-> online-playing)
  useEffect(() => {
    if (!activeRoomId || (screen !== "online-room" && screen !== "online-playing")) {
      return;
    }
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/room/${activeRoomId}`);
      roomWsRef.current = ws;

      ws.onopen = () => {
        setOnlineError(null);
        let savedToken: string | undefined;
        try {
          savedToken = sessionStorage.getItem(`bomb_token_${activeRoomId}`) ?? undefined;
        } catch {
          savedToken = undefined;
        }
        const joinMsg: ClientToRoomMsg = {
          type: "join",
          name: username || "Oyuncu",
          characterId: getStoredCharId(),
          token: savedToken,
        };
        ws.send(JSON.stringify(joinMsg));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as RoomToClientMsg;
          switch (msg.type) {
            case "welcome":
              setOnlinePlayerId(msg.playerId);
              setOnlineRoom(msg.room);
              try {
                sessionStorage.setItem(`bomb_token_${activeRoomId}`, msg.token);
              } catch {
                // ignore
              }
              break;
            case "room_state":
              setOnlineRoom(msg.room);
              break;
            case "match_start":
              setFinalState(null);
              setInitialOnlineGame(msg.state);
              setHudState(msg.state);
              setScreen("online-playing");
              break;
            case "snapshot":
              onlineRunnerRef.current?.applyServerSnapshot(msg.state, false);
              break;
            case "match_end":
              onlineRunnerRef.current?.applyServerSnapshot(msg.state, true);
              setHudState(msg.state);
              setFinalState(msg.state);
              break;
            case "pong":
              onlineRunnerRef.current?.handlePong(msg.t);
              break;
            case "error":
              setOnlineError(msg.message);
              break;
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!closed) {
          setOnlineError("Bağlantı koptu, yeniden bağlanılıyor...");
          reconnectTimer = setTimeout(connect, 1500);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      roomWsRef.current?.close();
      roomWsRef.current = null;
    };
  }, [activeRoomId, screen === "online-room" || screen === "online-playing", username]);

  // Online Match Canvas Runner lifecycle
  useEffect(() => {
    if (
      screen !== "online-playing" ||
      !initialOnlineGame ||
      !onlinePlayerId ||
      !roomWsRef.current ||
      !atlas ||
      !canvasRef.current ||
      !stageRef.current
    ) {
      return;
    }
    const runner = new OnlineMatchRunner(
      initialOnlineGame,
      onlinePlayerId,
      () => roomWsRef.current,
      canvasRef.current,
      stageRef.current,
      atlas,
      {
        onHudUpdate: (s, spec) => {
          setHudState({ ...s });
          setSpectatingName(spec);
        },
        onMatchEnd: (s) => {
          setFinalState({ ...s });
        },
        onJoystickChange: setJoystick,
        onPingUpdate: setPingMs,
      }
    );
    onlineRunnerRef.current = runner;
    runner.start();
    return () => {
      runner.destroy();
      onlineRunnerRef.current = null;
    };
  }, [screen, initialOnlineGame, onlinePlayerId, atlas]);

  const sendRoomMsg = (msg: ClientToRoomMsg) => {
    const ws = roomWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const handleSaveUsername = (name: string) => {
    setUsername(name);
    try {
      localStorage.setItem(USERNAME_KEY, name);
    } catch {
      // ignore
    }
  };

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const leaveOnlineRoom = () => {
    const ws = roomWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: "leave" } satisfies ClientToRoomMsg));
      } catch {
        // ignore
      }
    }
    if (activeRoomId) {
      try {
        sessionStorage.removeItem(`bomb_token_${activeRoomId}`);
      } catch {
        // ignore
      }
    }
    setActiveRoomId(null);
    setOnlineRoom(null);
    setOnlinePlayerId(null);
    setInitialOnlineGame(null);
    setFinalState(null);
    setPingMs(null);
    setScreen("online-list");
  };

  if (loadError) {
    return (
      <div className="page-shell" style={{ justifyContent: "center" }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Varlık Yükleme Hatası</h2>
          <p>{loadError}</p>
        </div>
      </div>
    );
  }

  if (!atlas) {
    return (
      <div className="page-shell" style={{ justifyContent: "center" }}>
        <div className="card" style={{ maxWidth: 360, width: "100%", textAlign: "center" }}>
          <img src="/assets/icons/icon-192.png" alt="BOMB" className="brand-logo pixelated" style={{ margin: "0 auto 12px" }} />
          <h2 style={{ margin: "0 0 8px" }}>BOMB Yükleniyor...</h2>
          <div style={{ height: 8, background: "#0b1222", borderRadius: 99, overflow: "hidden", border: "1px solid var(--border)" }}>
            <div style={{ width: `${loadPct}%`, height: "100%", background: "var(--flame)", transition: "width 0.12s" }} />
          </div>
          <div style={{ marginTop: 8, fontSize: "0.82rem", color: "var(--muted)" }}>{loadPct}%</div>
        </div>
      </div>
    );
  }

  if (screen === "home") {
    return (
      <HomeScreen
        username={username}
        onSaveUsername={handleSaveUsername}
        onSelectBotMode={() => setScreen("bot-setup")}
        onSelectOnlineMode={() => setScreen("online-list")}
        installPromptAvailable={Boolean(installPrompt)}
        onInstallApp={() => void handleInstallApp()}
      />
    );
  }

  if (screen === "bot-setup") {
    return (
      <BotSetupScreen
        username={username}
        atlas={atlas}
        onBack={() => setScreen("home")}
        onStart={(cfg) => {
          setBotCfg(cfg);
          setMatchKey((k) => k + 1);
          setScreen("bot-playing");
        }}
      />
    );
  }

  if (screen === "online-list") {
    return (
      <OnlineLobbyListScreen
        username={username}
        onBack={() => setScreen("home")}
        onEnterRoom={(roomId) => {
          setActiveRoomId(roomId);
          setOnlineRoom(null);
          setOnlineError(null);
          setScreen("online-room");
        }}
      />
    );
  }

  if (screen === "online-room" && activeRoomId) {
    return (
      <OnlineRoomScreen
        room={onlineRoom}
        playerId={onlinePlayerId}
        roomId={activeRoomId}
        atlas={atlas}
        error={onlineError}
        onLeave={leaveOnlineRoom}
        onSelectCharacter={(characterId) => {
          try {
            localStorage.setItem(CHAR_KEY, characterId);
          } catch {
            // ignore
          }
          sendRoomMsg({ type: "select_character", characterId });
        }}
        onSetReady={(ready) => sendRoomMsg({ type: "set_ready", ready })}
        onSetMap={(mapId: MapId) => {
          try {
            localStorage.setItem(MAP_KEY, mapId);
          } catch {
            // ignore
          }
          sendRoomMsg({ type: "set_map", mapId });
        }}
        onSetFillBots={(fillBots, botDifficulty: BotDifficulty) =>
          sendRoomMsg({ type: "set_fill_bots", fillBots, botDifficulty })
        }
        onStartMatch={() => sendRoomMsg({ type: "start_match" })}
      />
    );
  }

  const isOnline = screen === "online-playing";
  const localId = isOnline ? (onlinePlayerId ?? "local") : "local";

  return (
    <>
      <GameScreen
        hudState={hudState}
        localPlayerId={localId}
        spectatingName={spectatingName}
        muted={muted}
        pingMs={isOnline ? pingMs : null}
        joystick={joystick}
        canvasRef={canvasRef}
        stageRef={stageRef}
        onToggleMute={() => setMuted(sound.toggleMute())}
        onBombButton={() => (isOnline ? onlineRunnerRef.current?.triggerBomb() : localRunnerRef.current?.triggerBomb())}
        onCycleSpectate={() => (isOnline ? onlineRunnerRef.current?.cycleSpectate() : localRunnerRef.current?.cycleSpectate())}
        onExit={() => (isOnline ? leaveOnlineRoom() : setScreen("home"))}
      />
      {finalState && (
        <ScoreboardModal
          state={finalState}
          localPlayerId={localId}
          rematchLabel={isOnline ? "Lobiye Dön (Tekrar Oyna)" : "Tekrar Oyna"}
          onRematch={() => {
            if (isOnline) {
              setFinalState(null);
              setInitialOnlineGame(null);
              sendRoomMsg({ type: "rematch" });
              setScreen("online-room");
            } else {
              setMatchKey((k) => k + 1);
            }
          }}
          onMainMenu={() => (isOnline ? leaveOnlineRoom() : setScreen("home"))}
        />
      )}
    </>
  );
}
