import { useState } from "react";
import { BotDifficulty, CHARACTERS, MAP_CONFIGS, MapId, RoomState, getCharacterMeta } from "@bomb/shared";
import { AssetAtlas } from "../game/assets.js";
import { sound } from "../game/sound.js";
import { HeroStatDock } from "./HeroStatDock.js";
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
  const [tab, setTab] = useState<"hero" | "arena">("hero");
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
  const shortTrait = myHero.stats.traitName.split(" (")[0]!;
  const currentMapIdx = Math.max(0, MAPS.indexOf(room?.mapId ?? "classic"));
  const currentMapId = MAPS[currentMapIdx]!;
  const currentMap = MAP_CONFIGS[currentMapId];

  const cycleMyHero = (delta: number) => {
    sound.uiClick();
    const next = CHARACTERS[(myCharIdx + delta + CHARACTERS.length) % CHARACTERS.length]!;
    onSelectCharacter(next.id);
  };

  const cycleMap = (delta: number) => {
    if (!isHost) return;
    sound.uiClick();
    onSetMap(MAPS[(currentMapIdx + delta + MAPS.length) % MAPS.length]!);
  };

  return (
    <div className="page-shell bg-select">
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
            <div className="pixel-title" style={{ fontSize: "0.78rem", color: "var(--gold)" }}>
              LOBİ #{roomId} • {room ? `${room.players.length}/4 OYUNCU` : "..."}
            </div>
          </div>
          <div className="room-tabs">
            <button
              type="button"
              className={`room-tab-btn ${tab === "hero" ? "active" : ""}`}
              onClick={() => {
                sound.uiClick();
                setTab("hero");
              }}
            >
              KAHRAMAN
            </button>
            <button
              type="button"
              className={`room-tab-btn ${tab === "arena" ? "active" : ""}`}
              onClick={() => {
                sound.uiClick();
                setTab("arena");
              }}
            >
              ARENA
            </button>
          </div>
        </header>

        {error && (
          <div className="card compact-card" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        {/* Always-visible compact 4-player status strip */}
        <div className="room-players-bar">
          {[0, 1, 2, 3].map((slotIdx) => {
            const slot = room?.players[slotIdx];
            if (!slot) {
              return (
                <div key={slotIdx} className="room-player-pill empty">
                  {room?.fillBots ? "🤖 BOT" : "BOŞ"}
                </div>
              );
            }
            const meta = getCharacterMeta(slot.characterId);
            return (
              <div
                key={slot.playerId}
                className="room-player-pill"
                style={{ borderColor: slot.playerId === playerId ? slot.ringColor : "var(--border)" }}
              >
                <SpritePreview characterId={slot.characterId} mode="idle" size={30} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: "0.68rem",
                      color: meta.accent,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {slot.name}
                  </div>
                </div>
                <span className={`badge ${slot.ready ? "waiting" : "playing"}`} style={{ fontSize: "0.55rem", padding: "2px 5px" }}>
                  {slot.isHost ? "★" : slot.ready ? "HAZIR" : "..."}
                </span>
              </div>
            );
          })}
        </div>

        {tab === "hero" ? (
          <main className="wizard-body">
            <div className="carousel-stage">
              <button type="button" className="carousel-arrow" aria-label="Önceki Kahraman" onClick={() => cycleMyHero(-1)}>
                ◀
              </button>

              <div className="hero-showcase">
                <div className="hero-pedestal room">
                  <SpritePreview characterId={myHero.id} mode="walk" size={256} />
                </div>
                <div className="pixel-title hero-name-glow" style={{ color: myHero.accent }}>
                  {myHero.name.toUpperCase()}
                </div>
                <div className="trait-badge">{shortTrait}</div>
              </div>

              <button type="button" className="carousel-arrow" aria-label="Sonraki Kahraman" onClick={() => cycleMyHero(1)}>
                ▶
              </button>
            </div>

            <div className="wizard-footer" style={{ width: "100%" }}>
              <HeroStatDock hero={myHero} />
              <div className="dot-strip">
                {CHARACTERS.map((c) => (
                  <span
                    key={c.id}
                    className={`dot-pip ${c.id === myHero.id ? "active" : ""}`}
                    onClick={() => {
                      sound.uiClick();
                      onSelectCharacter(c.id);
                    }}
                  />
                ))}
              </div>
            </div>
          </main>
        ) : (
          <main className="wizard-body">
            <div className="carousel-stage">
              {isHost ? (
                <button type="button" className="carousel-arrow" aria-label="Önceki Harita" onClick={() => cycleMap(-1)}>
                  ◀
                </button>
              ) : (
                <div style={{ width: 48 }} />
              )}

              <div className="map-showcase">
                <MapPreviewCanvas mapId={currentMapId} atlas={atlas} className="map-preview-canvas pixelated" />
                <div className="pixel-title" style={{ fontSize: "0.95rem", color: "var(--gold)" }}>
                  {currentMap.name.toUpperCase()}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>{currentMap.subtitle}</div>
              </div>

              {isHost ? (
                <button type="button" className="carousel-arrow" aria-label="Sonraki Harita" onClick={() => cycleMap(1)}>
                  ▶
                </button>
              ) : (
                <div style={{ width: 48 }} />
              )}
            </div>

            <div className="bot-options-card">
              {isHost && room ? (
                <>
                  <div className="opt-group">
                    <span className="opt-label">BOT</span>
                    <div className="pill-row">
                      <button
                        type="button"
                        className={`pill ${room.fillBots ? "active" : ""}`}
                        onClick={() => {
                          sound.uiClick();
                          onSetFillBots(!room.fillBots, room.botDifficulty);
                        }}
                      >
                        {room.fillBots ? "AÇIK" : "KAPALI"}
                      </button>
                    </div>
                  </div>
                  {room.fillBots && (
                    <div className="opt-group">
                      <span className="opt-label">ZORLUK</span>
                      <div className="pill-row">
                        {(
                          [
                            ["easy", "KOLAY"],
                            ["medium", "ORTA"],
                            ["hard", "ZOR"],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            className={`pill ${room.botDifficulty === val ? "active" : ""}`}
                            onClick={() => {
                              sound.uiClick();
                              onSetFillBots(true, val);
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div style={{ width: "100%", textAlign: "center", fontSize: "0.75rem", color: "var(--muted)" }}>
                  BOT: {room?.fillBots ? `AÇIK (${room.botDifficulty.toUpperCase()})` : "KAPALI"}
                </div>
              )}
            </div>
          </main>
        )}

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
      </div>
    </div>
  );
}
