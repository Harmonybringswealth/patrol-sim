import { levels } from "./levels.js";

export class RuleError extends Error {}
function requireRule(ok, message) {
  if (!ok) throw new RuleError(message);
}

export function neighbors(level, cell) {
  const x = cell % level.width;
  return [
    x > 0 && cell - 1,
    x < level.width - 1 && cell + 1,
    cell >= level.width && cell - level.width,
    cell < level.width * (level.height - 1) && cell + level.width,
  ].filter(Number.isInteger);
}

export function newGame(id, random = Math.random) {
  const level = levels.find((l) => l.id === id);
  requireRule(level, "区域不存在");
  return {
    level,
    position: level.start,
    facing: "up",
    phase: "ready",
    steps: 0,
    visited: [],
    route: [],
    fallen: null,
    eventStep: 3 + Math.floor(random() * 5),
    revision: 0,
    message: "选择驾驶模式，开始巡检。",
  };
}

function free(game, cell) {
  return !game.level.walls.includes(cell) && cell !== game.fallen;
}

export function reachable(game, blocked) {
  const seen = new Set([game.position]);
  const queue = [game.position];
  for (let i = 0; i < queue.length; i++) {
    for (const next of neighbors(game.level, queue[i])) {
      if (next !== blocked && free(game, next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

function collapse(game, random) {
  const { level, position, route } = game;
  const goals = [level.start, ...Object.values(level.points)];
  const nearShelf = (cell) =>
    neighbors(level, cell).some((n) => level.walls.includes(n));
  const possible = new Set(
    level.walls
      .flatMap((w) => neighbors(level, w))
      .filter(
        (cell) =>
          free(game, cell) &&
          cell !== position &&
          !goals.includes(cell) &&
          nearShelf(cell),
      ),
  );
  // Prefer a tile ahead on a programmed route so that the incident affects the task.
  const onRoute = [...new Set(route.filter((cell) => possible.has(cell)))];
  for (const pool of [onRoute, [...possible]]) {
    while (pool.length) {
      const [candidate] = pool.splice(Math.floor(random() * pool.length), 1);
      const seen = reachable(game, candidate);
      if (goals.every((g) => seen.has(g))) {
        game.fallen = candidate;
        game.message = "货架倾倒，留意地图上的橙色封锁格。";
        return;
      }
    }
  }
}

function checkRoute(game, path) {
  requireRule(
    Array.isArray(path) && path.length > 1 && path.length <= 2048,
    "路线需要 2 至 2048 个格点",
  );
  requireRule(
    path[0] === game.position && path.at(-1) === game.level.start,
    "请从机器人所在格画起，最后回到起点",
  );
  for (let i = 1; i < path.length; i++) {
    requireRule(
      neighbors(game.level, path[i - 1]).includes(path[i]) &&
        free(game, path[i]),
      "路线须沿相邻空格连续绘制",
    );
  }
  requireRule(
    Object.entries(game.level.points).every(
      ([key, cell]) => game.visited.includes(key) || path.includes(cell),
    ),
    "路线须经过所有待检点",
  );
}

const directions = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
export function act(game, command, random = Math.random) {
  const { type } = command;
  if (type === "manual" || type === "draw") {
    requireRule(["ready", "blocked"].includes(game.phase), "当前不能切换模式");
    game.phase = type;
    game.route = [];
    game.message =
      type === "draw"
        ? "从机器人所在格拖动，一笔经过待检点，最后回到起点。"
        : "按 WASD 或方向按钮，每次移动一格。";
  } else if (type === "route") {
    requireRule(game.phase === "draw", "请先选择路线预设");
    checkRoute(game, command.path);
    game.route = command.path.slice(1);
    game.phase = "auto";
    game.message = "正在沿预设路线巡检。";
  } else {
    const auto = type === "tick";
    requireRule(
      auto ? game.phase === "auto" : type === "move" && game.phase === "manual",
      "当前模式不接受该指令",
    );
    const { level, position } = game;
    let next;
    if (auto) next = game.route[0];
    else {
      requireRule(
        typeof command.direction === "string" &&
          Object.hasOwn(directions, command.direction),
        "方向无效",
      );
      const [dx, dy] = directions[command.direction];
      next = position + dx + dy * level.width;
    }
    const delta = next - position;
    game.facing = auto
      ? {
          1: "right",
          "-1": "left",
          [level.width]: "down",
          [-level.width]: "up",
        }[delta]
      : command.direction;
    if (!neighbors(level, position).includes(next) || !free(game, next)) {
      if (auto) game.phase = "blocked";
      game.message = auto
        ? "预设路线受阻，请手动接管或重画路线。"
        : "前方无法通行，本次移动不计步。";
    } else {
      if (auto) game.route.shift();
      game.position = next;
      game.steps++;
      game.message = auto ? "正在沿预设路线巡检。" : "手动驾驶中。";
      for (const [key, cell] of Object.entries(level.points)) {
        if (cell === next && !game.visited.includes(key)) {
          game.visited.push(key);
          game.message = "已完成巡检点 " + key;
        }
      }
      if (game.steps === game.eventStep) collapse(game, random);
      if (next === level.start && game.visited.length === 3) {
        game.phase = "done";
        game.message = "本区巡检完成，已返回起点。";
      }
    }
  }
  game.revision++;
  return game;
}
