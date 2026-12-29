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
    <div className="page-shell">
      <div className="container">
        <header className="brand-header">
          <div className="brand-title">
            <img src="/assets/icons/icon-192.png" alt="BOMB" className="brand-logo pixelated" />
            <div>
              <h1>BOMB</h1>
              <div className="brand-sub">60 FPS Çok Oyunculu Piksel Bomberman</div>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {installPromptAvailable && (
              <button className="btn btn-cyan" onClick={onInstallApp}>
                Ana Ekrana Ekle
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
                Oyuncu: <strong style={{ color: "#fde047" }}>{username}</strong> ✎
              </button>
            )}
          </div>
        </header>

        {editing ? (
          <form className="card" onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Kullanıcı Adını Seç</h2>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.9rem" }}>
              Kayıt veya şifre gerekmez. İsmin tarayıcında saklanır ve dilediğinde tek tıkla değiştirebilirsin.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <input
                className="input"
                style={{ flex: "1 1 220px" }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Örn: AtesKral"
                maxLength={16}
                autoFocus
              />
              <button className="btn btn-primary" type="submit" disabled={!draft.trim()}>
                Devam Et
              </button>
            </div>
          </form>
        ) : (
          <div className="mode-grid">
            <div className="mode-card">
              <div>
                <h2>Bota Karşı Oyna</h2>
                <p>
                  1–3 akıllı botla (Kolay / Orta / Zor) seçtiğin haritada hemen kapış. İnternetsiz (offline) bile
                  çalışır!
                </p>
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  sound.uiClick();
                  onSelectBotMode();
                }}
              >
                Hemen Başla →
              </button>
            </div>

            <div className="mode-card">
              <div>
                <h2>Online Oyna</h2>
                <p>
                  Canlı lobi listesinden bir odaya tek tıkla katıl veya kendi lobini kur. Arkadaş ekleme gerekmez!
                </p>
              </div>
              <button
                className="btn btn-cyan"
                onClick={() => {
                  sound.uiClick();
                  onSelectOnlineMode();
                }}
              >
                Lobileri Gör →
              </button>
            </div>
          </div>
        )}

        <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: "0.85rem", color: "var(--muted)" }}>
          <span>
            <strong style={{ color: "var(--text)" }}>Masaüstü:</strong> Ok tuşları / WASD ile hareket • Space ile bomba
          </span>
          <span>
            <strong style={{ color: "var(--text)" }}>Mobil:</strong> Ekranda kaydırarak hareket • Alt orta buton ile bomba
          </span>
        </div>
      </div>
    </div>
  );
}
