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
            ← Ana Menü
          </button>
          <div style={{ textAlign: "center" }}>
            <h2 style={{ margin: 0 }}>Canlı Online Lobiler</h2>
            <div style={{ fontSize: "0.8rem", color: "var(--muted)" }}>Oyuncu: {username}</div>
          </div>
          <button className="btn btn-primary" disabled={creating} onClick={handleCreate}>
            {creating ? "Açılıyor..." : "+ Lobi Oluştur"}
          </button>
        </div>

        {error && (
          <div className="card" style={{ borderColor: "var(--danger)", color: "#fca5a5" }}>
            {error}
          </div>
        )}

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {loading ? (
            <p style={{ margin: 0, color: "var(--muted)" }}>Lobiler yükleniyor...</p>
          ) : rooms.length === 0 ? (
            <div style={{ textAlign: "center", padding: "24px 12px" }}>
              <p style={{ margin: "0 0 12px", color: "var(--muted)" }}>
                Şu an açık lobi yok. İlk lobiyi sen kur, diğer oyuncular anında görsün!
              </p>
              <button className="btn btn-primary" disabled={creating} onClick={handleCreate}>
                + Yeni Lobi Oluştur
              </button>
            </div>
          ) : (
            rooms.map((room) => {
              const mapName = MAP_CONFIGS[room.mapId]?.name ?? room.mapId;
              const canJoin = room.status === "waiting" && room.playerCount < room.maxPlayers;
              return (
                <div
                  key={room.roomId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 12,
                    background: "#0d1425",
                    border: "1px solid var(--border)",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "1rem" }}>
                      {room.hostName} <span style={{ color: "var(--muted)", fontWeight: 500, fontSize: "0.8rem" }}>#{room.roomId}</span>
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--muted)", marginTop: 2 }}>
                      {mapName} • {room.playerCount}/{room.maxPlayers} Oyuncu •{" "}
                      <span style={{ color: room.status === "waiting" ? "var(--emerald)" : "var(--flame)" }}>
                        {room.status === "waiting" ? "Bekliyor" : "Oyunda"}
                      </span>
                    </div>
                  </div>
                  <button
                    className={`btn ${canJoin ? "btn-cyan" : "btn-ghost"}`}
                    disabled={!canJoin}
                    onClick={() => {
                      sound.uiClick();
                      onEnterRoom(room.roomId);
                    }}
                  >
                    {canJoin ? "Katıl" : room.status === "playing" ? "Oyunda" : "Dolu"}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
