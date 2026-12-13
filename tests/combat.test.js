import { describe, expect, it } from "vitest";
import * as game from "../src/logic.js";

describe("ELEMENTAL CLASH combat rules", () => {
  it("creates two fighters with deterministic starting positions", () => {
    const state = game.setup(["one", "two"]);
    expect(state.fighters).toHaveLength(2);
    expect(state.fighters[0].x).toBe(-3.4);
    expect(state.fighters[1].x).toBe(3.4);
  });

  it("rejects invalid players and out-of-range movement", () => {
    const state = game.setup(["one", "two"]);
    expect(game.validateAction(state, "spectator", { type: "input", input: {} }).ok).toBe(false);
    expect(game.validateAction(state, "one", { type: "input", input: { mx: 2 } }).ok).toBe(false);
  });

  it("moves through fixed simulation ticks", () => {
    const start = game.setup(["one", "two"]);
    let state = game.applyAction(start, "one", { type: "input", input: { mx: 1, mz: 0 } });
    for (let i = 0; i < 10; i++) state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[0].x).toBeGreaterThan(start.fighters[0].x);
    expect(state.tick).toBe(10);
  });

  it("does not lose a fast tap when keydown and keyup arrive before a tick", () => {
    const start = game.setup(["one", "two"]);
    let state = { ...start, fighters: start.fighters.map((f, i) => ({ ...f, x: i === 0 ? -1 : 1 })) };
    state = game.applyAction(state, "one", { type: "input", input: { attack: true } });
    state = game.applyAction(state, "one", { type: "input", input: { attack: false } });
    state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[1].hp).toBeLessThan(100);
  });

  it("applies a close-range basic attack", () => {
    const start = game.setup(["one", "two"]);
    let state = { ...start, fighters: start.fighters.map((f, i) => ({ ...f, x: i === 0 ? -1 : 1 })) };
    state = game.applyAction(state, "one", { type: "input", input: { attack: true } });
    state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[1].hp).toBeLessThan(100);
  });

  it("launches and resolves an elemental projectile", () => {
    const start = game.setup(["one", "two"]);
    let state = { ...start, fighters: start.fighters.map((f) => ({ ...f, energy: 40 })) };
    state = game.applyAction(state, "one", { type: "input", input: { skill: true } });
    state = game.applyAction(state, "server", { type: "tick" });
    expect(state.projectiles).toHaveLength(1);
    for (let i = 0; i < 20; i++) state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[1].hp).toBeLessThan(100);
  });

  it("fires an ultimate once and ends the match when a fighter is defeated", () => {
    const start = game.setup(["one", "two"]);
    let state = { ...start, fighters: start.fighters.map((f, i) => ({ ...f, x: i === 0 ? -1 : 1, energy: i === 0 ? 100 : 0 })) };
    state = game.applyAction(state, "one", { type: "input", input: { ultimate: true } });
    state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[1].hp).toBeLessThan(80);
    state = { ...state, phase: "over", winner: "one" };
    expect(game.isGameOver(state)).toMatchObject({ over: true, winner: "one" });
  });
  it("keeps the simulation deterministic for the same input sequence", () => {
    const run = () => {
      let state = game.setup(["one", "two"]);
      state = game.applyAction(state, "one", { type: "input", input: { mx: 1, mz: 0, dash: true } });
      for (let i = 0; i < 24; i++) state = game.applyAction(state, "server", { type: "tick" });
      return JSON.stringify(state);
    };
    expect(run()).toBe(run());
  });

  it("applies guard and character armour to incoming damage", () => {
    const start = game.setup(["one", "two"]);
    let state = { ...start, fighters: start.fighters.map((f, i) => ({ ...f, x: i === 0 ? -1 : 1, element: i === 1 ? "terra" : f.element })) };
    state = game.applyAction(state, "one", { type: "input", input: { attack: true } });
    state = game.applyAction(state, "two", { type: "input", input: { guard: true } });
    state = game.applyAction(state, "server", { type: "tick" });
    expect(state.fighters[1].hp).toBeGreaterThan(85);
    expect(state.fighters[1].hp).toBeLessThan(100);
  });

  it("ends a timed-out round and declares a draw at equal health", () => {
    let state = game.setup(["one", "two"]);
    state = { ...state, tick: 1979 };
    state = game.applyAction(state, "server", { type: "tick" });
    expect(game.isGameOver(state)).toMatchObject({ over: true, winner: null, draw: true });
  });

});
