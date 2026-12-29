import { BotDifficulty, CHARACTERS, MAP_CONFIGS, MapId, RoomState, getCharacterMeta } from "@bomb/shared";
import { AssetAtlas } from "../game/assets.js";
import { sound } from "../game/sound.js";
import { MapPreviewCanvas } from "./MapPreviewCanvas.js";
import { SpritePreview } from "./SpritePreview.js";

interface OnlineRoomScreenProps {
  room: RoomState | null;
  playerId: string | null;
  roomId: string;
  atlas: AssetAtlas;
  error: string | null;
  onLeave: () => void;
  onSelectCharacter: (characterId: string) => void;
  onSetReady: (ready: boolean) => void;
  onSetMap: (mapId: MapId) => void;
  onSetFillBots: (fillBots: boolean, diff: BotDifficulty) => void;
  onStartMatch: () => void;
}

const MAPS: MapId[] = ["classic", "castle", "volcanic"];

export function OnlineRoomScreen({
  room,
  playerId,
  roomId,
  atlas,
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

  const myCharIdx = Math.max(
    0,
    CHARACTERS.findIndex((c) => c.id === (me?.characterId ?? "blaze"))
  );
  const myHero = CHARACTERS[myCharIdx]!;
  const currentMapIdx = Math.max(0, MAPS.indexOf(room?.mapId ?? "classic"));
  const currentMapId = MAPS[currentMapIdx]!;
  const currentMap = MAP_CONFIGS[currentMapId];

  const cycleMyHero = (delta: number) => {
    sound.uiClick();
    const next = CHARACTERS[(myCharIdx + delta + CHARACTERS.length) % CHARACTERS.length]!;
    onSelectCharacter(next.id);
  };

  return (
    <div className="page-shell bg-lobby">
      <div className="screen-frame">
        <header className="top-bar">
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
            <h2 className="pixel-title" style={{ margin: 0, fontSize: "0.86rem", color: "var(--gold)" }}>
              LOBİ #{roomId}
            </h2>
            <div style={{ fontSize: "0.72rem", color: "var(--muted)", marginTop: 3 }}>
              {room ? `${room.players.length}/4 OYUNCU` : "BAĞLANIYOR..."}
            </div>
          </div>
          <div style={{ width: 68 }} />
        </header>

        {error && (
          <div className="card compact-card" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        <main className="room-body">
          {/* 4 Compact Slots */}
          <div className="room-slots-grid">
            {[0, 1, 2, 3].map((slotIdx) => {
              const slot = room?.players[slotIdx];
              if (!slot) {
                const isBotPreview = Boolean(room?.fillBots);
                return (
                  <div key={slotIdx} className="room-slot empty">
                    {isBotPreview ? "BOT SLOTU" : "BOŞ"}
                  </div>
                );
              }
              const meta = getCharacterMeta(slot.characterId);
              return (
                <div
                  key={slot.playerId}
                  className="room-slot"
                  style={{ borderColor: slot.playerId === playerId ? slot.ringColor : "var(--border)" }}
                >
                  <SpritePreview characterId={slot.characterId} mode="idle" size={48} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: "0.78rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {slot.name}
                    </div>
                    <div style={{ fontSize: "0.66rem", color: meta.accent }}>
                      {meta.name} {slot.isHost ? "★" : ""}
                    </div>
                  </div>
                  <span className={`badge ${slot.ready ? "waiting" : "playing"}`} style={{ fontSize: "0.6rem" }}>
                    {slot.isHost ? "KURUCU" : slot.ready ? "HAZIR" : "..."}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Hero Carousel + Stats */}
          <div className="room-hero-panel">
            <button type="button" className="carousel-arrow sm" onClick={() => cycleMyHero(-1)}>
              ◀
            </button>
            <div className="room-hero-info">
              <SpritePreview characterId={myHero.id} mode="walk" size={112} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="pixel-title" style={{ fontSize: "0.82rem", color: myHero.accent }}>
                  {myHero.name.toUpperCase()}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--gold)", marginTop: 2 }}>{myHero.stats.traitName}</div>
                <div style={{ fontSize: "0.68rem", color: "var(--muted)", marginTop: 4 }}>
                  CAN {myHero.stats.hp} • HIZ {1 + myHero.stats.speedTier} • BOMBA {myHero.stats.maxBombs} • MENZİL {myHero.stats.fireRange}
                </div>
              </div>
            </div>
            <button type="button" className="carousel-arrow sm" onClick={() => cycleMyHero(1)}>
              ▶
            </button>
          </div>

          {/* Map & Bot Controls */}
          <div className="room-settings-bar">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <MapPreviewCanvas mapId={currentMapId} atlas={atlas} className="room-map-thumb pixelated" />
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.8rem", color: "var(--gold)" }}>{currentMap.name}</div>
                <div style={{ fontSize: "0.68rem", color: "var(--muted)" }}>{currentMap.subtitle}</div>
              </div>
              {isHost && (
                <button
                  type="button"
                  className="pill"
                  onClick={() => {
                    sound.uiClick();
                    onSetMap(MAPS[(currentMapIdx + 1) % MAPS.length]!);
                  }}
                >
                  DEĞİŞTİR
                </button>
              )}
            </div>

            {isHost && room && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`pill ${room.fillBots ? "active" : ""}`}
                  onClick={() => {
                    sound.uiClick();
                    onSetFillBots(!room.fillBots, room.botDifficulty);
                  }}
                >
                  BOT: {room.fillBots ? "AÇIK" : "KAPALI"}
                </button>
                {room.fillBots && (
                  <button
                    type="button"
                    className="pill active"
                    onClick={() => {
                      sound.uiClick();
                      const nextDiff: BotDifficulty =
                        room.botDifficulty === "easy" ? "medium" : room.botDifficulty === "medium" ? "hard" : "easy";
                      onSetFillBots(true, nextDiff);
                    }}
                  >
                    {room.botDifficulty === "easy" ? "KOLAY" : room.botDifficulty === "medium" ? "ORTA" : "ZOR"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Primary Action */}
          <div className="wizard-footer">
            {isHost ? (
              <button
                className="btn btn-primary btn-xl"
                disabled={!canStart}
                onClick={() => {
                  sound.uiClick();
                  onStartMatch();
                }}
              >
                {canStart
                  ? "OYUNU BAŞLAT!"
                  : totalParticipants < 2
                    ? "EN AZ 2 OYUNCU / BOT AÇ"
                    : "HAZIR BEKLENİYOR"}
              </button>
            ) : (
              <button
                className={`btn btn-xl ${me?.ready ? "btn-ghost" : "btn-emerald"}`}
                onClick={() => {
                  sound.uiClick();
                  onSetReady(!me?.ready);
                }}
              >
                {me?.ready ? "HAZIR İPTAL" : "HAZIRIM!"}
              </button>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
