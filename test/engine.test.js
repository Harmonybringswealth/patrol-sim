import test from "node:test";
import assert from "node:assert/strict";
import { newGame, act, neighbors, reachable } from "../src/engine.js";
import { levels } from "../src/levels.js";

function pathTo(game, start, goal) {
  const queue = [start],
    parent = new Map([[start, null]]);
  for (const cell of queue) {
    if (cell === goal) break;
    for (const n of neighbors(game.level, cell))
      if (
        !parent.has(n) &&
        !game.level.walls.includes(n) &&
        n !== game.fallen
      ) {
        parent.set(n, cell);
        queue.push(n);
      }
  }
  assert.ok(parent.has(goal));
  const path = [];
  for (let n = goal; n !== null; n = parent.get(n)) path.unshift(n);
  return path;
}
function tour(game) {
  const path = [game.position];
  const goals = [..."CBA"]
    .filter((k) => !game.visited.includes(k))
    .map((k) => game.level.points[k]);
  for (const goal of [...goals, game.level.start])
    path.push(...pathTo(game, path.at(-1), goal).slice(1));
  return path;
}
for (const level of levels)
  test(level.name + " 可在随机事件后重画并完成", () => {
    for (const value of [0, 0.25, 0.5, 0.75, 0.99]) {
      const g = newGame(level.id, () => value);
      act(g, { type: "draw" });
      act(g, { type: "route", path: tour(g) });
      let successful = 0;
      for (let i = 0; i < 300 && g.phase !== "done"; i++) {
        const prev = g.position;
        act(g, { type: "tick" }, () => value);
        if (prev !== g.position) successful++;
        assert.equal(g.steps, successful);
        if (g.fallen !== null)
          for (const target of [level.start, ...Object.values(level.points)])
            assert.ok(reachable(g, null).has(target));
        if (g.phase === "blocked") {
          assert.equal(g.route[0], g.fallen);
          act(g, { type: "draw" });
          act(g, { type: "route", path: tour(g) });
        }
      }
      assert.notEqual(g.fallen, null);
      assert.equal(g.phase, "done");
      assert.equal(g.position, level.start);
    }
  });

test("撞墙越界不计步，提前回到起点继续巡检", () => {
  const g = newGame(1);
  act(g, { type: "manual" });
  for (const direction of ["up", "up", "down"])
    act(g, { type: "move", direction });
  assert.equal(g.position, g.level.start);
  assert.equal(g.steps, 2);
  assert.equal(g.phase, "manual");
  for (const direction of ["right", "right", "right"])
    act(g, { type: "move", direction });
  assert.equal(g.steps, 4);
});
test("拒绝分段、漏检、穿墙、斜线和越权指令，不更改状态", () => {
  const g = newGame(1);
  act(g, { type: "draw" });
  const before = structuredClone(g);
  for (const path of [
    [14, 15],
    [14, 15, 14],
    [14, 28, 14],
    [14, 17, 14],
    [],
    tour(g).slice(1),
  ]) {
    assert.throws(() => act(g, { type: "route", path }));
    assert.deepEqual(g, before);
  }
  assert.throws(() => act(g, { type: "tick" }));
  assert.throws(() => act(g, { type: "move", direction: "up" }));
});
test("远处倾倒时仍继续，到封锁格之前才停车并允许接管", () => {
  const g = newGame(1);
  act(g, { type: "draw" });
  act(g, { type: "route", path: tour(g) });
  const blocked = g.route[6];
  assert.notEqual(blocked, g.route[0]);
  g.eventStep = 1000;
  for (let i = 0; i < 4; i++) act(g, { type: "tick" });
  g.fallen = blocked;
  act(g, { type: "tick" });
  act(g, { type: "tick" });
  assert.equal(g.steps, 6);
  const visited = [...g.visited],
    before = g.position;
  act(g, { type: "tick" });
  assert.equal(g.phase, "blocked");
  assert.equal(g.steps, 6);
  assert.equal(g.position, before);
  act(g, { type: "manual" });
  assert.deepEqual(g.visited, visited);
  for (const dest of tour(g).slice(1)) {
    const delta = dest - g.position;
    act(g, {
      type: "move",
      direction: { 1: "right", "-1": "left", 13: "down", "-13": "up" }[delta],
    });
  }
  assert.equal(g.phase, "done");
});
