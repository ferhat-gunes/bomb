import { useEffect, useRef, useState } from "react";
import { BOMB_FUSE_MS, BOMB_TOSS_MIN_AGE_MS, GameState } from "@bomb/shared";
import { JoystickVisual } from "../game/controls.js";

interface GameScreenProps {
  hudState: GameState | null;
  localPlayerId: string;
  spectatingName: string | null;
  muted: boolean;
  pingMs?: number | null;
  joystick: JoystickVisual;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onToggleMute: () => void;
  onBombButton: () => void;
  onCycleSpectate: () => void;
  onExit: () => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function GameScreen({
  hudState,
  localPlayerId,
  spectatingName,
  muted,
  pingMs,
  joystick,
  canvasRef,
  stageRef,
  onToggleMute,
  onBombButton,
  onCycleSpectate,
  onExit,
}: GameScreenProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSuddenBanner, setShowSuddenBanner] = useState(false);
  const suddenShownRef = useRef(false);
  const lastTouchBombRef = useRef(0);

  useEffect(() => {
    if (hudState?.suddenDeathActive && !suddenShownRef.current) {
      suddenShownRef.current = true;
      setShowSuddenBanner(true);
      const t = setTimeout(() => setShowSuddenBanner(false), 2000);
      return () => clearTimeout(t);
    }
    if (hudState && !hudState.suddenDeathActive) {
      suddenShownRef.current = false;
      setShowSuddenBanner(false);
    }
  }, [hudState?.suddenDeathActive]);
  const local = hudState?.players.find((p) => p.id === localPlayerId);
  const countdownSec = hudState?.phase === "countdown" ? Math.ceil(hudState.countdownMs / 1000) : null;
  const canTossHere = Boolean(
    local?.alive &&
      local.hasKick &&
      hudState?.bombs.some(
        (b) =>
          !b.tossDurationMs &&
          b.tx === Math.floor(local.x) &&
          b.ty === Math.floor(local.y) &&
          BOMB_FUSE_MS - b.fuseMs >= BOMB_TOSS_MIN_AGE_MS
      )
  );

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore unsupported fullscreen
    }
  };

  return (
    <div className="game-shell">
      <div ref={stageRef} className="stage-wrap">
        <canvas ref={canvasRef} className="stage-canvas pixelated" />

        {countdownSec !== null && countdownSec > 0 && (
          <div className="countdown-overlay">
            <div className="countdown-text">{countdownSec}</div>
          </div>
        )}

        {showSuddenBanner && (
          <div className="sudden-banner-overlay">
            <div className="sudden-banner-title">ANİ ÖLÜM!</div>
            <div className="sudden-banner-sub">ARENA KÜÇÜLÜYOR!</div>
          </div>
        )}
      </div>

      {/* Top-Left: Mini pixel avatars + HP hearts + kills */}
      <div className="hud-corner-tl">
        {hudState?.players.map((p) => (
          <div
            key={p.id}
            className={`hud-chip ${p.alive ? "" : "dead"}`}
            style={{ borderColor: p.id === localPlayerId ? p.ringColor : undefined }}
          >
            <span
              className="pixelated"
              style={{
                width: 24,
                height: 24,
                display: "inline-block",
                backgroundImage: `url(/assets/characters/${p.characterId}/idle.png)`,
                backgroundSize: "800% 400%",
                backgroundPosition: "0% 0%",
                border: `1.5px solid ${p.ringColor}`,
                flexShrink: 0,
              }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontWeight: 700, fontSize: "11px", lineHeight: 1 }}>
                {p.name.slice(0, 7)} <strong style={{ color: "var(--gold)" }}>{p.kills}✦</strong>
              </span>
              <div className="hud-hearts">
                {Array.from({ length: p.maxHp }).map((_, i) => (
                  <span key={i} className={`hud-heart ${i < p.hp ? "full" : ""}`} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Top-Center: Compact Pixel Timer + Powerup Strip */}
      <div className="hud-corner-tc">
        <div className={`hud-timer ${hudState?.suddenDeathActive ? "sudden" : ""}`}>
          {formatTime(hudState?.remainingMs ?? 180_000)}
        </div>
        {local && (
          <div className="hud-pu-strip">
            <div className="pu-icon-box" title="Bomba Sayısı">
              <span
                className="pixelated"
                style={{
                  width: 22,
                  height: 22,
                  backgroundImage: "url(/assets/props/powerups.png)",
                  backgroundSize: "500% 100%",
                  backgroundPosition: "0% 0%",
                }}
              />
              <span className="pu-count">{local.maxBombs}</span>
            </div>
            <div className="pu-icon-box" title="Alev Menzili">
              <span
                className="pixelated"
                style={{
                  width: 22,
                  height: 22,
                  backgroundImage: "url(/assets/props/powerups.png)",
                  backgroundSize: "500% 100%",
                  backgroundPosition: "25% 0%",
                }}
              />
              <span className="pu-count">{local.fireRange}</span>
            </div>
            <div className={`pu-icon-box ${local.speedTier > 0 ? "" : "inactive"}`} title="Hız">
              <span
                className="pixelated"
                style={{
                  width: 22,
                  height: 22,
                  backgroundImage: "url(/assets/props/powerups.png)",
                  backgroundSize: "500% 100%",
                  backgroundPosition: "50% 0%",
                }}
              />
              <span className="pu-count">+{local.speedTier}</span>
            </div>
            <div className={`pu-icon-box ${local.hasKick ? "" : "inactive"}`} title="Tekme">
              <span
                className="pixelated"
                style={{
                  width: 22,
                  height: 22,
                  backgroundImage: "url(/assets/props/powerups.png)",
                  backgroundSize: "500% 100%",
                  backgroundPosition: "75% 0%",
                }}
              />
              {local.hasKick && <span className="pu-count">✓</span>}
            </div>
            <div className={`pu-icon-box ${local.hasShield ? "shield-on" : "inactive"}`} title="Kalkan">
              <span
                className="pixelated"
                style={{
                  width: 22,
                  height: 22,
                  backgroundImage: "url(/assets/props/powerups.png)",
                  backgroundSize: "500% 100%",
                  backgroundPosition: "100% 0%",
                }}
              />
              {local.hasShield && <span className="pu-count">✓</span>}
            </div>
          </div>
        )}
      </div>

      {/* Top-Right: Square Pixel Icon Controls */}
      <div className="hud-corner-tr">
        {typeof pingMs === "number" && (
          <span
            style={{
              fontSize: "0.68rem",
              padding: "4px 6px",
              background: "rgba(8,12,23,0.85)",
              border: "2px solid var(--border)",
              color: pingMs < 90 ? "var(--emerald)" : "var(--gold)",
            }}
          >
            {pingMs}ms
          </span>
        )}
        <button className="hud-icon-btn" onClick={onToggleMute} title="Ses" aria-label="Ses">
          <PixelSoundIcon muted={muted} />
        </button>
        <button className="hud-icon-btn" onClick={() => void toggleFullscreen()} title="Tam Ekran" aria-label="Tam Ekran">
          <PixelFullscreenIcon active={isFullscreen} />
        </button>
        <button
          className="hud-icon-btn"
          onClick={onExit}
          title="Çıkış"
          aria-label="Çıkış"
          style={{ borderColor: "var(--danger)", color: "#fca5a5" }}
        >
          <PixelCloseIcon />
        </button>
      </div>

      {spectatingName && (
        <button className="spectate-banner" onClick={onCycleSpectate}>
          İZLENİYOR: {spectatingName} [TAB]
        </button>
      )}

      {joystick.active && (
        <>
          <div className="joystick-base" style={{ left: joystick.originX, top: joystick.originY }} />
          <div
            className="joystick-knob"
            style={{
              left: joystick.originX + Math.max(-36, Math.min(36, joystick.curX - joystick.originX)),
              top: joystick.originY + Math.max(-36, Math.min(36, joystick.curY - joystick.originY)),
            }}
          />
        </>
      )}

      {/* Chunky Pixel Bomb Button (uses real pixel bomb sprite!) */}
      <button
        type="button"
        data-bomb-btn="true"
        className={`bomb-touch-btn ${canTossHere ? "toss-ready" : ""}`}
        onTouchStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
          lastTouchBombRef.current = performance.now();
          onBombButton();
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (performance.now() - lastTouchBombRef.current < 500) return;
          onBombButton();
        }}
      >
        <span
          className="pixelated"
          style={{
            width: 38,
            height: 38,
            display: "block",
            backgroundImage: "url(/assets/props/bomb.png)",
            backgroundSize: "400% 100%",
            backgroundPosition: "0% 0%",
          }}
        />
        <span>{canTossHere ? "FIRLAT" : "BOMBA"}</span>
      </button>
    </div>
  );
}

function PixelSoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="6" width="3" height="4" fill="#f8fafc" />
      <rect x="5" y="4" width="2" height="8" fill="#f8fafc" />
      <rect x="7" y="2" width="2" height="12" fill="#f8fafc" />
      {muted ? (
        <>
          <rect x="11" y="5" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="11" y="9" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="5" width="2" height="2" fill="#ef4444" />
          <rect x="11" y="7" width="2" height="2" fill="#ef4444" />
          <rect x="13" y="9" width="2" height="2" fill="#ef4444" />
        </>
      ) : (
        <>
          <rect x="11" y="6" width="1" height="4" fill="#38bdf8" />
          <rect x="13" y="4" width="1" height="8" fill="#38bdf8" />
        </>
      )}
    </svg>
  );
}

function PixelFullscreenIcon({ active }: { active: boolean }) {
  return (
    <svg width="24" height="24" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      {active ? (
        <>
          <rect x="4" y="4" width="8" height="2" fill="#f8fafc" />
          <rect x="4" y="10" width="8" height="2" fill="#f8fafc" />
          <rect x="4" y="6" width="2" height="4" fill="#f8fafc" />
          <rect x="10" y="6" width="2" height="4" fill="#f8fafc" />
        </>
      ) : (
        <>
          <rect x="2" y="2" width="4" height="2" fill="#f8fafc" />
          <rect x="2" y="4" width="2" height="2" fill="#f8fafc" />
          <rect x="10" y="2" width="4" height="2" fill="#f8fafc" />
          <rect x="12" y="4" width="2" height="2" fill="#f8fafc" />
          <rect x="2" y="12" width="4" height="2" fill="#f8fafc" />
          <rect x="2" y="10" width="2" height="2" fill="#f8fafc" />
          <rect x="10" y="12" width="4" height="2" fill="#f8fafc" />
          <rect x="12" y="10" width="2" height="2" fill="#f8fafc" />
        </>
      )}
    </svg>
  );
}

function PixelCloseIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="3" y="3" width="2" height="2" fill="#fca5a5" />
      <rect x="5" y="5" width="2" height="2" fill="#fca5a5" />
      <rect x="7" y="7" width="2" height="2" fill="#fca5a5" />
      <rect x="9" y="9" width="2" height="2" fill="#fca5a5" />
      <rect x="11" y="11" width="2" height="2" fill="#fca5a5" />
      <rect x="11" y="3" width="2" height="2" fill="#fca5a5" />
      <rect x="9" y="5" width="2" height="2" fill="#fca5a5" />
      <rect x="5" y="9" width="2" height="2" fill="#fca5a5" />
      <rect x="3" y="11" width="2" height="2" fill="#fca5a5" />
    </svg>
  );
}
