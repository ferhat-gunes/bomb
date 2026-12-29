import { useRef, useState } from "react";
import { GameState } from "@bomb/shared";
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
  onDpadChange: (dx: number, dy: number) => void;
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
  onDpadChange,
  onCycleSpectate,
  onExit,
}: GameScreenProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeDir, setActiveDir] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const local = hudState?.players.find((p) => p.id === localPlayerId);
  const countdownSec = hudState?.phase === "countdown" ? Math.ceil(hudState.countdownMs / 1000) : null;

  const updateDpadFromPoint = (clientX: number, clientY: number) => {
    const el = dpadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    if (Math.hypot(dx, dy) < 10) {
      setActiveDir({ dx: 0, dy: 0 });
      onDpadChange(0, 0);
      return;
    }
    if (Math.abs(dx) >= Math.abs(dy)) {
      const s = Math.sign(dx);
      setActiveDir({ dx: s, dy: 0 });
      onDpadChange(s, 0);
    } else {
      const s = Math.sign(dy);
      setActiveDir({ dx: 0, dy: s });
      onDpadChange(0, s);
    }
  };

  const clearDpad = () => {
    setActiveDir({ dx: 0, dy: 0 });
    onDpadChange(0, 0);
  };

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
                width: 22,
                height: 22,
                display: "inline-block",
                backgroundImage: `url(/assets/characters/${p.characterId}/idle.png)`,
                backgroundSize: "800% 400%",
                backgroundPosition: "0% 0%",
                border: `1.5px solid ${p.ringColor}`,
                flexShrink: 0,
              }}
            />
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontWeight: 700, fontSize: "0.7rem", lineHeight: 1 }}>
                {p.name.slice(0, 8)} <strong style={{ color: "var(--gold)" }}>{p.kills}✦</strong>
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
        <button className="hud-icon-btn" onClick={onToggleMute} title="Ses">
          {muted ? "🔇" : "🔊"}
        </button>
        <button className="hud-icon-btn" onClick={() => void toggleFullscreen()} title="Tam Ekran">
          {isFullscreen ? "❐" : "⛶"}
        </button>
        <button className="hud-icon-btn" onClick={onExit} title="Çıkış" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
          ✕
        </button>
      </div>

      {spectatingName && (
        <button className="spectate-banner" onClick={onCycleSpectate}>
          İZLENİYOR: {spectatingName} [TAB]
        </button>
      )}

      {/* Bottom-Left: Translucent Draggable Pixel D-Pad */}
      <div
        ref={dpadRef}
        data-dpad="true"
        className="dpad-wrap"
        onTouchStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const t = e.changedTouches[0];
          if (t) updateDpadFromPoint(t.clientX, t.clientY);
        }}
        onTouchMove={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const t = e.changedTouches[0];
          if (t) updateDpadFromPoint(t.clientX, t.clientY);
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearDpad();
        }}
        onTouchCancel={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearDpad();
        }}
        onMouseDown={(e) => {
          e.stopPropagation();
          updateDpadFromPoint(e.clientX, e.clientY);
        }}
        onMouseUp={clearDpad}
        onMouseLeave={clearDpad}
      >
        <div className={`dpad-btn dpad-up ${activeDir.dy === -1 ? "active" : ""}`}>▲</div>
        <div className={`dpad-btn dpad-left ${activeDir.dx === -1 ? "active" : ""}`}>◀</div>
        <div className="dpad-center" />
        <div className={`dpad-btn dpad-right ${activeDir.dx === 1 ? "active" : ""}`}>▶</div>
        <div className={`dpad-btn dpad-down ${activeDir.dy === 1 ? "active" : ""}`}>▼</div>
      </div>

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
        className="bomb-touch-btn"
        onTouchStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onBombButton();
        }}
        onClick={(e) => {
          e.stopPropagation();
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
        <span>BOMBA</span>
      </button>
    </div>
  );
}
