import { useEffect, useState } from "react";
import { LobbyRoomSummary, LobbyToClientMsg, MAP_CONFIGS } from "@bomb/shared";
import { sound } from "../game/sound.js";

interface OnlineLobbyListScreenProps {
  username: string;
  onBack: () => void;
  onEnterRoom: (roomId: string) => void;
}

export function OnlineLobbyListScreen({ username, onBack, onEnterRoom }: OnlineLobbyListScreenProps) {
  const [rooms, setRooms] = useState<LobbyRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    fetch("/api/rooms")
      .then((r) => r.json() as Promise<{ rooms: LobbyRoomSummary[] }>)
      .then((d) => {
        if (!closed && Array.isArray(d.rooms)) {
          setRooms(d.rooms);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!closed) setLoading(false);
      });

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws/lobby`);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as LobbyToClientMsg;
          if (msg.type === "rooms") {
            setRooms(msg.rooms);
            setLoading(false);
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        if (!closed) {
          retryTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);

  const handleCreate = async () => {
    sound.uiClick();
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      if (!res.ok) throw new Error("Lobi oluşturulamadı.");
      const data = (await res.json()) as { roomId: string };
      onEnterRoom(data.roomId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bağlantı hatası.");
      setCreating(false);
    }
  };

  return (
    <div className="page-shell bg-lobby">
      <div className="screen-frame">
        <header className="top-bar">
          <button
            className="btn btn-ghost"
            onClick={() => {
              sound.uiClick();
              onBack();
            }}
          >
            ← GERİ
          </button>
          <div style={{ textAlign: "center" }}>
            <h2 className="pixel-title" style={{ margin: 0, fontSize: "0.88rem", color: "var(--gold)" }}>
              ONLINE LOBİLER
            </h2>
            <div style={{ fontSize: "0.74rem", color: "var(--muted)", marginTop: 3 }}>{username}</div>
          </div>
          <button className="btn btn-primary" disabled={creating} onClick={handleCreate}>
            {creating ? "..." : "+ LOBİ KUR"}
          </button>
        </header>

        {error && (
          <div className="card compact-card" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        <main className="lobby-list-body">
          {loading ? (
            <div className="card compact-card" style={{ textAlign: "center", color: "var(--muted)" }}>
              Lobiler yükleniyor...
            </div>
          ) : rooms.length === 0 ? (
            <div className="card compact-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 14, alignItems: "center" }}>
              <div className="pixel-title" style={{ fontSize: "0.85rem", color: "var(--gold)" }}>
                AÇIK LOBİ YOK
              </div>
              <button className="btn btn-primary btn-xl" disabled={creating} onClick={handleCreate}>
                + YENİ LOBİ KUR
              </button>
            </div>
          ) : (
            <div className="lobby-list-grid">
              {rooms.map((r) => {
                const mapName = MAP_CONFIGS[r.mapId]?.name ?? r.mapId;
                const full = r.playerCount >= r.maxPlayers;
                const playing = r.status === "playing";
                return (
                  <div key={r.roomId} className="lobby-row">
                    <div>
                      <div style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                        {r.hostName} <span style={{ color: "var(--muted)", fontSize: "0.76rem" }}>#{r.roomId}</span>
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "var(--muted)", marginTop: 3 }}>
                        {mapName} • {r.playerCount}/{r.maxPlayers}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={`badge ${playing ? "playing" : "waiting"}`}>
                        {playing ? "OYUNDA" : "BEKLİYOR"}
                      </span>
                      <button
                        className="btn btn-cyan"
                        disabled={full || playing}
                        onClick={() => {
                          sound.uiClick();
                          onEnterRoom(r.roomId);
                        }}
                      >
                        {full ? "DOLU" : playing ? "OYUNDA" : "KATIL"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
