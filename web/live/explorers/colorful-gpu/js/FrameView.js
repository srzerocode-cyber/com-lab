// Draws the triangle example and the pictures on the small monitor. Everything is drawn by this page; no outside picture is used.
import { H, STAGES, W, project, raster, shade } from './frame.js';
const at = n => STAGES.indexOf(n);
export function drawFrame(ctx, w, h, frame, { final = false } = {}) {
  const s = final ? at('display') : frame.stage, k = Math.min(w / W, h / H), ox = (w - k * W) / 2, oy = (h - k * H) / 2, P = project(frame.yaw).map(p => [ox + p.x * k, oy + p.y * k]); ctx.fillStyle = '#10181c'; ctx.fillRect(0, 0, w, h);
  if (!final) { ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i <= W; i++) { ctx.moveTo(ox + i * k, oy); ctx.lineTo(ox + i * k, oy + H * k); } for (let j = 0; j <= H; j++) { ctx.moveTo(ox, oy + j * k); ctx.lineTo(ox + W * k, oy + j * k); } ctx.stroke(); }
  if (s >= at('raster') && !frame.wire) for (const c of raster(frame.yaw)) { ctx.fillStyle = s >= at('shading') ? `rgb(${shade(c)})` : '#7f8f97'; ctx.fillRect(ox + c.i * k + (final ? 0 : .5), oy + c.j * k + (final ? 0 : .5), k + (final ? .6 : -1), k + (final ? .6 : -1)); }
  if (s >= at('vertices') && (s <= at('raster') || frame.wire)) { ctx.strokeStyle = '#5fd6cb'; ctx.lineWidth = Math.max(1.5, w / 260); ctx.beginPath(); P.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); if (s > at('vertices') || frame.wire) ctx.stroke(); ctx.fillStyle = '#fff'; for (const p of P) { ctx.beginPath(); ctx.arc(...p, Math.max(3, w / 90), 0, 7); ctx.fill(); } }
}
const say = (c, w, h, a, b, col = '#c9d3d7') => { c.fillStyle = '#0e1417'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.textAlign = 'center'; c.font = `600 ${h * .12}px Plex, sans-serif`; c.fillText(a, w / 2, h * .48); if (b) { c.font = `400 ${h * .075}px Plex, sans-serif`; c.fillStyle = '#8fa0a7'; c.fillText(b, w / 2, h * .62); } };
/** Picture on the small monitor: dark, a message, or the generated checkerboard. */
export function drawMonitor(ctx, w, h, sig, text) {
  if (sig === 'off') { ctx.fillStyle = '#0a0e10'; ctx.fillRect(0, 0, w, h); return; } if (sig !== 'ok') { say(ctx, w, h, text.none, text.input); return; }
  const n = 12, k = w / n; for (let j = 0; j * k < h; j++) for (let i = 0; i < n; i++) { ctx.fillStyle = (i + j) % 2 ? '#e9eef0' : '#1b2529'; ctx.fillRect(i * k, j * k, k + 1, k + 1); } const C = ['#e2483b', '#e0b020', '#2aa777', '#2f86d6', '#8a4fc0']; C.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(w * .2 + i * w * .12, h * .4, w * .12 + 1, h * .2); });
}
