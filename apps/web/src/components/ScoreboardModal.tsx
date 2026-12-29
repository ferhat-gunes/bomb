import { GameState } from "@bomb/shared";
import { SpritePreview } from "./SpritePreview.js";

interface ScoreboardModalProps {
  state: GameState;
  onRematch: () => void;
  onMainMenu: () => void;
  rematchLabel?: string;
}

export function ScoreboardModal({ state, onRematch, onMainMenu, rematchLabel = "Tekrar Oyna" }: ScoreboardModalProps) {
  const winner = state.players.find((p) => p.id === state.winnerId);

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {winner ? (
            <>
              <SpritePreview characterId={winner.characterId} mode="victory" size={76} />
              <div>
                <div style={{ fontSize: "0.8rem", color: "#fde047", fontWeight: 800, letterSpacing: "0.08em" }}>
                  MAÇIN GALİBİ
                </div>
                <h2 style={{ margin: "2px 0", fontSize: "1.5rem" }}>{winner.name}</h2>
                <div style={{ fontSize: "0.85rem", color: "var(--muted)" }}>
                  {winner.kills} Eleme • {winner.blocksDestroyed} Blok Kırma
                </div>
              </div>
            </>
          ) : (
            <div>
              <div style={{ fontSize: "0.8rem", color: "var(--cyan)", fontWeight: 800 }}>MAÇ SONA ERDİ</div>
              <h2 style={{ margin: "2px 0" }}>Berabere!</h2>
            </div>
          )}
        </div>

        <table className="score-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Oyuncu</th>
              <th>Eleme</th>
              <th>Blok</th>
              <th>Süre</th>
              <th>Puan</th>
            </tr>
          </thead>
          <tbody>
            {state.scoreboard.map((row) => (
              <tr key={row.playerId}>
                <td style={{ fontWeight: 800, color: row.rank === 1 ? "#fde047" : "var(--muted)" }}>{row.rank}</td>
                <td>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: row.ringColor,
                        display: "inline-block",
                      }}
                    />
                    {row.name}
                  </span>
                </td>
                <td>{row.kills}</td>
                <td>{row.blocksDestroyed}</td>
                <td>{row.survivedSec} sn</td>
                <td style={{ fontWeight: 800, color: "#fb923c" }}>{row.totalScore}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button className="btn btn-ghost" onClick={onMainMenu}>
            Ana Menüye Dön
          </button>
          <button className="btn btn-primary" onClick={onRematch}>
            {rematchLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
