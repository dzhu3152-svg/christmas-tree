import { palmCenter } from './interaction.ts';
import type { Landmark } from './interaction.ts';

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export function drawHandOverlay(ctx: CanvasRenderingContext2D, landmarks: Landmark[] | undefined, width: number, height: number) {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || landmarks.length < 21) return;
  const p = (id: number) => ({ x: landmarks[id].x * width, y: landmarks[id].y * height });
  ctx.save();
  ctx.beginPath();
  [0, 5, 9, 13, 17].forEach((id, i) => { const a = p(id); if (i) ctx.lineTo(a.x, a.y); else ctx.moveTo(a.x, a.y); });
  ctx.closePath(); ctx.fillStyle = 'rgba(72, 225, 165, .13)'; ctx.fill();
  ctx.strokeStyle = '#8bf0c3'; ctx.lineWidth = 2.7;
  ctx.shadowColor = '#63eaba'; ctx.shadowBlur = 6;
  for (const [a, b] of HAND_CONNECTIONS) {
    const first = p(a), second = p(b);
    ctx.beginPath(); ctx.moveTo(first.x, first.y); ctx.lineTo(second.x, second.y); ctx.stroke();
  }
  landmarks.forEach((_, id) => {
    const point = p(id), tip = [4, 8, 12, 16, 20].includes(id);
    ctx.beginPath(); ctx.arc(point.x, point.y, tip ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fillStyle = tip ? '#ff9fc8' : '#e8fff0'; ctx.fill();
  });
  const palm = palmCenter(landmarks), x = palm.x * width, y = palm.y * height;
  ctx.strokeStyle = '#ffe0a0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y); ctx.moveTo(x, y - 16); ctx.lineTo(x, y + 16); ctx.stroke();
  ctx.restore();
}
