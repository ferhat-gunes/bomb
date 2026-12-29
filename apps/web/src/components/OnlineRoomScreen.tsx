import { BotDifficulty, CHARACTERS, MAP_CONFIGS, MapId, RoomState } from "@bomb/shared";
import { sound } from "../game/sound.js";
import { SpritePreview } from "./SpritePreview.js";

interface OnlineRoomScreenProps {
  room: RoomState | null;
  playerId: string | null;
  roomId: string;
  error: string | null;
  onLeave: () => void;
  onSelectCharacter: (characterId: string) => void;
  onSetReady: (ready: boolean) => void;
  onSetMap: (mapId: MapId) => void;
  onSetFillBots: (fillBots: boolean, diff: BotDifficulty) => void;
  onStartMatch: () => void;
}

export function OnlineRoomScreen({
  room,
  playerId,
  roomId,
  error,
  onLeave,
  onSelectCharacter,
  onSetReady,
  onSetMap,
  onSetFillBots,
  onStartMatch,
}: OnlineRoomScreenProps) {
  const me = room?.players.find((p) => p.playerId === playerId);
  const isHost = Boolean(me?.isHost);
  const allGuestsReady = room ? room.players.filter((p) => !p.isHost).every((p) => p.ready) : false;
  const totalParticipants = room ? (room.fillBots ? 4 : room.players.length) : 0;
  const canStart = isHost && allGuestsReady && totalParticipants >= 2;

  return (
    <div className="page-shell">
      <div className="container">
        <div className="brand-header">
          <button
            className="btn btn-ghost"
            onClick={() => {
              sound.uiClick();
              onLeave();
            }}
          >
            ← ÇIK
          </button>
          <div style={{ textAlign: "center" }}>
            <h2 className="pixel-title" style={{ margin: 0, fontSize: "0.95rem", color: "var(--gold)" }}>
              LOBİ #{roomId}
            </h2>
            <div style={{ fontSize: "0.78rem", color: "var(--muted)", marginTop: 4 }}>
              {room ? `${room.players.length}/4 OYUNCU` : "BAĞLANIYOR..."}
            </div>
          </div>
          <div style={{ width: 80 }} />
        </div>

        {error && (
          <div className="card" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Oyuncular</h3>
          <div className="mode-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            {[0, 1, 2, 3].map((slotIdx) => {
              const slot = room?.players[slotIdx];
              if (!slot) {
                const isBotPreview = Boolean(room?.fillBots);
                return (
                  <div
                    key={slotIdx}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      border: "1px dashed var(--border)",
                      background: "#0d1425",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minHeight: 76,
                      color: isBotPreview ? "var(--cyan)" : "var(--muted)",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                    }}
                  >
                    {isBotPreview ? "🤖 Bot Slotu (Otomatik)" : "Boş Slot"}
                  </div>
                );
              }
              return (
                <div
                  key={slot.playerId}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    border: `1.5px solid ${slot.playerId === playerId ? slot.ringColor : "var(--border)"}`,
                    background: "#0d1425",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <SpritePreview characterId={slot.characterId} mode="walk" size={50} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: "50%",
                          background: slot.ringColor,
                          display: "inline-block",
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                        {slot.name} {slot.isHost ? "👑" : ""}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "0.78rem",
                        color: !slot.connected ? "var(--danger)" : slot.ready ? "var(--emerald)" : "var(--muted)",
                        fontWeight: 700,
                      }}
                    >
                      {!slot.connected ? "Bağlantı koptu..." : slot.isHost ? "Lobi Sahibi" : slot.ready ? "Hazır ✓" : "Bekliyor"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Karakterini Seç</h3>
          <div className="char-grid">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`char-card ${me?.characterId === c.id ? "selected" : ""}`}
                onClick={() => {
                  sound.uiClick();
                  onSelectCharacter(c.id);
                }}
              >
                <SpritePreview characterId={c.id} mode={me?.characterId === c.id ? "walk" : "idle"} size={52} />
                <span className="char-name" style={{ color: c.accent }}>
                  {c.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>Harita & Maç Ayarları {isHost ? "" : "(Lobi Sahibi Seçer)"}</h3>
          <div className="map-grid">
            {(["classic", "castle", "volcanic"] as MapId[]).map((id) => {
              const m = MAP_CONFIGS[id];
              const selected = room?.mapId === id;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={!isHost}
                  className={`map-card ${selected ? "selected" : ""}`}
                  onClick={() => {
                    sound.uiClick();
                    onSetMap(id);
                  }}
                >
                  <div className="map-thumbs">
                    <img src={`/assets/tiles/${id}/floor_a.png`} alt="" />
                    <img src={`/assets/tiles/${id}/wall.png`} alt="" />
                    <img src={`/assets/tiles/${id}/destructible.png`} alt="" />
                    <img src={`/assets/tiles/${id}/sudden_death.png`} alt="" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800 }}>{m.name}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{m.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                disabled={!isHost}
                className={`pill ${room?.fillBots ? "active" : ""}`}
                onClick={() => {
                  if (!room) return;
                  sound.uiClick();
                  onSetFillBots(!room.fillBots, room.botDifficulty);
                }}
              >
                🤖 Boş Yerleri Bot ile Doldur: {room?.fillBots ? "Açık" : "Kapalı"}
              </button>

              {room?.fillBots && isHost && (
                <div className="pill-row">
                  {(
                    [
                      { id: "easy", label: "Kolay" },
                      { id: "medium", label: "Orta" },
                      { id: "hard", label: "Zor" },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`pill ${room.botDifficulty === d.id ? "active" : ""}`}
                      onClick={() => {
                        sound.uiClick();
                        onSetFillBots(true, d.id);
                      }}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isHost ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {!canStart && (
                  <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                    {totalParticipants < 2 ? "En az 2 oyuncu gerekli" : "Oyuncuların hazır olması bekleniyor"}
                  </span>
                )}
                <button className="btn btn-primary" disabled={!canStart} onClick={onStartMatch}>
                  BAŞLA!
                </button>
              </div>
            ) : (
              <button
                className={`btn ${me?.ready ? "btn-cyan" : "btn-primary"}`}
                onClick={() => {
                  sound.uiClick();
                  onSetReady(!me?.ready);
                }}
              >
                {me?.ready ? "HAZIR ✓" : "HAZIR OL"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
