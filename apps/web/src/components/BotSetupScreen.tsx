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
  const [charIdx, setCharIdx] = useState(() => {
    try {
      const saved = localStorage.getItem("bomb_char_id");
      const idx = saved ? CHARACTERS.findIndex((c) => c.id === saved) : 0;
      return idx >= 0 ? idx : 0;
    } catch {
      return 0;
    }
  });
  const [mapIdx, setMapIdx] = useState(() => {
    try {
      const saved = localStorage.getItem("bomb_map_id") as MapId | null;
      const idx = saved ? MAPS.indexOf(saved) : 0;
      return idx >= 0 ? idx : 0;
    } catch {
      return 0;
    }
  });
  const [botCount, setBotCount] = useState<number>(3);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("medium");

  const hero = CHARACTERS[charIdx]!;
  const mapId = MAPS[mapIdx]!;
  const mapCfg = MAP_CONFIGS[mapId];
  const shortTrait = hero.stats.traitName.split(" (")[0]!;

  const cycleHero = (delta: number) => {
    sound.uiClick();
    setCharIdx((i) => {
      const next = (i + delta + CHARACTERS.length) % CHARACTERS.length;
      try {
        localStorage.setItem("bomb_char_id", CHARACTERS[next]!.id);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const cycleMap = (delta: number) => {
    sound.uiClick();
    setMapIdx((i) => {
      const next = (i + delta + MAPS.length) % MAPS.length;
      try {
        localStorage.setItem("bomb_map_id", MAPS[next]!);
      } catch {
        // ignore
      }
      return next;
    });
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
                  <SpritePreview characterId={hero.id} mode="walk" size={320} />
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
                <StatBoxChip icon="heart" value={hero.stats.hp} max={5} color="#ef4444" title="Can" />
                <StatBoxChip icon="speed" value={1 + hero.stats.speedTier} max={4} color="#38bdf8" title="Hız" />
                <StatBoxChip icon="bomb" value={hero.stats.maxBombs} max={3} color="#f97316" title="Bomba" />
                <StatBoxChip icon="fire" value={hero.stats.fireRange} max={4} color="#fde047" title="Menzil" />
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

function PixelHeartIcon() {
  return (
    <svg className="stat-pu-icon" viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="2" y="2" width="3" height="2" fill="#ef4444" />
      <rect x="7" y="2" width="3" height="2" fill="#ef4444" />
      <rect x="1" y="3" width="10" height="3" fill="#ef4444" />
      <rect x="2" y="6" width="8" height="2" fill="#dc2626" />
      <rect x="3" y="8" width="6" height="1" fill="#dc2626" />
      <rect x="5" y="9" width="2" height="2" fill="#b91c1c" />
      <rect x="2" y="3" width="1" height="1" fill="#fca5a5" />
    </svg>
  );
}

function StatBoxChip({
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
    <div className="stat-box-chip" title={title}>
      <div className="stat-icon-frame">
        {icon === "heart" ? (
          <PixelHeartIcon />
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
      </div>
      <div className="pip-boxes">
        {Array.from({ length: max }).map((_, i) => (
          <span
            key={i}
            className={`pip-box ${i < value ? "filled" : ""}`}
            style={i < value ? { backgroundColor: color } : undefined}
          />
        ))}
      </div>
    </div>
  );
}

function PerkIconBadge({ col, label }: { col: number; label: string }) {
  return (
    <div className="stat-box-chip perk">
      <div className="stat-icon-frame">
        <span
          className="pixelated stat-pu-icon"
          style={{
            backgroundImage: "url(/assets/props/powerups.png)",
            backgroundSize: "500% 100%",
            backgroundPosition: `${col * 25}% 0%`,
          }}
        />
      </div>
      <span style={{ fontSize: "0.68rem", color: "var(--gold)", fontWeight: 700 }}>{label}</span>
    </div>
  );
}
