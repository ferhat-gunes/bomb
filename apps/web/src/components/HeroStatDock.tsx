import { CharacterMeta } from "@bomb/shared";

export function HeroStatDock({ hero }: { hero: CharacterMeta }) {
  return (
    <div className="hero-stats-dock">
      <StatBoxChip icon="heart" value={hero.stats.hp} max={5} color="#ef4444" title="Can" />
      <StatBoxChip icon="speed" value={1 + hero.stats.speedTier} max={4} color="#38bdf8" title="Hız" />
      <StatBoxChip icon="bomb" value={hero.stats.maxBombs} max={3} color="#f97316" title="Bomba" />
      <StatBoxChip icon="fire" value={hero.stats.fireRange} max={4} color="#fde047" title="Menzil" />
      {hero.stats.hasKick && <PerkIconBadge col={3} label="TEKME" />}
      {hero.stats.hasShield && <PerkIconBadge col={4} label="KALKAN" />}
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
