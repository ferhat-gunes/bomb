import { useState } from "react";
import { sound } from "../game/sound.js";
import { SpritePreview } from "./SpritePreview.js";

interface HomeScreenProps {
  username: string;
  onSaveUsername: (name: string) => void;
  onSelectBotMode: () => void;
  onSelectOnlineMode: () => void;
  installPromptAvailable: boolean;
  onInstallApp: () => void;
}

const PARADE_CHARS = ["blaze", "frost", "terra", "volt", "nova"];

export function HomeScreen({
  username,
  onSaveUsername,
  onSelectBotMode,
  onSelectOnlineMode,
  installPromptAvailable,
  onInstallApp,
}: HomeScreenProps) {
  const [editing, setEditing] = useState(!username);
  const [draft, setDraft] = useState(username);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim().slice(0, 16);
    if (!cleaned) return;
    sound.uiClick();
    onSaveUsername(cleaned);
    setEditing(false);
  };

  return (
    <div className="page-shell">
      <div className="container">
        <header className="brand-header">
          <div className="brand-title">
            <img src="/assets/icons/icon-192.png" alt="BOMB" className="brand-logo pixelated" />
            <h1>BOMB</h1>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {installPromptAvailable && (
              <button className="btn btn-cyan" onClick={onInstallApp}>
                YÜKLE
              </button>
            )}
            {username && !editing && (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  sound.uiClick();
                  setDraft(username);
                  setEditing(true);
                }}
              >
                <span style={{ color: "var(--gold)" }}>{username}</span> ✎
              </button>
            )}
          </div>
        </header>

        <div className="parade-strip">
          {PARADE_CHARS.map((cid) => (
            <SpritePreview key={cid} characterId={cid} mode="walk" size={56} />
          ))}
        </div>

        {editing ? (
          <form className="card" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="pixel-title" style={{ fontSize: "0.85rem", color: "var(--gold)" }}>
              OYUNCU ADI
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input
                className="input"
                style={{ flex: "1 1 220px" }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="İsim yaz..."
                maxLength={16}
                autoFocus
              />
              <button className="btn btn-primary" type="submit" disabled={!draft.trim()}>
                GİR
              </button>
            </div>
          </form>
        ) : (
          <div className="mode-grid">
            <div className="mode-card">
              <h2>BOTA KARŞI</h2>
              <button
                className="btn btn-primary"
                onClick={() => {
                  sound.uiClick();
                  onSelectBotMode();
                }}
              >
                OYNA →
              </button>
            </div>

            <div className="mode-card">
              <h2>ONLINE ARENA</h2>
              <button
                className="btn btn-cyan"
                onClick={() => {
                  sound.uiClick();
                  onSelectOnlineMode();
                }}
              >
                LOBİLER →
              </button>
            </div>
          </div>
        )}

        <div
          className="card"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 14,
            justifyContent: "space-between",
            fontSize: "0.78rem",
            color: "var(--muted)",
            padding: "10px 14px",
          }}
        >
          <span>[WASD / OK] HAREKET</span>
          <span>[SPACE / 2×TIK] BOMBA</span>
        </div>
      </div>
    </div>
  );
}
