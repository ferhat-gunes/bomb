import { useState } from "react";
import { sound } from "../game/sound.js";

interface HomeScreenProps {
  username: string;
  onSaveUsername: (name: string) => void;
  onSelectBotMode: () => void;
  onSelectOnlineMode: () => void;
  installPromptAvailable: boolean;
  onInstallApp: () => void;
}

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
    <div className="page-shell bg-title">
      <div className="screen-frame">
        <header className="top-bar">
          <div>
            {installPromptAvailable && (
              <button className="btn btn-cyan" onClick={onInstallApp}>
                YÜKLE
              </button>
            )}
          </div>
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
        </header>

        <main className="home-center">
          <img src="/assets/ui/ui_logo.png" alt="BOMB" className="hero-logo pixelated" />

          {editing ? (
            <form className="card compact-card" onSubmit={handleSave}>
              <div className="pixel-title" style={{ fontSize: "0.82rem", color: "var(--gold)" }}>
                OYUNCU ADI
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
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
            <div className="home-actions">
              <button
                className="btn btn-primary btn-xl"
                onClick={() => {
                  sound.uiClick();
                  onSelectBotMode();
                }}
              >
                BOTA KARŞI
              </button>
              <button
                className="btn btn-cyan btn-xl"
                onClick={() => {
                  sound.uiClick();
                  onSelectOnlineMode();
                }}
              >
                ONLINE
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
