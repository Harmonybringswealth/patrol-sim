import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { levels } from "./src/levels.js";
import { act, newGame, RuleError } from "./src/engine.js";

const assets = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/app.js", "app.js"],
  ["/style.css", "style.css"],
  ["/map.js", "map.js"],
]);
const mime = { html: "text/html", js: "text/javascript", css: "text/css" };
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
async function body(req) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new HttpError(415, "请发送 JSON");
  let bytes = 0;
  const parts = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 32768) throw new HttpError(413, "指令过长");
    parts.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(parts).toString());
  } catch {
    throw new HttpError(400, "JSON 格式无效");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new HttpError(400, "指令格式无效");
  return data;
}

export function createApp() {
  const sessions = new Map();
  const ttl = 2 * 60 * 60 * 1000;
  return createServer(async (req, res) => {
    const path = (req.url || "/").split("?")[0];
    function json(status, value) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    }
    try {
      if (req.method === "GET") {
        if (path === "/api/health") return json(200, { ok: true });
        if (path === "/api/levels") return json(200, levels);
        if (assets.has(path)) {
          const file = assets.get(path);
          const content = await readFile(
            new URL("./public/" + file, import.meta.url),
          );
          res.writeHead(200, {
            "Content-Type": mime[file.split(".").pop()] + "; charset=utf-8",
            "Cache-Control": "no-cache",
          });
          return res.end(content);
        }
      }
      if (req.method === "POST" && path === "/api/games") {
        const data = await body(req);
        for (const [key, s] of sessions)
          if (Date.now() - s.active > ttl) sessions.delete(key);
        if (sessions.size >= 2048)
          throw new HttpError(503, "会话已满，请稍后再试");
        const game = newGame(data.level);
        const id = randomUUID();
        sessions.set(id, { game, active: Date.now() });
        return json(201, { id, game });
      }
      const match = path.match(/^\/api\/games\/([\da-f-]{36})$/);
      if (!match) throw new HttpError(404, "未找到资源");
      const session = sessions.get(match[1]);
      if (!session || Date.now() - session.active > ttl)
        throw new HttpError(410, "会话已过期，请重新开始");
      session.active = Date.now();
      if (req.method === "GET") return json(200, session.game);
      if (req.method !== "POST") throw new HttpError(405, "方法不支持");
      const command = await body(req);
      if (command.revision !== session.game.revision)
        throw new HttpError(409, "状态已变化，请同步后重试");
      return json(200, act(session.game, command));
    } catch (e) {
      const status = e instanceof RuleError ? 422 : e.status || 500;
      if (status === 500) console.error(e);
      if (!res.destroyed)
        json(status, { error: status === 500 ? "服务端异常" : e.message });
    }
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT || 8080);
  createApp().listen(port, process.env.HOST || "0.0.0.0", () =>
    console.log("Warehouse Patrol listening on port " + port),
  );
}
