import { DurableObject } from "cloudflare:workers";
import type { LobbyRoomSummary, LobbyToClientMsg, MapId } from "@bomb/shared";

type RoomRow = {
  [key: string]: SqlStorageValue;
  room_id: string;
  host_name: string;
  map_id: string;
  player_count: number;
  max_players: number;
  status: string;
  created_at: number;
  updated_at: number;
};

const CLEANUP_INTERVAL_MS = 60_000;
const STALE_WAITING_MS = 3 * 60_000;
const STALE_PLAYING_MS = 6 * 60_000;

export class LobbyRegistry extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
          room_id TEXT PRIMARY KEY,
          host_name TEXT NOT NULL,
          map_id TEXT NOT NULL,
          player_count INTEGER NOT NULL,
          max_players INTEGER NOT NULL,
          status TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });
  }

  private queryRooms(): LobbyRoomSummary[] {
    const now = Date.now();
    const rows = this.ctx.storage.sql
      .exec<RoomRow>(
        `SELECT room_id, host_name, map_id, player_count, max_players, status, created_at, updated_at
         FROM rooms
         WHERE player_count > 0
           AND ((status = 'waiting' AND updated_at > ?) OR (status = 'playing' AND updated_at > ?))
         ORDER BY created_at DESC`,
        now - STALE_WAITING_MS,
        now - STALE_PLAYING_MS
      )
      .toArray();
    return rows.map((r) => ({
      roomId: r.room_id,
      hostName: r.host_name,
      mapId: r.map_id as MapId,
      playerCount: r.player_count,
      maxPlayers: r.max_players,
      status: r.status === "playing" ? "playing" : "waiting",
      createdAt: r.created_at,
    }));
  }

  private broadcastRooms(): void {
    const msg: LobbyToClientMsg = { type: "rooms", rooms: this.queryRooms() };
    const raw = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets("lobby")) {
      try {
        ws.send(raw);
      } catch {
        // ignore dead socket; hibernation close handler will clean up
      }
    }
  }

  private async ensureAlarm(): Promise<void> {
    const existing = await this.ctx.storage.getAlarm();
    if (!existing) {
      await this.ctx.storage.setAlarm(Date.now() + CLEANUP_INTERVAL_MS);
    }
  }

  async listRooms(): Promise<LobbyRoomSummary[]> {
    return this.queryRooms();
  }

  async upsertRoom(summary: LobbyRoomSummary): Promise<void> {
    const now = Date.now();
    if (summary.playerCount <= 0) {
      await this.removeRoom(summary.roomId);
      return;
    }
    this.ctx.storage.sql.exec(
      `INSERT INTO rooms (room_id, host_name, map_id, player_count, max_players, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(room_id) DO UPDATE SET
         host_name = excluded.host_name,
         map_id = excluded.map_id,
         player_count = excluded.player_count,
         max_players = excluded.max_players,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      summary.roomId,
      summary.hostName,
      summary.mapId,
      summary.playerCount,
      summary.maxPlayers,
      summary.status,
      summary.createdAt,
      now
    );
    await this.ensureAlarm();
    this.broadcastRooms();
  }

  async removeRoom(roomId: string): Promise<void> {
    this.ctx.storage.sql.exec("DELETE FROM rooms WHERE room_id = ?", roomId);
    this.broadcastRooms();
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const waitCutoff = now - STALE_WAITING_MS;
    const playCutoff = now - STALE_PLAYING_MS;

    this.ctx.storage.sql.exec(
      `DELETE FROM rooms
       WHERE player_count <= 0
          OR (status = 'waiting' AND updated_at < ?)
          OR (status = 'playing' AND updated_at < ?)`,
      waitCutoff,
      playCutoff
    );

    const remaining = this.queryRooms();
    this.broadcastRooms();
    if (remaining.length > 0) {
      await this.ctx.storage.setAlarm(Date.now() + CLEANUP_INTERVAL_MS);
    }
    console.log(JSON.stringify({ event: "lobby_alarm_cleanup", remainingCount: remaining.length }));
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({ rooms: this.queryRooms() });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server, ["lobby"]);
    const initial: LobbyToClientMsg = { type: "rooms", rooms: this.queryRooms() };
    server.send(JSON.stringify(initial));
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(): Promise<void> {
    // Lobby subscribers are read-only; respond with fresh list if pinged
    this.broadcastRooms();
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    try {
      ws.close();
    } catch {
      // ignore
    }
  }
}
