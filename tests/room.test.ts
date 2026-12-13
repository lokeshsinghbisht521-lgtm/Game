/** End-to-end WebSocket checks for the real-time elemental combat room. */
import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

async function open(room = "main") {
  const res = await SELF.fetch(`https://game.test/ws/${room}`, { headers: { Upgrade: "websocket" } });
  expect(res.status).toBe(101);
  const ws = res.webSocket;
  if (!ws) throw new Error("no webSocket on upgrade response");
  ws.accept();
  const frames: any[] = [];
  ws.addEventListener("message", (event: MessageEvent) => {
    if (event.data === "__pong") return;
    try { frames.push(JSON.parse(String(event.data))); } catch { frames.push(event.data); }
  });
  const next = async (pred: (frame: any) => boolean, label: string) => {
    for (let i = 0; i < 120; i++) {
      const hit = frames.find(pred);
      if (hit) return hit;
      await scheduler.wait(10);
    }
    throw new Error(`timed out waiting for ${label}; received ${JSON.stringify(frames)}`);
  };
  return {
    ws, frames,
    send: (msg: unknown) => ws.send(JSON.stringify(msg)),
    next,
    state: () => next((f) => f?.type === "state", "state frame"),
    error: () => next((f) => f?.type === "error", "error frame"),
  };
}

let seq = 0;
const uniq = (label: string) => `${label}-${++seq}-${crypto.randomUUID().slice(0, 6)}`;

async function seated(room: string) {
  const a = await open(room), b = await open(room);
  a.send({ type: "join", playerId: "player-a" });
  b.send({ type: "join", playerId: "player-b" });
  const playingA = await a.next((f) => f?.type === "state" && f.status === "playing", "A enters match");
  const playingB = await b.next((f) => f?.type === "state" && f.status === "playing", "B enters match");
  a.frames.length = 0; b.frames.length = 0;
  return { a, b, playingA, playingB };
}

describe("routing", () => {
  it("requires a WebSocket upgrade", async () => {
    expect((await SELF.fetch("https://game.test/ws")).status).toBe(426);
  });
  it("does not route unrelated API paths to a room", async () => {
    expect((await SELF.fetch("https://game.test/api/nope")).status).toBe(404);
  });
});

describe("match lifecycle", () => {
  it("waits for two players and starts a six-element match", async () => {
    const room = uniq("join");
    const a = await open(room);
    a.send({ type: "join", playerId: "alpha" });
    const waiting = await a.state();
    expect(waiting.status).toBe("waiting");
    expect(waiting.seats).toEqual(["alpha"]);
    expect(waiting.view).toBeNull();
    const b = await open(room);
    b.send({ type: "join", playerId: "beta" });
    const playing = await b.next((f) => f?.type === "state" && f.status === "playing", "match start");
    expect(playing.meta.game).toBe("ELEMENTAL CLASH");
    expect(playing.view.fighters).toHaveLength(2);
    expect(playing.connected).toBe(2);
    expect(playing.connectedPlayers).toBe(2);
    a.ws.close(); b.ws.close();
  });

  it("gives both players the same authoritative fighter state", async () => {
    const { a, b, playingA, playingB } = await seated(uniq("views"));
    expect(playingA.you).toBe("player-a");
    expect(playingB.you).toBe("player-b");
    expect(playingA.view.fighters[0].id).toBe("player-a");
    expect(playingB.view.fighters[0].id).toBe("player-a");
    a.ws.close(); b.ws.close();
  });

  it("advances movement on the server tick and broadcasts it to both players", async () => {
    const { a, b } = await seated(uniq("movement"));
    a.send({ type: "action", action: { type: "input", input: { mx: 1, mz: 0 } } });
    const movedA = await a.state();
    const movedB = await b.state();
    expect(movedA.view.tick).toBeGreaterThan(0);
    expect(movedA.view.fighters[0].x).toBeGreaterThan(-3.4);
    expect(movedB.view.fighters[0].x).toBe(movedA.view.fighters[0].x);
    a.ws.close(); b.ws.close();
  });

  it("rejects malformed movement from an untrusted client", async () => {
    const { a, b } = await seated(uniq("validation"));
    a.send({ type: "action", action: { type: "input", input: { mx: 8, mz: 0 } } });
    expect((await a.error()).error).toBe("movement out of range");
    a.ws.close(); b.ws.close();
  });

  it("allows character selection before the selection window closes", async () => {
    const { a, b } = await seated(uniq("select"));
    a.send({ type: "action", action: { type: "select", element: "volt" } });
    const state = await a.state();
    expect(state.view.fighters[0].element).toBe("volt");
    a.ws.close(); b.ws.close();
  });

  it("resets the match without changing the room seats", async () => {
    const { a, b } = await seated(uniq("reset"));
    a.send({ type: "reset" });
    const fresh = await a.next((f) => f?.type === "state" && f.view?.tick === 0, "fresh match");
    expect(fresh.status).toBe("playing");
    expect(fresh.seats).toEqual(["player-a", "player-b"]);
    expect(fresh.view.fighters[0].hp).toBe(100);
    a.ws.close(); b.ws.close();
  });

  it("releases a seat when a player explicitly leaves", async () => {
    const room = uniq("leave");
    const { a, b } = await seated(room);
    a.send({ type: "leave" });
    const waiting = await b.next((f) => f?.type === "state" && f.status === "waiting", "opponent leaves");
    expect(waiting.seats).toEqual(["player-b"]);
    expect(waiting.view).toBeNull();
    expect(waiting.connectedPlayers).toBe(1);
    const c = await open(room);
    c.send({ type: "join", playerId: "player-c" });
    const restarted = await c.next((f) => f?.type === "state" && f.status === "playing", "new opponent joins");
    expect(restarted.seats).toEqual(["player-b", "player-c"]);
    a.ws.close(); b.ws.close(); c.ws.close();
  });

  it("keeps two rooms isolated", async () => {
    const roomA = await open(uniq("isolate-a")), roomB = await open(uniq("isolate-b"));
    roomA.send({ type: "join", playerId: "only-a" });
    roomB.send({ type: "join", playerId: "only-b" });
    expect((await roomA.state()).seats).toEqual(["only-a"]);
    expect((await roomB.state()).seats).toEqual(["only-b"]);
    roomA.ws.close(); roomB.ws.close();
  });
});
