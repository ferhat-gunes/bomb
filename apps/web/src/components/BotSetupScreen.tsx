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

const MAPS: MapId[] = ["classic", "castle", "volcanic"];

export function BotSetupScreen({ username, onBack, onStart }: BotSetupScreenProps) {
  const [step, setStep] = useState<"hero" | "arena">("hero");
  const [charIdx, setCharIdx] = useState(0);
  const [mapIdx, setMapIdx] = useState(0);
  const [botCount, setBotCount] = useState<number>(3);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("medium");

  const hero = CHARACTERS[charIdx]!;
  const mapId = MAPS[mapIdx]!;
  const mapCfg = MAP_CONFIGS[mapId];

  const cycleHero = (delta: number) => {
    sound.uiClick();
    setCharIdx((i) => (i + delta + CHARACTERS.length) % CHARACTERS.length);
  };

  const cycleMap = (delta: number) => {
    sound.uiClick();
    setMapIdx((i) => (i + delta + MAPS.length) % MAPS.length);
  };

  const start = () => {
    sound.uiClick();
    onStart({
      playerName: username,
      characterId: hero.id,
      mapId,
      botCount,
      botDifficulty,
    });
  };

  return (
    <div className="page-shell bg-select">
      <div className="screen-frame">
        <header className="top-bar">
          <button
            className="btn btn-ghost"
            onClick={() => {
              sound.uiClick();
              if (step === "arena") setStep("hero");
              else onBack();
            }}
          >
            ← {step === "arena" ? "KAHRAMAN" : "GERİ"}
          </button>
          <div className="pixel-title" style={{ fontSize: "0.8rem", color: "var(--gold)" }}>
            {step === "hero" ? "1/2 KAHRAMAN SEÇ" : "2/2 ARENA & BOTLAR"}
          </div>
          <div style={{ width: 72 }} />
        </header>

        {step === "hero" ? (
          <main className="wizard-body">
            <div className="carousel-stage">
              <button type="button" className="carousel-arrow" aria-label="Önceki Kahraman" onClick={() => cycleHero(-1)}>
                ◀
              </button>

              <div className="hero-showcase">
                <div className="hero-pedestal">
                  <SpritePreview characterId={hero.id} mode="walk" size={192} />
                </div>
                <div className="pixel-title" style={{ fontSize: "1.15rem", color: hero.accent }}>
                  {hero.name.toUpperCase()}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>{hero.title}</div>
                <div className="trait-badge">{hero.stats.traitName}</div>

                <div className="stat-bars">
                  <StatBar label="CAN" value={hero.stats.hp} max={5} color="#ef4444" />
                  <StatBar label="HIZ" value={1 + hero.stats.speedTier} max={4} color="#38bdf8" />
                  <StatBar label="BOMBA" value={hero.stats.maxBombs} max={3} color="#f97316" />
                  <StatBar label="MENZİL" value={hero.stats.fireRange} max={4} color="#fde047" />
                </div>
                {(hero.stats.hasKick || hero.stats.hasShield) && (
                  <div className="perk-row">
                    {hero.stats.hasKick && <span className="perk-pill">TEKME</span>}
                    {hero.stats.hasShield && <span className="perk-pill">KALKAN</span>}
                  </div>
                )}
              </div>

              <button type="button" className="carousel-arrow" aria-label="Sonraki Kahraman" onClick={() => cycleHero(1)}>
                ▶
              </button>
            </div>

            <div className="wizard-footer">
              <div className="dot-strip">
                {CHARACTERS.map((c, idx) => (
                  <span
                    key={c.id}
                    className={`dot-pip ${idx === charIdx ? "active" : ""}`}
                    onClick={() => {
                      sound.uiClick();
                      setCharIdx(idx);
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-xl"
                onClick={() => {
                  sound.uiClick();
                  setStep("arena");
                }}
              >
                DEVAM →
              </button>
            </div>
          </main>
        ) : (
          <main className="wizard-body">
            <div className="carousel-stage">
              <button type="button" className="carousel-arrow" aria-label="Önceki Harita" onClick={() => cycleMap(-1)}>
                ◀
              </button>

              <div className="map-showcase">
                <img src={`/assets/ui/map_${mapId}.png`} alt={mapCfg.name} className="map-preview-img pixelated" />
                <div className="pixel-title" style={{ fontSize: "1rem", color: "var(--gold)" }}>
                  {mapCfg.name.toUpperCase()}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{mapCfg.subtitle}</div>
              </div>

              <button type="button" className="carousel-arrow" aria-label="Sonraki Harita" onClick={() => cycleMap(1)}>
                ▶
              </button>
            </div>

            <div className="bot-options-card">
              <div className="opt-group">
                <span className="opt-label">BOT</span>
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
                      {n}
                    </button>
                  ))}
                </div>
              </div>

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
                      className={`pill ${botDifficulty === val ? "active" : ""}`}
                      onClick={() => {
                        sound.uiClick();
                        setBotDifficulty(val);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="wizard-footer">
              <button type="button" className="btn btn-primary btn-xl" onClick={start}>
                BAŞLA!
              </button>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}

function StatBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div className="stat-bar-row">
      <span className="stat-label">{label}</span>
      <div className="stat-pips">
        {Array.from({ length: max }).map((_, i) => (
          <span
            key={i}
            className="stat-pip"
            style={{ background: i < value ? color : "rgba(255,255,255,0.12)" }}
          />
        ))}
      </div>
    </div>
  );
}
