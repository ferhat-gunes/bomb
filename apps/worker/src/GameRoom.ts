import { DurableObject } from "cloudflare:workers";
import {
  BotMemory,
  CHARACTERS,
  ClientToRoomMsg,
  FIXED_DT,
  GameEvent,
  GameState,
  LobbyPlayerSlot,
  MAP_CONFIGS,
  MatchParticipantInit,
  PLAYER_RING_COLORS,
  PlayerInput,
  RECONNECT_GRACE_MS,
  RoomState,
  RoomToClientMsg,
  SNAPSHOT_INTERVAL_TICKS,
  computeBotInput,
  createBotMemory,
  createMatchState,
  stepGameState,
} from "@bomb/shared";

interface SocketAttachment {
  playerId: string;
  token: string;
}

interface PersistedMeta {
  room: RoomState;
  tokens: Record<string, string>;
  disconnectDeadlines: Record<string, number>;
  createdAt: number;
}

export class GameRoom extends DurableObject<Env> {
  private meta: PersistedMeta | null = null;
  private gameState: GameState | null = null;
  private botMemories: Record<string, BotMemory> = {};
  private latestInputs: Record<string, PlayerInput> = {};
  private queuedBombs: Record<string, boolean> = {};
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_kv (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        )
      `);
      this.loadMeta();
    });
  }

  private loadMeta(): PersistedMeta {
    if (this.meta) return this.meta;
    const row = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM room_kv WHERE k = 'meta'")
      .toArray()[0];
    if (row) {
      this.meta = JSON.parse(row.v) as PersistedMeta;
      return this.meta;
    }
    this.meta = {
      room: {
        roomId: "",
        hostId: "",
        mapId: "classic",
        fillBots: true,
        botDifficulty: "medium",
        status: "waiting",
        players: [],
        lastScoreboard: [],
        lastWinnerId: null,
      },
      tokens: {},
      disconnectDeadlines: {},
      createdAt: Date.now(),
    };
    return this.meta;
  }

  private saveMeta(): void {
    const meta = this.loadMeta();
    this.ctx.storage.sql.exec(
      "INSERT INTO room_kv (k, v) VALUES ('meta', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v",
      JSON.stringify(meta)
    );
  }

  private send(ws: WebSocket, msg: RoomToClientMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // ignore closed socket
    }
  }

  private broadcast(msg: RoomToClientMsg): void {
    const raw = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(raw);
      } catch {
        // ignore closed socket
      }
    }
  }

  private async syncLobby(): Promise<void> {
    const meta = this.loadMeta();
    const { room } = meta;
    if (!room.roomId) return;
    const lobby = this.env.LOBBY_REGISTRY.getByName("global");
    if (room.players.length === 0) {
      await lobby.removeRoom(room.roomId);
      return;
    }
    const host = room.players.find((p) => p.playerId === room.hostId) ?? room.players[0];
    await lobby.upsertRoom({
      roomId: room.roomId,
      hostName: host?.name ?? "Oyuncu",
      mapId: room.mapId,
      playerCount: room.players.length,
      maxPlayers: 4,
      status: room.status,
      createdAt: meta.createdAt,
    });
  }

  private reassignSlotIndices(players: LobbyPlayerSlot[]): void {
    players.forEach((p, idx) => {
      p.slotIndex = idx;
      p.ringColor = PLAYER_RING_COLORS[idx % PLAYER_RING_COLORS.length]!;
    });
  }

  private async removePlayer(playerId: string): Promise<void> {
    const meta = this.loadMeta();
    const idx = meta.room.players.findIndex((p) => p.playerId === playerId);
    if (idx === -1) return;
    meta.room.players.splice(idx, 1);
    delete meta.tokens[playerId];
    delete meta.disconnectDeadlines[playerId];

    if (meta.room.players.length > 0 && meta.room.hostId === playerId) {
      const nextHost = meta.room.players.find((p) => p.connected) ?? meta.room.players[0]!;
      meta.room.hostId = nextHost.playerId;
      for (const p of meta.room.players) {
        p.isHost = p.playerId === meta.room.hostId;
        if (p.isHost) p.ready = true;
      }
    }

    this.reassignSlotIndices(meta.room.players);
    this.saveMeta();
    this.broadcast({ type: "room_state", room: meta.room });
    await this.syncLobby();
  }

  private async scheduleNextDisconnectAlarm(): Promise<void> {
    const meta = this.loadMeta();
    const deadlines = Object.values(meta.disconnectDeadlines);
    if (deadlines.length === 0) return;
    const earliest = Math.min(...deadlines);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 250, earliest));
  }

  override async alarm(): Promise<void> {
    const meta = this.loadMeta();
    const now = Date.now();
    const expired = Object.entries(meta.disconnectDeadlines)
      .filter(([, dl]) => dl <= now)
      .map(([pid]) => pid);

    for (const pid of expired) {
      delete meta.disconnectDeadlines[pid];
      if (meta.room.status === "waiting") {
        await this.removePlayer(pid);
      } else if (this.gameState) {
        const gp = this.gameState.players.find((p) => p.id === pid);
        if (gp && gp.alive) {
          gp.alive = false;
          gp.connected = false;
        }
      }
    }
    this.saveMeta();
    await this.scheduleNextDisconnectAlarm();
  }

  private startMatchLoop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    const intervalMs = Math.round((SNAPSHOT_INTERVAL_TICKS / 60) * 1000); // 50ms = 20 Hz
    this.tickTimer = setInterval(() => {
      void this.stepMatchTick();
    }, intervalMs);
  }

  private async stepMatchTick(): Promise<void> {
    const state = this.gameState;
    const meta = this.loadMeta();
    if (!state) {
      if (this.tickTimer) clearInterval(this.tickTimer);
      this.tickTimer = null;
      return;
    }

    // Check expired reconnect grace during active match
    const now = Date.now();
    for (const [pid, dl] of Object.entries(meta.disconnectDeadlines)) {
      if (dl <= now) {
        delete meta.disconnectDeadlines[pid];
        const gp = state.players.find((p) => p.id === pid);
        if (gp && gp.alive) {
          gp.alive = false;
          gp.connected = false;
        }
      }
    }

    if (meta.room.players.every((p) => !p.connected) && Object.keys(meta.disconnectDeadlines).length === 0) {
      if (this.tickTimer) {
        clearInterval(this.tickTimer);
        this.tickTimer = null;
      }
      this.gameState = null;
      meta.room.players = [];
      meta.room.status = "waiting";
      this.saveMeta();
      await this.syncLobby();
      return;
    }

    const aggregatedEvents: GameEvent[] = [];
    for (let sub = 0; sub < SNAPSHOT_INTERVAL_TICKS; sub++) {
      const inputs: Record<string, PlayerInput> = {};
      for (const p of state.players) {
        if (!p.alive) continue;
        if (p.isBot) {
          const mem = this.botMemories[p.id];
          if (mem) inputs[p.id] = computeBotInput(state, p.id, mem);
        } else {
          const latest = this.latestInputs[p.id];
          const bomb = Boolean(this.queuedBombs[p.id]);
          this.queuedBombs[p.id] = false;
          inputs[p.id] = latest
            ? { ...latest, placeBomb: bomb }
            : { seq: 0, moveX: 0, moveY: 0, placeBomb: bomb };
        }
      }
      stepGameState(state, inputs, FIXED_DT);
      if (state.events.length > 0) {
        aggregatedEvents.push(...state.events);
      }
      if (state.phase === "finished") break;
    }

    state.events = aggregatedEvents;

    if (state.phase === "finished") {
      if (this.tickTimer) {
        clearInterval(this.tickTimer);
        this.tickTimer = null;
      }
      meta.room.status = "waiting";
      meta.room.lastScoreboard = state.scoreboard;
      meta.room.lastWinnerId = state.winnerId;
      // Prune any disconnected players so no ghost rooms linger after a match
      meta.room.players = meta.room.players.filter((p) => p.connected);
      if (meta.room.players.length > 0 && !meta.room.players.some((p) => p.playerId === meta.room.hostId)) {
        meta.room.hostId = meta.room.players[0]!.playerId;
      }
      for (const p of meta.room.players) {
        p.isHost = p.playerId === meta.room.hostId;
        p.ready = p.isHost;
      }
      this.reassignSlotIndices(meta.room.players);
      this.saveMeta();
      this.broadcast({ type: "match_end", state });
      this.gameState = null;
      await this.syncLobby();
      console.log(JSON.stringify({ event: "match_finished", roomId: meta.room.roomId, winnerId: state.winnerId }));
      return;
    }

    this.broadcast({ type: "snapshot", state });
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomIdParam = url.pathname.split("/").filter(Boolean).pop() ?? "";
    const meta = this.loadMeta();
    if (!meta.room.roomId && roomIdParam) {
      meta.room.roomId = roomIdParam;
      this.saveMeta();
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return Response.json({ room: meta.room });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;
    let msg: ClientToRoomMsg;
    try {
      msg = JSON.parse(message) as ClientToRoomMsg;
    } catch {
      this.send(ws, { type: "error", message: "Geçersiz mesaj formatı." });
      return;
    }

    const meta = this.loadMeta();
    const att = ws.deserializeAttachment() as SocketAttachment | null;

    if (msg.type === "ping") {
      this.send(ws, { type: "pong", t: msg.t });
      return;
    }

    if (msg.type === "join") {
      const cleanName = (msg.name || "Oyuncu").trim().slice(0, 16) || "Oyuncu";
      const validChar = CHARACTERS.some((c) => c.id === msg.characterId) ? msg.characterId : "blaze";

      // Check reconnect token first
      if (msg.token) {
        const existingId = Object.entries(meta.tokens).find(([, tok]) => tok === msg.token)?.[0];
        const existingSlot = existingId ? meta.room.players.find((p) => p.playerId === existingId) : undefined;
        if (existingSlot) {
          existingSlot.connected = true;
          existingSlot.name = cleanName;
          delete meta.disconnectDeadlines[existingSlot.playerId];
          ws.serializeAttachment({ playerId: existingSlot.playerId, token: msg.token } satisfies SocketAttachment);
          this.saveMeta();
          this.send(ws, { type: "welcome", playerId: existingSlot.playerId, token: msg.token, room: meta.room });
          if (this.gameState) {
            const gp = this.gameState.players.find((p) => p.id === existingSlot.playerId);
            if (gp) gp.connected = true;
            this.send(ws, { type: "match_start", state: this.gameState });
          }
          this.broadcast({ type: "room_state", room: meta.room });
          await this.syncLobby();
          return;
        }
      }

      if (meta.room.status !== "waiting") {
        this.send(ws, { type: "error", message: "Bu oda şu an oyunda." });
        return;
      }
      if (meta.room.players.length >= 4) {
        this.send(ws, { type: "error", message: "Oda dolu (4/4)." });
        return;
      }

      const playerId = crypto.randomUUID().slice(0, 12);
      const token = crypto.randomUUID();
      const isHost = meta.room.players.length === 0;
      if (isHost) {
        meta.room.hostId = playerId;
      }

      const slotIdx = meta.room.players.length;
      meta.room.players.push({
        playerId,
        name: cleanName,
        characterId: validChar,
        slotIndex: slotIdx,
        ringColor: PLAYER_RING_COLORS[slotIdx % PLAYER_RING_COLORS.length]!,
        ready: isHost,
        connected: true,
        isHost,
      });
      meta.tokens[playerId] = token;
      ws.serializeAttachment({ playerId, token } satisfies SocketAttachment);
      this.saveMeta();

      this.send(ws, { type: "welcome", playerId, token, room: meta.room });
      this.broadcast({ type: "room_state", room: meta.room });
      await this.syncLobby();
      console.log(JSON.stringify({ event: "player_joined", roomId: meta.room.roomId, playerId, count: meta.room.players.length }));
      return;
    }

    if (!att) {
      this.send(ws, { type: "error", message: "Önce odaya katılmalısın." });
      return;
    }
    const player = meta.room.players.find((p) => p.playerId === att.playerId);
    if (!player) return;

    switch (msg.type) {
      case "select_character": {
        if (!CHARACTERS.some((c) => c.id === msg.characterId)) return;
        player.characterId = msg.characterId;
        this.saveMeta();
        this.broadcast({ type: "room_state", room: meta.room });
        break;
      }
      case "set_ready": {
        if (player.isHost) return;
        player.ready = Boolean(msg.ready);
        this.saveMeta();
        this.broadcast({ type: "room_state", room: meta.room });
        break;
      }
      case "set_map": {
        if (!player.isHost || meta.room.status !== "waiting") return;
        if (!(msg.mapId in MAP_CONFIGS)) return;
        meta.room.mapId = msg.mapId;
        this.saveMeta();
        this.broadcast({ type: "room_state", room: meta.room });
        await this.syncLobby();
        break;
      }
      case "set_fill_bots": {
        if (!player.isHost || meta.room.status !== "waiting") return;
        meta.room.fillBots = Boolean(msg.fillBots);
        if (msg.botDifficulty) meta.room.botDifficulty = msg.botDifficulty;
        this.saveMeta();
        this.broadcast({ type: "room_state", room: meta.room });
        break;
      }
      case "start_match": {
        if (!player.isHost || meta.room.status !== "waiting") return;
        const guestsReady = meta.room.players.filter((p) => !p.isHost).every((p) => p.ready);
        if (!guestsReady) {
          this.send(ws, { type: "error", message: "Tüm oyuncular hazır değil." });
          return;
        }
        const totalParticipants = meta.room.fillBots ? 4 : meta.room.players.length;
        if (totalParticipants < 2) {
          this.send(ws, { type: "error", message: "Başlamak için en az 2 oyuncu veya Bot ile Doldur gerekli." });
          return;
        }

        const participants: MatchParticipantInit[] = meta.room.players.map((p) => ({
          id: p.playerId,
          name: p.name,
          characterId: p.characterId,
          isBot: false,
        }));

        this.botMemories = {};
        if (meta.room.fillBots && participants.length < 4) {
          const usedChars = new Set(participants.map((p) => p.characterId));
          const botChars = CHARACTERS.filter((c) => !usedChars.has(c.id));
          let botIdx = 0;
          while (participants.length < 4) {
            const c = botChars[botIdx % botChars.length] ?? CHARACTERS[botIdx % CHARACTERS.length]!;
            const botId = `bot_${botIdx + 1}`;
            participants.push({
              id: botId,
              name: c.name,
              characterId: c.id,
              isBot: true,
              botDifficulty: meta.room.botDifficulty,
            });
            this.botMemories[botId] = createBotMemory();
            botIdx++;
          }
        }

        this.latestInputs = {};
        this.queuedBombs = {};
        this.gameState = createMatchState({
          mapId: meta.room.mapId,
          participants,
        });
        meta.room.status = "playing";
        this.saveMeta();
        this.broadcast({ type: "match_start", state: this.gameState });
        await this.syncLobby();
        this.startMatchLoop();
        console.log(JSON.stringify({ event: "match_started", roomId: meta.room.roomId, mapId: meta.room.mapId, count: participants.length }));
        break;
      }
      case "input": {
        if (!this.gameState) return;
        this.latestInputs[att.playerId] = msg.input;
        if (msg.input.placeBomb) {
          this.queuedBombs[att.playerId] = true;
        }
        break;
      }
      case "rematch": {
        if (meta.room.status !== "waiting") return;
        player.ready = player.isHost;
        this.saveMeta();
        this.broadcast({ type: "room_state", room: meta.room });
        break;
      }
      case "leave": {
        if (this.gameState) {
          const gp = this.gameState.players.find((p) => p.id === att.playerId);
          if (gp) {
            gp.alive = false;
            gp.connected = false;
          }
        }
        await this.removePlayer(att.playerId);
        if (this.gameState && meta.room.players.length === 0) {
          if (this.tickTimer) {
            clearInterval(this.tickTimer);
            this.tickTimer = null;
          }
          this.gameState = null;
          meta.room.status = "waiting";
          this.saveMeta();
          await this.syncLobby();
        }
        try {
          ws.close(1000, "left");
        } catch {
          // ignore
        }
        break;
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    const att = ws.deserializeAttachment() as SocketAttachment | null;
    if (!att) return;
    const meta = this.loadMeta();
    const player = meta.room.players.find((p) => p.playerId === att.playerId);
    if (!player) return;

    // Check if another socket for same player is still open
    const activeSockets = this.ctx.getWebSockets().filter((s) => {
      if (s === ws) return false;
      const a = s.deserializeAttachment() as SocketAttachment | null;
      return a?.playerId === att.playerId;
    });
    if (activeSockets.length > 0) return;

    player.connected = false;
    meta.disconnectDeadlines[att.playerId] = Date.now() + RECONNECT_GRACE_MS;
    if (this.gameState) {
      const gp = this.gameState.players.find((p) => p.id === att.playerId);
      if (gp) gp.connected = false;
    }
    this.saveMeta();
    this.broadcast({ type: "room_state", room: meta.room });
    await this.scheduleNextDisconnectAlarm();
  }
}
