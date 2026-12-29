import { useState } from "react";
import { BotDifficulty, CHARACTERS, MAP_CONFIGS, MapId } from "@bomb/shared";
import { LocalMatchConfig } from "../game/localRunner.js";
import { sound } from "../game/sound.js";
import { SpritePreview } from "./SpritePreview.js";

interface BotSetupScreenProps {
  username: string;
  onBack: () => void;
  onStart: (cfg: LocalMatchConfig) => void;
}

export function BotSetupScreen({ username, onBack, onStart }: BotSetupScreenProps) {
  const [mapId, setMapId] = useState<MapId>("classic");
  const [characterId, setCharacterId] = useState<string>("blaze");
  const [botCount, setBotCount] = useState<number>(3);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("medium");

  const start = () => {
    sound.uiClick();
    onStart({
      playerName: username,
      characterId,
      mapId,
      botCount,
      botDifficulty,
    });
  };

  return (
    <div className="page-shell">
      <div className="container">
        <div className="brand-header">
          <button
            className="btn btn-ghost"
            onClick={() => {
              sound.uiClick();
              onBack();
            }}
          >
            ← GERİ
          </button>
          <h2 className="pixel-title" style={{ margin: 0, fontSize: "0.95rem", color: "var(--gold)" }}>
            BOTA KARŞI
          </h2>
          <div style={{ width: 80 }} />
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>1. Harita Seç</h3>
          <div className="map-grid">
            {(["classic", "castle", "volcanic"] as MapId[]).map((id) => {
              const m = MAP_CONFIGS[id];
              return (
                <button
                  key={id}
                  type="button"
                  className={`map-card ${mapId === id ? "selected" : ""}`}
                  onClick={() => {
                    sound.uiClick();
                    setMapId(id);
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
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0, fontSize: "1rem" }}>2. Karakterini Seç</h3>
          <div className="char-grid">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`char-card ${characterId === c.id ? "selected" : ""}`}
                onClick={() => {
                  sound.uiClick();
                  setCharacterId(c.id);
                }}
              >
                <SpritePreview characterId={c.id} mode={characterId === c.id ? "walk" : "idle"} size={56} />
                <span className="char-name" style={{ color: c.accent }}>
                  {c.name}
                </span>
                <span className="char-title">{c.title}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>Bot Sayısı</span>
            <div className="pill-row">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`pill ${botCount === n ? "active" : ""}`}
                  onClick={() => {
                    sound.uiClick();
                    setBotCount(n);
                  }}
                >
                  {n} Bot
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>Zorluk Seviyesi</span>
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
                  className={`pill ${botDifficulty === d.id ? "active" : ""}`}
                  onClick={() => {
                    sound.uiClick();
                    setBotDifficulty(d.id);
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <button className="btn btn-primary" style={{ minWidth: 180, padding: "14px 24px" }} onClick={start}>
            BAŞLA!
          </button>
        </div>
      </div>
    </div>
  );
}
