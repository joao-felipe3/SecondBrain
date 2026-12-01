import { defineNitroPlugin } from 'nitropack/runtime';

const SPLASH_STYLE = `<style id="guild-instant-splash-style">
body > *:not(#guild-instant-splash),
body > *:not(#guild-instant-splash) * {
  animation-play-state: paused !important;
}
#guild-instant-splash {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: grid;
  place-items: center;
  padding: 20px;
  background: #120b07;
  color: #f4e4bc;
  font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  transition: opacity 0.25s ease;
}
#guild-instant-splash.is-closing {
  opacity: 0;
  pointer-events: none;
}
#guild-instant-splash .gs-shell {
  width: min(640px, 100%);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
#guild-instant-splash .gs-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
#guild-instant-splash .gs-title {
  margin: 0;
  font-family: Georgia, serif;
  font-size: 18px;
  font-weight: 600;
  color: #ffd66b;
  letter-spacing: 0.4px;
}
#guild-instant-splash .gs-skip {
  border: 0;
  padding: 2px 6px;
  background: transparent;
  color: rgba(244, 228, 188, 0.55);
  font-size: 12px;
  cursor: pointer;
}
#guild-instant-splash .gs-skip:hover {
  color: #ffd66b;
}
#guild-instant-splash canvas {
  width: 100%;
  aspect-ratio: 640 / 210;
  border-radius: 10px;
  border: 1px solid rgba(212, 175, 55, 0.28);
  cursor: pointer;
  outline: none;
  touch-action: manipulation;
  display: block;
}
#guild-instant-splash .gs-foot {
  display: flex;
  align-items: center;
  gap: 12px;
}
#guild-instant-splash .gs-track {
  flex: 1;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}
#guild-instant-splash .gs-fill {
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #c87b1e 0%, #ffd66b 100%);
  transform-origin: left center;
  transform: scaleX(0.04);
  transition: transform 0.2s ease-out;
}
#guild-instant-splash .gs-status {
  font-size: 12px;
  color: rgba(244, 228, 188, 0.7);
  white-space: nowrap;
}
#guild-instant-splash .gs-enter {
  display: none;
  align-self: flex-end;
  padding: 6px 14px;
  border-radius: 7px;
  border: 1px solid #ffd66b;
  background: rgba(200, 126, 34, 0.25);
  color: #ffd66b;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
#guild-instant-splash .gs-enter.is-visible {
  display: inline-block;
}
#guild-instant-splash .gs-enter:hover {
  background: rgba(200, 126, 34, 0.42);
}
</style>`;

const SPLASH_BODY = `<div id="guild-instant-splash" role="dialog" aria-modal="true" aria-label="Carregando a Guilda">
  <div class="gs-shell">
    <div class="gs-top">
      <h2 class="gs-title">Preparando a Guilda</h2>
      <button type="button" class="gs-skip" id="gs-skip-btn">Pular</button>
    </div>
    <canvas id="gs-canvas" width="640" height="210" tabindex="0" aria-label="Minigame Cavaleiro Corredor"></canvas>
    <div class="gs-foot">
      <div class="gs-track"><div class="gs-fill" id="gs-fill"></div></div>
      <span class="gs-status" id="gs-status">4%</span>
    </div>
    <button type="button" class="gs-enter" id="gs-enter-btn">Entrar na Guilda ⚔️</button>
  </div>
</div>
<script>
(function () {
  var root = document.getElementById('guild-instant-splash');
  var canvas = document.getElementById('gs-canvas');
  if (!root || !canvas) return;

  var ctx = canvas.getContext('2d', { alpha: false });
  var fillEl = document.getElementById('gs-fill');
  var statusEl = document.getElementById('gs-status');
  var skipBtn = document.getElementById('gs-skip-btn');
  var enterBtn = document.getElementById('gs-enter-btn');

  var W = 640, H = 210, GY = 168, KX = 76, G = 1550, JV = -575;
  var HIGH_KEY = 'secondbrain:loading-game-highscore';
  var high = 0;
  try { high = Math.max(0, Number(localStorage.getItem(HIGH_KEY) || 0) || 0); } catch (e) {}

  function createSkyCache() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    if (!g) return c;
    var grad = g.createLinearGradient(0, 0, 0, GY);
    grad.addColorStop(0, '#120c18');
    grad.addColorStop(1, '#2a1b16');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255, 238, 185, 0.7)';
    for (var i = 0; i < 22; i++) {
      g.beginPath();
      g.arc(((i * 89 + 23) % 620) + 10, ((i * 53 + 11) % 88) + 10, i % 3 === 0 ? 1.5 : 1, 0, 6.283);
      g.fill();
    }
    g.fillStyle = '#f5dea0'; g.beginPath(); g.arc(548, 38, 14, 0, 6.283); g.fill();
    g.fillStyle = '#150e19'; g.beginPath(); g.arc(553, 34, 11, 0, 6.283); g.fill();
    return c;
  }

  function createCastleCache() {
    var c = document.createElement('canvas');
    c.width = W; c.height = GY;
    var g = c.getContext('2d');
    if (!g) return c;
    g.fillStyle = '#1e1415';
    g.fillRect(40, 116, 48, 52); g.fillRect(48, 102, 10, 14); g.fillRect(70, 102, 10, 14);
    g.fillRect(180, 126, 95, 42); g.fillRect(350, 108, 58, 60);
    g.beginPath(); g.moveTo(345, 108); g.lineTo(379, 80); g.lineTo(413, 108); g.closePath(); g.fill();
    g.fillRect(490, 122, 72, 46);
    return c;
  }

  var sky = createSkyCache();
  var castle = createCastleCache();
  var ky = GY, kvy = 0, dist = 0, bonus = 0, spd = 255;
  var spawnT = 0.9, coinT = 0.6, bgOff = 0;
  var obs = [], coins = [];
  var started = false, over = false, ready = false, closed = false;
  var raf = 0, last = 0;

  function resetRun() {
    ky = GY; kvy = 0; dist = 0; bonus = 0; spd = 255;
    spawnT = 0.9; coinT = 0.6; obs = []; coins = [];
    over = false; started = true;
  }

  function jump() {
    if (closed) return;
    if (!started || over) { resetRun(); kvy = JV; return; }
    if (ky >= GY - 1) kvy = JV;
  }

  function closeSplash() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    root.classList.add('is-closing');
    setTimeout(function () {
      root.remove();
      var st = document.getElementById('guild-instant-splash-style');
      if (st) st.remove();
    }, 260);
  }

  function onKey(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      jump();
    } else if (e.key === 'Enter' && ready) {
      closeSplash();
    }
  }

  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); jump(); });
  if (skipBtn) skipBtn.addEventListener('click', closeSplash);
  if (enterBtn) enterBtn.addEventListener('click', closeSplash);

  function pad5(n) {
    var s = String(Math.floor(n));
    while (s.length < 5) s = '0' + s;
    return s;
  }

  function update(dt) {
    if (!started || over) { bgOff = (bgOff + dt * 18) % W; return; }
    spd = Math.min(460, spd + dt * 7.5);
    bgOff = (bgOff + dt * spd * 0.25) % W;
    dist += dt * spd * 0.08;

    kvy += G * dt;
    ky += kvy * dt;
    if (ky >= GY) { ky = GY; kvy = 0; }

    spawnT -= dt;
    if (spawnT <= 0) {
      var cr = Math.random() > 0.45;
      obs.push({ x: W + 24, w: cr ? 28 : 24, h: cr ? 32 : 28, cr: cr });
      spawnT = Math.max(0.75, 1.45 - (spd - 255) / 500) + Math.random() * 0.75;
    }

    coinT -= dt;
    if (coinT <= 0) {
      coins.push({ x: W + 30, y: GY - (Math.random() > 0.4 ? 64 : 34), r: 8, ok: false });
      coinT = 0.95 + Math.random() * 1.1;
    }

    for (var i = 0; i < obs.length; i++) {
      var o = obs[i];
      o.x -= spd * dt;
      if (KX + 11 > o.x + 3 && KX - 9 < o.x + o.w - 3 && ky - 2 > GY - o.h + 4 && ky - 32 < GY) {
        over = true;
        var tot = Math.floor(dist) + bonus;
        if (tot > high) {
          high = tot;
          try { localStorage.setItem(HIGH_KEY, String(high)); } catch (e) {}
        }
        break;
      }
    }
    obs = obs.filter(function (o) { return o.x + o.w > -20; });

    for (var j = 0; j < coins.length; j++) {
      var c = coins[j];
      c.x -= spd * dt;
      if (!c.ok) {
        var dx = KX - c.x, dy = ky - 18 - c.y;
        if (dx * dx + dy * dy < 576) { c.ok = true; bonus += 10; }
      }
    }
    coins = coins.filter(function (c) { return !c.ok && c.x > -20; });
  }

  function draw() {
    if (!ctx) return;
    ctx.drawImage(sky, 0, 0);
    ctx.drawImage(castle, -bgOff, 0);
    ctx.drawImage(castle, W - bgOff, 0);

    ctx.fillStyle = '#3b2920'; ctx.fillRect(0, GY, W, H - GY);
    ctx.fillStyle = '#5e4232'; ctx.fillRect(0, GY, W, 4);
    ctx.fillStyle = '#2b1c15';
    var sh = (dist * 12) % 32;
    for (var sx = -sh; sx < W; sx += 32) {
      ctx.fillRect(sx, GY + 12, 18, 6);
      ctx.fillRect(sx + 12, GY + 24, 16, 6);
    }

    for (var k = 0; k < coins.length; k++) {
      var cn = coins[k];
      ctx.fillStyle = '#ffcf4d'; ctx.beginPath(); ctx.arc(cn.x, cn.y, cn.r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#b97b18'; ctx.lineWidth = 2; ctx.stroke();
    }

    for (var m = 0; m < obs.length; m++) {
      var ob = obs[m], oy = GY - ob.h;
      ctx.fillStyle = ob.cr ? '#7c4d2b' : '#6f4225';
      ctx.fillRect(ob.x, oy, ob.w, ob.h);
      if (!ob.cr) {
        ctx.fillStyle = '#9b9da6';
        ctx.fillRect(ob.x, oy + 5, ob.w, 3);
        ctx.fillRect(ob.x, oy + ob.h - 8, ob.w, 3);
      } else {
        ctx.strokeStyle = '#3f2412'; ctx.lineWidth = 2;
        ctx.strokeRect(ob.x + 1, oy + 1, ob.w - 2, ob.h - 2);
      }
    }

    var sw = started && !over && ky >= GY - 1 ? Math.sin(dist * 0.9) * 5 : 0;
    ctx.fillStyle = '#b32828';
    ctx.beginPath(); ctx.moveTo(KX - 4, ky - 24); ctx.lineTo(KX - 18, ky - 11 + sw * 0.4); ctx.lineTo(KX - 6, ky - 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c6270'; ctx.fillRect(KX - 5 + sw, ky - 10, 4, 10); ctx.fillRect(KX + 2 - sw, ky - 10, 4, 10);
    ctx.fillStyle = '#aeb6c4'; ctx.fillRect(KX - 7, ky - 24, 15, 15);
    ctx.fillStyle = '#d4a644'; ctx.fillRect(KX + 4, ky - 22, 7, 11);
    ctx.fillStyle = '#cdd4e0'; ctx.fillRect(KX - 5, ky - 34, 12, 11);
    ctx.fillStyle = '#1b1d24'; ctx.fillRect(KX + 1, ky - 30, 6, 3);
    ctx.fillStyle = '#d43a3a'; ctx.fillRect(KX - 7, ky - 37, 9, 4);

    // Score inside canvas (clean Dino-style HUD)
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255, 214, 107, 0.72)';
    ctx.fillText('HI ' + pad5(high) + '  ' + pad5(Math.floor(dist) + bonus), W - 14, 22);

    if (!started) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(244, 228, 188, 0.85)';
      ctx.font = '13px sans-serif';
      ctx.fillText('Espaço / ↑ / toque para pular', W / 2, H / 2 - 4);
    } else if (over) {
      ctx.fillStyle = 'rgba(14, 8, 5, 0.5)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f4e4bc';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText('Fim da corrida · Espaço ou toque para tentar de novo', W / 2, H / 2);
    }
  }

  function loop(ts) {
    if (closed) return;
    var dt = last ? Math.min(0.033, (ts - last) / 1000) : 0.016;
    last = ts;
    update(dt);
    draw();
    raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);

  window.__GUILD_SPLASH__ = {
    setProgress: function (p, lbl) {
      var v = Math.max(4, Math.min(100, Math.round(p || 0)));
      if (fillEl) fillEl.style.transform = 'scaleX(' + (v / 100) + ')';
      if (statusEl) statusEl.textContent = (lbl ? lbl + ' · ' : '') + v + '%';
    },
    setReady: function () {
      ready = true;
      if (fillEl) fillEl.style.transform = 'scaleX(1)';
      if (statusEl) statusEl.textContent = '100%';
      if (skipBtn) skipBtn.style.display = 'none';
      if (!started) setTimeout(closeSplash, 260);
      else if (enterBtn) enterBtn.classList.add('is-visible');
    },
    close: closeSplash,
    isPlaying: function () { return started; }
  };
})();
</script>`;

export function injectLoadingSplash(html: { head: string[]; bodyPrepend: string[] }): void {
  html.head.push(SPLASH_STYLE);
  html.bodyPrepend.unshift(SPLASH_BODY);
}

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:html', (html) => {
    injectLoadingSplash(html);
  });
});
