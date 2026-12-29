import { GameState } from "@bomb/shared";
import { SpritePreview } from "./SpritePreview.js";

interface ScoreboardModalProps {
  state: GameState;
  localPlayerId: string;
  onRematch: () => void;
  onMainMenu: () => void;
  rematchLabel?: string;
}

export function ScoreboardModal({
  state,
  localPlayerId,
  onRematch,
  onMainMenu,
  rematchLabel = "TEKRAR OYNA",
}: ScoreboardModalProps) {
  const localPlayer = state.players.find((p) => p.id === localPlayerId);
  const winner = state.players.find((p) => p.id === state.winnerId);
  const isBotDefeat = Boolean(
    state.endOnHumanDeath && localPlayer && !localPlayer.alive && state.players.some((p) => p.alive)
  );
  const isLocalWin = Boolean(winner && winner.id === localPlayerId);

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-hero-top">
          {isBotDefeat && localPlayer ? (
            <>
              <div className="modal-defeat-sprite">
                <SpritePreview characterId={localPlayer.characterId} mode="defeat" size={144} />
              </div>
              <div className="pixel-title" style={{ fontSize: "1.15rem", color: "#ef4444" }}>
                KAYBETTİN!
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Botlara elendin</div>
            </>
          ) : winner ? (
            <>
              <div className="modal-victory-sprite">
                <SpritePreview characterId={winner.characterId} mode="victory" size={192} />
              </div>
              <div
                className="pixel-title"
                style={{ fontSize: "0.82rem", color: isLocalWin ? "#10b981" : "#fde047", letterSpacing: "0.08em" }}
              >
                {isLocalWin ? "KAZANDIN!" : "MAÇIN GALİBİ"}
              </div>
              <h2 className="pixel-title" style={{ margin: "2px 0", fontSize: "1.2rem", color: "#f8fafc" }}>
                {winner.name.toUpperCase()}
              </h2>
            </>
          ) : (
            <>
              <div className="pixel-title" style={{ fontSize: "0.78rem", color: "var(--cyan)" }}>
                MAÇ SONA ERDİ
              </div>
              <h2 className="pixel-title" style={{ margin: "4px 0", fontSize: "1.15rem" }}>
                BERABERE!
              </h2>
            </>
          )}
        </div>

        <table className="score-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Oyuncu</th>
              <th>Eleme</th>
              <th>Süre</th>
              <th>Puan</th>
            </tr>
          </thead>
          <tbody>
            {state.scoreboard.map((row) => {
              const isMe = row.playerId === localPlayerId;
              const isWinRow = state.winnerId === row.playerId;
              return (
                <tr key={row.playerId} className={isMe ? "score-row-me" : undefined}>
                  <td style={{ fontWeight: 800, color: row.rank === 1 && winner ? "#fde047" : "var(--muted)" }}>
                    {isWinRow ? "★" : row.rank}
                  </td>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          background: row.ringColor,
                          display: "inline-block",
                        }}
                      />
                      <span>{row.name}</span>
                      <span style={{ color: row.alive ? "#10b981" : "#ef4444", fontSize: "0.78rem" }}>
                        {row.alive ? "♥" : "✕"}
                      </span>
                    </span>
                  </td>
                  <td>{row.kills}</td>
                  <td>{row.survivedSec} sn</td>
                  <td style={{ fontWeight: 800, color: "#fb923c" }}>{row.totalScore}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="modal-actions-stack">
          <button className="btn btn-primary btn-xl" style={{ width: "100%" }} onClick={onRematch}>
            {rematchLabel}
          </button>
          <button className="btn btn-ghost" style={{ width: "100%" }} onClick={onMainMenu}>
            Ana Menüye Dön
          </button>
        </div>
      </div>
    </div>
  );
}
