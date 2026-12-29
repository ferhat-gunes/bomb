import { useState } from "react";
import { BotDifficulty, CHARACTERS, MAP_CONFIGS, MapId } from "@bomb/shared";
import { AssetAtlas } from "../game/assets.js";
import { LocalMatchConfig } from "../game/localRunner.js";
import { sound } from "../game/sound.js";
import { MapPreviewCanvas } from "./MapPreviewCanvas.js";
import { SpritePreview } from "./SpritePreview.js";

interface BotSetupScreenProps {
  username: string;
  atlas: AssetAtlas;
  onBack: () => void;
  onStart: (cfg: LocalMatchConfig) => void;
}

const MAPS: MapId[] = ["classic", "castle", "volcanic"];

export function BotSetupScreen({ username, atlas, onBack, onStart }: BotSetupScreenProps) {
  const [step, setStep] = useState<"hero" | "arena">("hero");
  const [charIdx, setCharIdx] = useState(0);
  const [mapIdx, setMapIdx] = useState(0);
  const [botCount, setBotCount] = useState<number>(3);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("medium");

  const hero = CHARACTERS[charIdx]!;
  const mapId = MAPS[mapIdx]!;
  const mapCfg = MAP_CONFIGS[mapId];
  const shortTrait = hero.stats.traitName.split(" (")[0]!;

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
                  <SpritePreview characterId={hero.id} mode="walk" size={256} />
                </div>
                <div className="pixel-title hero-name-glow" style={{ color: hero.accent }}>
                  {hero.name.toUpperCase()}
                </div>
                <div className="trait-badge">{shortTrait}</div>
              </div>

              <button type="button" className="carousel-arrow" aria-label="Sonraki Kahraman" onClick={() => cycleHero(1)}>
                ▶
              </button>
            </div>

            <div className="wizard-footer" style={{ width: "100%" }}>
              <div className="hero-stats-dock">
                <StatStarChip icon="heart" value={hero.stats.hp} max={5} color="#ef4444" title="Can" />
                <StatStarChip icon="speed" value={1 + hero.stats.speedTier} max={4} color="#38bdf8" title="Hız" />
                <StatStarChip icon="bomb" value={hero.stats.maxBombs} max={3} color="#f97316" title="Bomba" />
                <StatStarChip icon="fire" value={hero.stats.fireRange} max={4} color="#fde047" title="Menzil" />
                {hero.stats.hasKick && <PerkIconBadge col={3} label="TEKME" />}
                {hero.stats.hasShield && <PerkIconBadge col={4} label="KALKAN" />}
              </div>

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
                <MapPreviewCanvas mapId={mapId} atlas={atlas} className="map-preview-canvas pixelated" />
                <div className="pixel-title" style={{ fontSize: "0.95rem", color: "var(--gold)" }}>
                  {mapCfg.name.toUpperCase()}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--muted)" }}>{mapCfg.subtitle}</div>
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

function StatStarChip({
  icon,
  value,
  max,
  color,
  title,
}: {
  icon: "heart" | "bomb" | "fire" | "speed";
  value: number;
  max: number;
  color: string;
  title: string;
}) {
  const puPos = icon === "bomb" ? "0% 0%" : icon === "fire" ? "25% 0%" : "50% 0%";
  return (
    <div className="stat-star-chip" title={title}>
      {icon === "heart" ? (
        <span className="stat-heart-icon" aria-hidden="true">
          ♥
        </span>
      ) : (
        <span
          className="pixelated stat-pu-icon"
          style={{
            backgroundImage: "url(/assets/props/powerups.png)",
            backgroundSize: "500% 100%",
            backgroundPosition: puPos,
          }}
        />
      )}
      <div className="star-pips">
        {Array.from({ length: max }).map((_, i) => (
          <span
            key={i}
            className={`star-pip ${i < value ? "filled" : ""}`}
            style={{ color: i < value ? color : "rgba(148,163,184,0.3)" }}
          >
            ★
          </span>
        ))}
      </div>
    </div>
  );
}

function PerkIconBadge({ col, label }: { col: number; label: string }) {
  return (
    <div className="stat-star-chip perk">
      <span
        className="pixelated stat-pu-icon"
        style={{
          backgroundImage: "url(/assets/props/powerups.png)",
          backgroundSize: "500% 100%",
          backgroundPosition: `${col * 25}% 0%`,
        }}
      />
      <span style={{ fontSize: "0.64rem", color: "var(--gold)", fontWeight: 700 }}>{label}</span>
    </div>
  );
}
