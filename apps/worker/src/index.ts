import { LobbyRegistry } from "./LobbyRegistry.js";
import { GameRoom } from "./GameRoom.js";

export { LobbyRegistry, GameRoom };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/health") {
      return Response.json({ ok: true, service: "bomb-worker" });
    }

    if (pathname === "/api/rooms" && request.method === "GET") {
      const lobby = env.LOBBY_REGISTRY.getByName("global");
      const rooms = await lobby.listRooms();
      return Response.json({ rooms });
    }

    if (pathname === "/api/rooms" && request.method === "POST") {
      const roomId = crypto.randomUUID().slice(0, 8);
      console.log(JSON.stringify({ event: "room_created", roomId }));
      return Response.json({ roomId });
    }

    if (pathname === "/ws/lobby") {
      const lobby = env.LOBBY_REGISTRY.getByName("global");
      return lobby.fetch(request);
    }

    if (pathname.startsWith("/ws/room/")) {
      const roomId = pathname.slice("/ws/room/".length).split("/")[0]?.trim();
      if (!roomId) {
        return Response.json({ error: "roomId gerekli" }, { status: 400 });
      }
      const room = env.GAME_ROOM.getByName(roomId);
      return room.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
