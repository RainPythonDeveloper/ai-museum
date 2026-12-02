// Draws hand skeletons over the mirrored camera preview.
type Lm = { x: number; y: number };

/** The 21-point MediaPipe hand topology (same pairs as GestureRecognizer.HAND_CONNECTIONS). */
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

/** `hands[0]` is the tracked hand (bright); any other hand is drawn dimmed. x is mirrored to match the preview. */
export function drawHands(ctx: CanvasRenderingContext2D, hands: Lm[][]) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  hands.forEach((hand, i) => {
    const primary = i === 0;
    const px = (p: Lm) => (1 - p.x) * w;
    const py = (p: Lm) => p.y * h;
    ctx.lineWidth = Math.max(2, w / 140);
    ctx.lineCap = "round";
    ctx.strokeStyle = primary ? "rgba(18,128,138,0.95)" : "rgba(255,255,255,0.35)";
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      if (!hand[a] || !hand[b]) continue;
      ctx.moveTo(px(hand[a]), py(hand[a]));
      ctx.lineTo(px(hand[b]), py(hand[b]));
    }
    ctx.stroke();
    const r = Math.max(2.5, w / 110);
    hand.forEach((p, j) => {
      ctx.beginPath();
      ctx.fillStyle = !primary ? "rgba(255,255,255,0.4)" : j === 8 ? "#f1e3c2" : "#b8872a";
      ctx.arc(px(p), py(p), j === 8 && primary ? r * 1.6 : r, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}
