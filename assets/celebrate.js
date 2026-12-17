// احتفالات: شكل مختلف كل يوم عند إنهاء كل المهام، واحتفال صغير عند كل مهمة.
(function () {
  const dayIndex = () => { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); };
  function canvas() {
    const c = document.createElement('canvas');
    c.className = 'celebrate';
    c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
    c.style.width = '100%'; c.style.height = '100%';
    document.body.appendChild(c);
    const x = c.getContext('2d'); x.scale(devicePixelRatio, devicePixelRatio);
    return { c, x, W: innerWidth, H: innerHeight };
  }
  const COLORS = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  function run(make, draw, ms) {
    const { c, x, W, H } = canvas();
    const parts = make(W, H);
    const t0 = performance.now();
    (function loop(t) {
      x.clearRect(0, 0, W, H);
      const left = draw(x, parts, W, H, t - t0);
      if (t - t0 < ms || left) requestAnimationFrame(loop); else c.remove();
    })(t0);
    setTimeout(() => c.remove(), ms + 4000);
  }

  const styles = {
    confetti() {
      run((W, H) => Array.from({ length: 220 }, () => ({ x: W / 2 + rnd(-80, 80), y: H * 0.55, vx: rnd(-9, 9), vy: rnd(-19, -7), r: rnd(5, 10), c: pick(COLORS), a: rnd(0, 6), va: rnd(-.3, .3) })),
        (x, P, W, H) => { let alive = 0; P.forEach((p) => { p.vy += .38; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; if (p.y < H + 20) alive++; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore(); }); return alive; }, 3500);
    },
    emojiRain(set) {
      const E = set || ['🎉', '🥳', '⭐', '💖', '🏆', '✨', '🌸'];
      run((W) => Array.from({ length: 70 }, () => ({ x: rnd(0, W), y: rnd(-600, -40), v: rnd(2.5, 6), s: rnd(22, 42), e: pick(E), w: rnd(0, 6) })),
        (x, P, W, H) => { let alive = 0; P.forEach((p) => { p.y += p.v; p.w += .05; if (p.y < H + 40) alive++; x.font = p.s + 'px serif'; x.fillText(p.e, p.x + Math.sin(p.w) * 18, p.y); }); return alive; }, 4200);
    },
    fireworks() {
      run((W, H) => {
        const P = [];
        for (let k = 0; k < 7; k++) { const cx = rnd(W * .15, W * .85), cy = rnd(H * .15, H * .5), c = pick(COLORS), d = k * 18; for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2, s = rnd(2, 6.5); P.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c, life: 90 + rnd(0, 30), d }); } }
        return P;
      }, (x, P) => { let alive = 0; P.forEach((p) => { if (p.d > 0) { p.d--; alive++; return; } if (p.life <= 0) return; alive++; p.vy += .06; p.vx *= .98; p.vy *= .98; p.x += p.vx; p.y += p.vy; p.life--; x.globalAlpha = Math.max(0, p.life / 110); x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 2.6, 0, 7); x.fill(); }); x.globalAlpha = 1; return alive; }, 4000);
    },
    balloons() {
      run((W, H) => Array.from({ length: 34 }, () => ({ x: rnd(0, W), y: H + rnd(20, 500), v: rnd(1.6, 3.4), r: rnd(18, 32), c: pick(COLORS), w: rnd(0, 6) })),
        (x, P) => { let alive = 0; P.forEach((p) => { p.y -= p.v; p.w += .03; const px = p.x + Math.sin(p.w) * 14; if (p.y > -80) alive++; x.strokeStyle = '#9ca3af'; x.beginPath(); x.moveTo(px, p.y + p.r * 1.2); x.quadraticCurveTo(px + 8, p.y + p.r * 2, px, p.y + p.r * 3); x.stroke(); x.fillStyle = p.c; x.beginPath(); x.ellipse(px, p.y, p.r * .85, p.r * 1.1, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(px - p.r * .3, p.y - p.r * .4, p.r * .18, p.r * .3, -.5, 0, 7); x.fill(); }); return alive; }, 5000);
    },
    stars() {
      run((W, H) => Array.from({ length: 120 }, () => { const a = rnd(0, 7), s = rnd(3, 14); return { x: W / 2, y: H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(6, 14), c: pick(['#facc15', '#fde047', '#fbbf24', '#fff7ae']), rot: rnd(0, 6) }; }),
        (x, P, W, H) => { let alive = 0; P.forEach((p) => { p.vx *= .97; p.vy = p.vy * .97 + .12; p.x += p.vx; p.y += p.vy; p.rot += .1; if (p.y < H + 20) alive++; x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.fillStyle = p.c; x.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? p.r / 2.4 : p.r, aa = (i * Math.PI) / 5; x.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); } x.fill(); x.restore(); }); return alive; }, 3800);
    },
    hearts() { styles.emojiRain(['💖', '💗', '💕', '❤️', '💝', '🤍']); },
    trophies() { styles.emojiRain(['🏆', '🥇', '👑', '💎', '🌟']); },
    party() { styles.confetti(); setTimeout(() => styles.emojiRain(['🎊', '🎈', '🥳', '🎉']), 400); },
  };
  const DAILY = [
    ['confetti', '🎉', 'خلّصت كل مهامك!', 'برافو عليك، شغل محترم النهارده'],
    ['fireworks', '🎆', 'ألعاب نارية ليك!', 'يوم كامل من غير ما تنسى حاجة'],
    ['balloons', '🎈', 'بالونات النجاح', 'كل المهام خلصت، إنت قدها'],
    ['stars', '🌟', 'نجم الفريق النهارده', 'خلّصت كل المطلوب منك'],
    ['hearts', '💖', 'الفريق بيحبك', 'شكراً إنك خلّصت كل مهامك'],
    ['trophies', '🏆', 'الكأس ليك!', 'أداء بطل النهارده'],
    ['party', '🥳', 'حفلة على شرفك', 'كل المهام اتقفلت، ممتاز'],
  ];
  function message(emoji, title, sub, ms = 3200) {
    const m = document.createElement('div');
    m.className = 'cele-msg';
    m.innerHTML = `<div class="e">${emoji}</div><h3>${title}</h3><div class="muted">${sub}</div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('show'));
    setTimeout(() => { m.classList.remove('show'); setTimeout(() => m.remove(), 400); }, ms);
  }
  function chime(freqs) {
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)();
      freqs.forEach((f, i) => { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(.0001, A.currentTime + i * .12); g.gain.exponentialRampToValueAtTime(.18, A.currentTime + i * .12 + .02); g.gain.exponentialRampToValueAtTime(.0001, A.currentTime + i * .12 + .4); o.connect(g).connect(A.destination); o.start(A.currentTime + i * .12); o.stop(A.currentTime + i * .12 + .45); });
    } catch (_) {}
  }
  window.Celebrate = {
    all(force) {
      const d = DAILY[(force ?? dayIndex()) % DAILY.length];
      styles[d[0]]();
      chime([523, 659, 784, 1047]);
      message(d[1], d[2], d[3], 3800);
    },
    small() { chime([784, 1047]); styles.emojiRain(['✅', '⭐', '👏']); },
    respect() {
      styles.confetti();
      setTimeout(() => styles.emojiRain(['😂', '🤣', '😄', '😁', '👏']), 300);
      chime([659, 784, 988, 1319]);
      message('😂👏', 'شكراً لك، إنت محترم!', 'مسبتش تراكم للشيفت اللي بعدك، ده الشغل الصح 💪', 4200);
    },
    message, styles, DAILY,
  };
})();
