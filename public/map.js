const tile = 60;
export function cellAt(canvas, event, level) {
  const bounds = canvas.getBoundingClientRect();
  const x = Math.floor(
    ((event.clientX - bounds.left) / bounds.width) * level.width,
  );
  const y = Math.floor(
    ((event.clientY - bounds.top) / bounds.height) * level.height,
  );
  return x >= 0 && x < level.width && y >= 0 && y < level.height
    ? y * level.width + x
    : -1;
}

export function paint(canvas, g, draft = []) {
  const ctx = canvas.getContext("2d");
  const { level: l } = g;
  const width = l.width * tile,
    height = l.height * tile;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== width * scale || canvas.height !== height * scale) {
    canvas.width = width * scale;
    canvas.height = height * scale;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const box = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const text = (value, x, y, color, size) => {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px Consolas,monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(value, x, y);
  };
  const xy = (cell) => [
    (cell % l.width) * tile,
    Math.floor(cell / l.width) * tile,
  ];
  box(0, 0, width, height, "#213f39");
  for (let i = 0; i < l.width * l.height; i++) {
    const [x, y] = xy(i);
    box(x, y, 1, tile, "#35544a");
    box(x, y, tile, 1, "#35544a");
    box(x + 29, y + 29, 2, 2, "#4b6457");
  }
  for (const cell of l.walls) {
    const [x, y] = xy(cell);
    box(x + 3, y + 5, 54, 52, "#142f2b");
    box(x + 4, y + 3, 52, 49, "#728b77");
    for (let n = 0; n < 2; n++) {
      box(x + 7 + n * 24, y + 8, 22, 35, "#465f52");
      box(x + 9 + n * 24, y + 10, 18, 29, "#859c81");
      box(x + 16 + n * 24, y + 10, 4, 29, "#a3ad8b");
      box(x + 10 + n * 24, y + 31, 5, 4, "#c3c6a1");
    }
    box(x + 4, y + 45, 52, 4, "#a5ad8b");
  }
  const [sx, sy] = xy(l.start);
  box(sx + 3, sy + 3, 54, 54, "#325951");
  ctx.strokeStyle = "#82b8ad";
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(sx + 5, sy + 5, 50, 50);
  ctx.setLineDash([]);
  text("S", sx + 30, sy + 30, "#b3e0cd", 24);
  const path = draft.length
    ? draft
    : ["auto", "blocked"].includes(g.phase)
      ? [g.position, ...g.route]
      : [];
  if (path.length > 1) {
    ctx.beginPath();
    path.forEach((cell, i) => {
      const [x, y] = xy(cell);
      if (!i) ctx.moveTo(x + 30, y + 30);
      else ctx.lineTo(x + 30, y + 30);
    });
    ctx.strokeStyle = "#e2be6e";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const [key, cell] of Object.entries(l.points)) {
    const [x, y] = xy(cell);
    const checked = g.visited.includes(key);
    ctx.beginPath();
    ctx.arc(x + 30, y + 30, 18, 0, Math.PI * 2);
    ctx.fillStyle = checked ? "#8ac694" : "#2f5a49";
    ctx.fill();
    ctx.strokeStyle = "#a6d2a4";
    ctx.lineWidth = 2;
    ctx.stroke();
    text(key, x + 30, y + 30, checked ? "#183e2e" : "#d6efcc", 22);
  }
  if (g.fallen !== null) {
    const [x, y] = xy(g.fallen);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 3, y + 3, 54, 54);
    ctx.clip();
    box(x, y, 60, 60, "#894f37");
    for (let k = -60; k < 70; k += 14) {
      ctx.beginPath();
      ctx.moveTo(x + k, y);
      ctx.lineTo(x + k + 60, y + 60);
      ctx.strokeStyle = "#bd704a";
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.restore();
    text("!", x + 30, y + 31, "#fff1d6", 30);
  }
  const [rx, ry] = xy(g.position);
  ctx.save();
  ctx.translate(rx + 30, ry + 30);
  ctx.rotate(({ up: 0, right: 1, down: 2, left: 3 }[g.facing] * Math.PI) / 2);
  box(-21, -12, 7, 27, "#131e1a");
  box(14, -12, 7, 27, "#131e1a");
  box(-15, -18, 30, 36, "#d29b47");
  box(-13, -17, 26, 29, "#ffd077");
  box(-9, -12, 18, 8, "#213d35");
  box(-7, -11, 4, 4, "#d8edbc");
  box(3, -11, 4, 4, "#d8edbc");
  box(-8, 3, 16, 3, "#b28641");
  box(-8, 8, 16, 2, "#b28641");
  ctx.restore();
}
