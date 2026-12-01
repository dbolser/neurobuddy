// The "I'm back" greeting: a random little animation and line, for a small hit of dopamine.
// Targets Chrome 87. pickGreeting is pure (tested); greet draws into #hello.

export const KINDS = ['confetti', 'fireworks', 'wave', 'balloons', 'rings'];
export const LINES = ['Welcome back!', 'There you are!', 'Hello, you!', 'You came back!', 'Ta-da! 🎉',
  'Look who it is!', 'Hi! Missed you.', 'Right on time!', 'Yay, you!'];
export const DURATION = 2600;
const COLORS = ['#b388ff', '#3fb950', '#e0a84f', '#ff6b5b', '#4fc3f7', '#f48fb1', '#fff176'];

// rnd: () => [0,1). Never the same animation twice running; mornings often say good morning.
export function pickGreeting(rnd, now, last) {
  const kinds = KINDS.filter((k) => k !== last);
  const lines = now.getHours() < 12 ? LINES.concat(['Good morning!', 'Good morning!', 'Good morning, you!']) : LINES;
  return { kind: kinds[Math.floor(rnd() * kinds.length)], text: lines[Math.floor(rnd() * lines.length)] };
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];

// Run draw(ms, ctx, w, h) every frame until the greeting ends.
function canvasLoop(cv, draw) {
  cv.width = window.innerWidth;
  cv.height = window.innerHeight;
  const ctx = cv.getContext('2d');
  const t0 = performance.now();
  (function frame(t) {
    if (cv.hidden || cv.parentNode.hidden) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    draw(t - t0, ctx, cv.width, cv.height);
    requestAnimationFrame(frame);
  })(t0);
}

function confetti(cv) {
  const bits = [];
  for (let i = 0; i < 140; i++) {
    bits.push({ x: rand(0, window.innerWidth), y: rand(-200, -10), vx: rand(-60, 60), vy: rand(120, 320),
      w: rand(6, 12), h: rand(10, 18), r: rand(0, 6), vr: rand(-8, 8), c: pick(COLORS) });
  }
  let last = 0;
  canvasLoop(cv, (ms, ctx, w, h) => {
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    bits.forEach((b) => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.fillStyle = b.c;
      ctx.globalAlpha = Math.max(0, Math.min(1, (DURATION - ms) / 600));
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    });
  });
}

function fireworks(cv) {
  const w = window.innerWidth, h = window.innerHeight;
  const bursts = [0, 1, 2, 3].map((i) => ({ at: i * 450, x: rand(0.2, 0.8) * w, y: rand(0.2, 0.55) * h, c: pick(COLORS), sparks: null }));
  canvasLoop(cv, (ms, ctx) => {
    bursts.forEach((b) => {
      const t = (ms - b.at) / 1000;
      if (t < 0 || t > 1.5) return;
      if (!b.sparks) b.sparks = Array.from({ length: 48 }, (_, i) => ({ a: (i / 48) * 6.283, v: rand(120, 260) }));
      ctx.fillStyle = b.c;
      ctx.globalAlpha = 1 - t / 1.5;
      b.sparks.forEach((s) => {
        ctx.beginPath();
        ctx.arc(b.x + Math.cos(s.a) * s.v * t, b.y + Math.sin(s.a) * s.v * t + 120 * t * t, 3.5, 0, 6.283);
        ctx.fill();
      });
    });
  });
}

function rings(cv) {
  canvasLoop(cv, (ms, ctx, w, h) => {
    COLORS.forEach((c, i) => {
      const t = (ms - i * 120) / 1400;
      if (t < 0 || t > 1) return;
      ctx.strokeStyle = c;
      ctx.lineWidth = 14;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, t * Math.max(w, h) * 0.7, 0, 6.283);
      ctx.stroke();
    });
  });
}

// DOM emoji, animated by CSS.
function emoji(fx, glyph, n, cls, spread) {
  for (let i = 0; i < n; i++) {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = typeof glyph === 'function' ? glyph() : glyph;
    el.style.left = (spread ? rand(4, 90) : 50) + '%';
    el.style.animationDelay = (i * 90) + 'ms';
    el.style.fontSize = rand(36, 70) + 'px';
    fx.appendChild(el);
  }
}
const wave = (cv, fx) => emoji(fx, '👋', 1, 'helloWave', false);
const balloons = (cv, fx) => emoji(fx, () => pick(['🎈', '🎈', '🎈', '⭐', '✨']), 16, 'helloRise', true);

const ANIMS = { confetti: confetti, fireworks: fireworks, rings: rings, wave: wave, balloons: balloons };

// Play greeting g = { kind, text } in #hello; calls done() when it's over.
export function greet(root, g, done) {
  const cv = root.querySelector('canvas');
  const fx = root.querySelector('.fx');
  const text = root.querySelector('.helloText');
  fx.innerHTML = '';
  text.textContent = g.text;
  text.style.animation = 'none';
  void text.offsetWidth; // restart the CSS animation
  text.style.animation = '';
  root.hidden = false;
  cv.hidden = false;
  ANIMS[g.kind](cv, fx);
  setTimeout(() => { root.hidden = true; fx.innerHTML = ''; done(); }, DURATION);
}
