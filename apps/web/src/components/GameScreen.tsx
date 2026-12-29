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
  const local = hudState?.players.find((p) => p.id === localPlayerId);
  const countdownSec = hudState?.phase === "countdown" ? Math.ceil(hudState.countdownMs / 1000) : null;

  return (
    <div className="game-shell">
      <div className="hud-bar">
        <div className="hud-players">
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
                  borderRadius: 4,
                  border: `1.5px solid ${p.ringColor}`,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontWeight: 700 }}>{p.name}</span>
              <span style={{ color: "#fde047", fontWeight: 800 }}>{p.kills}✦</span>
            </div>
          ))}
        </div>

        <div className={`hud-timer ${hudState?.suddenDeathActive ? "sudden" : ""}`}>
          {hudState?.suddenDeathActive ? "⚠ " : ""}
          {formatTime(hudState?.remainingMs ?? 180_000)}
        </div>

        <div className="hud-right">
          {typeof pingMs === "number" && (
            <span style={{ fontSize: "0.75rem", color: pingMs < 90 ? "var(--emerald)" : "var(--gold)", fontWeight: 700 }}>
              {pingMs}ms
            </span>
          )}
          <button className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={onToggleMute} title="Sesi Aç/Kapat">
            {muted ? "🔇" : "🔊"}
          </button>
          <button className="btn btn-ghost" style={{ padding: "6px 10px" }} onClick={onExit}>
            Çıkış
          </button>
        </div>
      </div>

      {local && (
        <div className="powerup-strip">
          <span className="pu-badge">
            <span className="pixelated" style={{ width: 18, height: 18, display: "inline-block", backgroundImage: "url(/assets/props/powerups.png)", backgroundSize: "500% 100%", backgroundPosition: "0% 0%" }} />
            Bomba: {local.maxBombs}
          </span>
          <span className="pu-badge">
            <span className="pixelated" style={{ width: 18, height: 18, display: "inline-block", backgroundImage: "url(/assets/props/powerups.png)", backgroundSize: "500% 100%", backgroundPosition: "25% 0%" }} />
            Menzil: {local.fireRange}
          </span>
          <span className="pu-badge">
            <span className="pixelated" style={{ width: 18, height: 18, display: "inline-block", backgroundImage: "url(/assets/props/powerups.png)", backgroundSize: "500% 100%", backgroundPosition: "50% 0%" }} />
            Hız: +{local.speedTier}
          </span>
          <span className="pu-badge" style={{ opacity: local.hasKick ? 1 : 0.45 }}>
            <span className="pixelated" style={{ width: 18, height: 18, display: "inline-block", backgroundImage: "url(/assets/props/powerups.png)", backgroundSize: "500% 100%", backgroundPosition: "75% 0%" }} />
            Tekme: {local.hasKick ? "Aktif" : "Yok"}
          </span>
          <span className="pu-badge" style={{ opacity: local.hasShield ? 1 : 0.45, borderColor: local.hasShield ? "#38BDF8" : undefined }}>
            <span className="pixelated" style={{ width: 18, height: 18, display: "inline-block", backgroundImage: "url(/assets/props/powerups.png)", backgroundSize: "500% 100%", backgroundPosition: "100% 0%" }} />
            Kalkan: {local.hasShield ? "Hazır" : "Yok"}
          </span>
        </div>
      )}

      <div ref={stageRef} className="stage-wrap">
        <canvas ref={canvasRef} className="stage-canvas pixelated" />

        {countdownSec !== null && countdownSec > 0 && (
          <div className="countdown-overlay">
            <div className="countdown-text">{countdownSec}</div>
          </div>
        )}

        {spectatingName && (
          <button className="spectate-banner" onClick={onCycleSpectate}>
            İzleniyor: {spectatingName} (Değiştirmek için dokun / Tab)
          </button>
        )}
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
        <span style={{ fontSize: "1.4rem", lineHeight: 1 }}>💣</span>
        <span>BOMBA</span>
      </button>
    </div>
  );
}
