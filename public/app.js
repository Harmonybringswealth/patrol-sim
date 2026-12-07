import { paint, cellAt } from "./map.js";
const $ = (id) => document.getElementById(id);
const canvas = $("map");
let game,
  id,
  levels,
  draft = [],
  pointer = null,
  busy = false,
  timer,
  offline = false;
let queue = [],
  draining = false,
  drawInvalid = false;
const names = {
  ready: "待出发",
  manual: "手动驾驶",
  draw: "绘制路线",
  auto: "自动行驶",
  blocked: "路线受阻",
  done: "已返航",
};
async function request(url, data) {
  const options = data
    ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }
    : {};
  const res = await fetch("./api/" + url, {
    ...options,
    signal: AbortSignal.timeout(8000),
  });
  const result = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(result.error), { status: res.status });
  return result;
}
function connection(ok) {
  offline = !ok;
  $("connection").textContent = ok ? "服务已连接" : "需要同步";
  $("connection").className = "connected" + (ok ? " ok" : "");
}
function button(label, fn, desc, primary = false) {
  const b = document.createElement("button");
  b.textContent = label;
  if (desc) {
    const s = document.createElement("small");
    s.textContent = desc;
    b.append(s);
  }
  if (primary) b.className = "primary";
  b.onclick = fn;
  return b;
}
function render(message) {
  const g = game,
    l = g.level;
  $("mapTitle").textContent = l.name + " · 平面图";
  $("phase").textContent = names[g.phase];
  $("steps").textContent = g.steps;
  $("position").textContent =
    "坐标 (" +
    ((g.position % l.width) + 1) +
    ", " +
    (Math.floor(g.position / l.width) + 1) +
    ")  ·  朝" +
    { up: "北", left: "西", down: "南", right: "东" }[g.facing];
  $("checks").replaceChildren(
    ...Object.keys(l.points).map((k) => {
      const s = document.createElement("span");
      const v = g.visited.includes(k);
      s.className = v ? "visited" : "";
      s.textContent = k + (v ? " ✓" : " ·");
      s.title = v ? "已巡检" : "待巡检";
      return s;
    }),
  );
  for (const b of $("zones").children)
    b.setAttribute("aria-current", String(Number(b.dataset.id) === l.id));
  const c = $("controls");
  c.replaceChildren();
  $("controlsTitle").textContent = {
    ready: "选择驾驶模式",
    manual: "手动控制",
    auto: "预设路线",
    draw: "绘制整条路线",
    blocked: "接管机器人",
    done: "巡检完成",
  }[g.phase];
  const add = (...args) => c.append(button(...args));
  if (offline) {
    add("重新同步", sync, null, true);
  } else if (g.phase === "ready" || g.phase === "blocked") {
    add(
      g.phase === "ready" ? "手动驾驶" : "手动接管",
      () => command({ type: "manual" }),
      "W / A / S / D 单步移动",
      true,
    );
    add(
      g.phase === "ready" ? "预设路线" : "重新画线",
      () => command({ type: "draw" }),
      "拖动连线，规划完整返航路线",
    );
  } else if (g.phase === "manual") {
    const pad = document.createElement("div");
    pad.className = "pad";
    for (const [dir, label] of Object.entries({
      up: "W 北",
      left: "A 西",
      down: "S 南",
      right: "D 东",
    }))
      pad.append(button(label, () => move(dir)));
    c.append(pad);
  } else if (g.phase === "draw") {
    add("执行路线", () => command({ type: "route", path: draft }), null, true);
    c.lastChild.disabled = draft.length < 2;
    add("清除草稿", () => {
      draft = [];
      render();
    });
  } else if (g.phase === "auto") {
    c.textContent = "剩余 " + g.route.length + " 步";
  } else if (g.phase === "done") {
    c.textContent = "本关共行驶 " + g.steps + " 步。";
    if (l.id < levels.length)
      add("进入下一区域", () => start(l.id + 1), null, true);
    else add("再次巡检", () => start(l.id), null, true);
  }
  $("note").textContent = message || g.message;
  paint(canvas, g, draft);
}
function schedule() {
  clearTimeout(timer);
  if (!offline && game?.phase === "auto")
    timer = setTimeout(() => command({ type: "tick" }), 350);
}
async function start(level) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  queue = [];
  pointer = null;
  try {
    const data = await request("games", { level });
    id = data.id;
    game = data.game;
    draft = [];
    connection(true);
    render();
  } catch (e) {
    connection(false);
    if (game) render(e.message);
    else $("note").textContent = "启动失败，请刷新重试。";
  } finally {
    busy = false;
    schedule();
  }
}
async function sync() {
  if (busy) return;
  busy = true;
  try {
    game = await request("games/" + id);
    draft = [];
    connection(true);
    render();
  } catch (e) {
    connection(false);
    render(e.message + "，可重新开始任务。");
  } finally {
    busy = false;
    schedule();
  }
}
async function command(data) {
  if (busy || offline) return;
  busy = true;
  try {
    game = await request("games/" + id, { ...data, revision: game.revision });
    draft = [];
    render();
  } catch (e) {
    if (e.status !== 422) {
      connection(false);
      queue = [];
    }
    render(e.message);
  } finally {
    busy = false;
    schedule();
  }
}
async function move(dir) {
  if (game?.phase !== "manual" || offline || (!draining && busy)) return;
  queue.push(dir);
  if (draining) return;
  draining = true;
  try {
    while (queue.length && game.phase === "manual" && !offline)
      await command({ type: "move", direction: queue.shift() });
  } finally {
    draining = false;
    queue = [];
  }
}
window.addEventListener("keydown", (e) => {
  const dir = { KeyW: "up", KeyA: "left", KeyS: "down", KeyD: "right" }[e.code];
  if (
    !dir ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    game?.phase !== "manual" ||
    $("confirm").open
  )
    return;
  e.preventDefault();
  if (!e.repeat) move(dir);
});
function resetTo(level) {
  if (busy) return;
  if (!game || ["ready", "done"].includes(game.phase)) {
    start(level);
    return;
  }
  const dialog = $("confirm");
  dialog.returnValue = "cancel";
  dialog.onclose = () => {
    if (dialog.returnValue === "ok") start(level);
    else schedule();
  };
  clearTimeout(timer);
  dialog.showModal();
}
$("reset").onclick = () => resetTo(game?.level.id || 1);
canvas.onpointerdown = (e) => {
  if (game?.phase !== "draw" || offline || busy || pointer !== null) return;
  if (cellAt(canvas, e, game.level) !== game.position) {
    $("note").textContent = "请从机器人所在格开始拖动。";
    return;
  }
  pointer = e.pointerId;
  drawInvalid = false;
  draft = [game.position];
  canvas.setPointerCapture(pointer);
  render();
};
function appendSample(e) {
  const l = game.level,
    last = draft.at(-1),
    cell = cellAt(canvas, e, l);
  if (drawInvalid || last === cell) return;
  const dx = (cell % l.width) - (last % l.width),
    dy = Math.floor(cell / l.width) - Math.floor(last / l.width);
  if (cell < 0 || (dx && dy)) {
    drawInvalid = true;
    return;
  }
  const step = dx ? Math.sign(dx) : Math.sign(dy) * l.width;
  for (let n = last + step; ; n += step) {
    if (l.walls.includes(n) || n === game.fallen || draft.length >= 2048) {
      drawInvalid = true;
      return;
    }
    draft.push(n);
    if (n === cell) break;
  }
}
canvas.onpointermove = (e) => {
  if (pointer !== e.pointerId) return;
  const samples = e.getCoalescedEvents?.() || [];
  for (const sample of samples) appendSample(sample);
  appendSample(e);
  paint(canvas, game, draft);
};
function endLine(e) {
  if (pointer !== e.pointerId) return;
  if (e.type === "pointerup") appendSample(e);
  pointer = null;
  if (drawInvalid || e.type !== "pointerup") {
    draft = [];
    render("路线中断，请沿相邻空格重新画一整笔。");
  } else
    render(
      "草稿 " +
        (draft.length - 1) +
        " 步。确认经过待检点并返回起点后，点击执行。",
    );
}
canvas.onpointerup = endLine;
canvas.onpointercancel = endLine;
canvas.onlostpointercapture = endLine;
try {
  levels = await request("levels");
  for (const l of levels) {
    const b = button(l.name, () => resetTo(l.id));
    const num = document.createElement("small");
    num.textContent = String(l.id).padStart(2, "0");
    b.prepend(num);
    b.dataset.id = l.id;
    $("zones").append(b);
  }
  await start(1);
} catch (e) {
  connection(false);
  $("note").textContent = "地图加载失败，请刷新重试。";
}
