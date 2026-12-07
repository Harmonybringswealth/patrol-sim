import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server.js";

test("HTTP 接口隔离会话，重复请求只执行一次", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (url, data) =>
    fetch(base + url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await (await fetch(base + "/api/levels")).json()).length, 5);
  assert.equal((await post("/api/games", { level: 999 })).status, 422);
  const first = await (await post("/api/games", { level: 1 })).json();
  const second = await (await post("/api/games", { level: 1 })).json();
  const url = "/api/games/" + first.id;
  const manual = await (await post(url, { type: "manual", revision: 0 })).json();
  const invalid = await post(url, {
    type: "move",
    revision: manual.revision,
    direction: ["up"],
  });
  assert.equal(invalid.status, 422);
  assert.deepEqual(await (await fetch(base + url)).json(), manual);
  const move = () => post(url, { type: "move", direction: "up", revision: 1 });
  const responses = await Promise.all([move(), move()]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await (await fetch(base + url)).json()).steps, 1);
  assert.equal(
    (await (await fetch(base + "/api/games/" + second.id)).json()).steps,
    0,
  );
});
