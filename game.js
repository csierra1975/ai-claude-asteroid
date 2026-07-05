'use strict';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const W = 800;
const H = 600;

// ── Input ─────────────────────────────────────────────────────────────────────
const keys = {};
const justPressed = {};

window.addEventListener('keydown', e => {
  justPressed[e.code] = !keys[e.code];
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
    e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function pressed(code) {
  const val = justPressed[code];
  justPressed[code] = false;
  return val;
}

// ── Utils ─────────────────────────────────────────────────────────────────────
const wrap  = (v, max) => ((v % max) + max) % max;
const dist  = (a, b)   => Math.hypot(a.x - b.x, a.y - b.y);
const rand  = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));

// ── Bullet ────────────────────────────────────────────────────────────────────
class Bullet {
  constructor(x, y, angle, radius = 2) {
    this.x = x;
    this.y = y;
    const SPEED = 520;
    this.vx = Math.cos(angle) * SPEED;
    this.vy = Math.sin(angle) * SPEED;
    this.ttl  = 1.1;
    this.radius = radius;
    this.dead = false;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    ctx.fillStyle = '#ff8c00';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── Asteroid ──────────────────────────────────────────────────────────────────
const RADII  = [0, 16, 30, 50];   // por tamaño 1, 2, 3
const SPEEDS = [0, 85, 55, 32];   // velocidad base por tamaño
const POINTS = [0, 100, 50, 20];  // puntos por tamaño
const ASTEROID_COLORS = ['#4da6ff', '#ff4d4d', '#4dff88', '#ffe14d']; // azul, rojo, verde, amarillo

class Asteroid {
  constructor(x, y, size = 3) {
    this.x    = x;
    this.y    = y;
    this.size = size;
    this.radius = RADII[size];
    this.color  = ASTEROID_COLORS[randInt(0, ASTEROID_COLORS.length - 1)];
    this.dead = false;

    const angle = rand(0, Math.PI * 2);
    const speed = SPEEDS[size] + rand(-15, 15);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rotSpeed = rand(-1.2, 1.2);
    this.rot = rand(0, Math.PI * 2);

    // Polígono irregular
    const n = randInt(8, 13);
    this.verts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.radius * rand(0.6, 1.0);
      this.verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }

  update(dt) {
    this.x   = wrap(this.x + this.vx * dt, W);
    this.y   = wrap(this.y + this.vy * dt, H);
    this.rot += this.rotSpeed * dt;
  }

  split() {
    if (this.size <= 1) return [];
    return [
      new Asteroid(this.x, this.y, this.size - 1),
      new Asteroid(this.x, this.y, this.size - 1),
    ];
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.strokeStyle = this.color;
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';
    ctx.beginPath();
    ctx.moveTo(this.verts[0][0], this.verts[0][1]);
    for (let i = 1; i < this.verts.length; i++)
      ctx.lineTo(this.verts[i][0], this.verts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

// ── Ship ──────────────────────────────────────────────────────────────────────
const POWERUP_COLOR  = '#00e5ff';
const POWERUP_DURATION = 20; // segundos que dura el power up tras recogerlo
const SPREAD_COLOR    = '#ff2ee6';
const SPREAD_DURATION = 10; // segundos que dura el disparo en abanico
const SPREAD_ANGLE    = 0.28; // separación entre balas del abanico (rad)
const SHIELD_MAX     = 3;
const SHIELD_COLORS      = ['#e0c3ff', '#8a2be2', '#2e0854']; // nivel 1 claro, 2 oscuro, 3 muy oscuro
const SHIELD_LINE_WIDTHS = [2, 5, 9];                          // grosor por nivel
const SHAKE_DURATION = 0.35;
const SHAKE_MAGNITUDE = 7;

class Ship {
  constructor() { this.reset(); }

  reset() {
    this.x      = W / 2;
    this.y      = H / 2;
    this.angle  = -Math.PI / 2;
    this.vx     = 0;
    this.vy     = 0;
    this.radius = 12;
    this.thrusting     = false;
    this.invincible    = 3;
    this.shootCooldown = 0;
    this.powered       = 0;
    this.spread        = 0;
    this.shield        = 0; // 0 = sin escudo, 1-3 = niveles de escudo apilados
    this.shakeTimer    = 0;
    this.dead          = false;
  }

  activatePower() {
    this.powered = POWERUP_DURATION;
  }

  activateSpread() {
    this.spread = SPREAD_DURATION;
  }

  triggerShake() {
    this.shakeTimer = SHAKE_DURATION;
  }

  update(dt) {
    if (this.dead) return;
    if (this.invincible    > 0) this.invincible    -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.powered       > 0) this.powered       -= dt;
    if (this.spread        > 0) this.spread        -= dt;
    if (this.shakeTimer     > 0) this.shakeTimer    -= dt;

    const ROT   = 3.5;   // rad/s
    const THRUST = 260;  // px/s²
    const DRAG   = 0.987;

    if (keys['ArrowLeft'])  this.angle -= ROT * dt;
    if (keys['ArrowRight']) this.angle += ROT * dt;

    this.thrusting = !!keys['ArrowUp'];
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * THRUST * dt;
      this.vy += Math.sin(this.angle) * THRUST * dt;
    }

    this.vx *= DRAG;
    this.vy *= DRAG;
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
  }

  tryShoot() {
    if (this.shootCooldown > 0 || this.dead) return [];
    const powered = this.powered > 0;
    this.shootCooldown = powered ? 0.07 : 0.2;
    const NOSE = 21;
    const ox = this.x + Math.cos(this.angle) * NOSE;
    const oy = this.y + Math.sin(this.angle) * NOSE;
    const radius = powered ? 4 : 2;
    if (this.spread > 0) {
      return [
        new Bullet(ox, oy, this.angle - SPREAD_ANGLE, radius),
        new Bullet(ox, oy, this.angle, radius),
        new Bullet(ox, oy, this.angle + SPREAD_ANGLE, radius),
      ];
    }
    return [new Bullet(ox, oy, this.angle, radius)];
  }

  draw() {
    if (this.dead) return;
    // Parpadeo durante invencibilidad de reaparición
    if (this.invincible > 0 && Math.floor(this.invincible * 8) % 2 === 0) return;

    let shakeX = 0, shakeY = 0;
    if (this.shakeTimer > 0) {
      const mag = SHAKE_MAGNITUDE * (this.shakeTimer / SHAKE_DURATION);
      shakeX = rand(-mag, mag);
      shakeY = rand(-mag, mag);
    }

    ctx.save();
    ctx.translate(this.x + shakeX, this.y + shakeY);
    ctx.rotate(this.angle);
    ctx.strokeStyle = this.spread > 0 ? SPREAD_COLOR : (this.powered > 0 ? POWERUP_COLOR : '#fff');
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';

    // Silueta clásica: triángulo con muesca trasera
    ctx.beginPath();
    ctx.moveTo( 20,  0);   // nariz
    ctx.lineTo(-12, -9);   // ala izquierda
    ctx.lineTo( -7,  0);   // muesca trasera
    ctx.lineTo(-12,  9);   // ala derecha
    ctx.closePath();
    ctx.stroke();

    // Llama del propulsor
    if (this.thrusting && Math.random() > 0.35) {
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-8 - rand(6, 14), 0);
      ctx.lineTo(-8,  4);
      ctx.strokeStyle = 'rgba(255, 130, 0, 0.85)';
      ctx.stroke();
    }

    // Escudo: misma silueta alrededor de la nave; más gorda y oscura por nivel
    if (this.shield > 0) {
      const s = 2.3;
      ctx.beginPath();
      ctx.moveTo( 20 * s,  0);
      ctx.lineTo(-12 * s, -9 * s);
      ctx.lineTo( -7 * s,  0);
      ctx.lineTo(-12 * s,  9 * s);
      ctx.closePath();
      ctx.strokeStyle = SHIELD_COLORS[this.shield - 1];
      ctx.lineWidth   = SHIELD_LINE_WIDTHS[this.shield - 1];
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ── Partículas (explosión) ────────────────────────────────────────────────────
class Particle {
  constructor(x, y, color = '#fff', scale = 1) {
    this.x  = x;
    this.y  = y;
    this.color = color;
    this.scale = scale;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(30, 130) * scale;
    this.vx   = Math.cos(angle) * speed;
    this.vy   = Math.sin(angle) * speed;
    this.life = rand(0.4, 1.1);
    this.ttl  = this.life;
    this.dead = false;
  }

  update(dt) {
    this.x  += this.vx * dt;
    this.y  += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    const alpha = this.ttl / this.life;
    ctx.strokeStyle = this.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.07, this.y - this.vy * 0.07);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// ── Popup de puntuación ───────────────────────────────────────────────────────
class ScorePopup {
  constructor(x, y, text, color, size = 1) {
    this.x        = x;
    this.y        = y;
    this.text     = text;
    this.color    = color;
    this.fontSize = 16 + (size - 1) * 2;
    this.life     = 1.2;
    this.ttl      = this.life;
    this.dead     = false;
  }

  update(dt) {
    this.y   -= 30 * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    const alpha = this.ttl / this.life;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.font = `bold ${this.fontSize}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(this.text, this.x, this.y);
    ctx.globalAlpha = 1;
  }
}

// ── Power up (item en el mundo) ───────────────────────────────────────────────
class PowerUp {
  constructor(x, y, type = 'rapid') {
    this.x      = x;
    this.y      = y;
    this.type   = type; // 'rapid' | 'shield' | 'spread'
    this.color  = type === 'shield' ? SHIELD_COLORS[0] : (type === 'spread' ? SPREAD_COLOR : POWERUP_COLOR);
    this.radius = 9;
    this.life   = rand(6, 7); // desaparece si no se recoge a tiempo
    this.ttl    = this.life;
    this.dead   = false;

    const angle = rand(0, Math.PI * 2);
    const speed = rand(15, 30); // deriva lenta
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    // Parpadeo
    if (Math.floor(this.ttl * 6) % 2 === 0) return;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle   = this.color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// ── Estado del juego ──────────────────────────────────────────────────────────
let ship, bullets, asteroids, particles, scorePopups, powerUps;
let score, lives, level;
let state;      // 'playing' | 'dead' | 'gameover'
let deadTimer;
let powerUpsToSpawn; // { rapid, shield, spread } — cuántos de cada tipo pueden aparecer todavía en el nivel actual

function resetPowerUpBudget() {
  powerUpsToSpawn = { rapid: randInt(1, 2), shield: randInt(2, 3), spread: randInt(1, 2) };
}

function spawnAsteroids(count) {
  const SAFE_DIST = 130;
  for (let i = 0; i < count; i++) {
    let x, y;
    do {
      x = rand(0, W);
      y = rand(0, H);
    } while (Math.hypot(x - W / 2, y - H / 2) < SAFE_DIST);
    asteroids.push(new Asteroid(x, y, 3));
  }
}

function initGame() {
  ship          = new Ship();
  bullets   = [];
  asteroids = [];
  particles = [];
  scorePopups = [];
  powerUps  = [];
  resetPowerUpBudget();
  score  = 0;
  lives  = 3;
  level  = 1;
  state  = 'playing';
  spawnAsteroids(4);
}

function nextLevel() {
  level++;
  bullets     = [];
  particles   = [];
  scorePopups = [];
  powerUps    = [];
  resetPowerUpBudget();

  const keepPowered = ship.powered;
  const keepSpread  = ship.spread;
  const keepShield  = ship.shield;
  ship.reset();
  ship.powered = keepPowered;
  ship.spread  = keepSpread;
  ship.shield  = keepShield;

  spawnAsteroids(3 + level);
}

function explode(x, y, count = 8, color = '#fff', scale = 1) {
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color, scale));
}

function bounceOffShield(ship, a) {
  const dx = a.x - ship.x;
  const dy = a.y - ship.y;
  const d  = Math.hypot(dx, dy) || 1;
  const nx = dx / d;
  const ny = dy / d;
  const speed = Math.hypot(a.vx, a.vy);
  a.vx = nx * speed;
  a.vy = ny * speed;

  const overlap = (ship.radius + a.radius * 0.82) - d;
  if (overlap > 0) {
    a.x += nx * overlap;
    a.y += ny * overlap;
  }

  // Empuje y temblor de la nave por el impacto absorbido por el escudo
  const KNOCKBACK = 150;
  ship.vx -= nx * KNOCKBACK;
  ship.vy -= ny * KNOCKBACK;
  ship.triggerShake();
}

function killShip() {
  explode(ship.x, ship.y, 14);
  ship.dead = true;
  lives--;
  if (lives <= 0) {
    state = 'gameover';
  } else {
    state     = 'dead';
    deadTimer = 2;
  }
}

// ── Update ────────────────────────────────────────────────────────────────────
function update(dt) {
  if (state === 'gameover') {
    if (pressed('Space')) initGame();
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    scorePopups.forEach(s => s.update(dt));
    scorePopups = scorePopups.filter(s => !s.dead);
    return;
  }

  if (state === 'dead') {
    deadTimer -= dt;
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    scorePopups.forEach(s => s.update(dt));
    scorePopups = scorePopups.filter(s => !s.dead);
    powerUps.forEach(p => p.update(dt));
    powerUps = powerUps.filter(p => !p.dead);
    asteroids.forEach(a => a.update(dt));
    if (deadTimer <= 0) { state = 'playing'; ship.reset(); }
    return;
  }

  // Disparar
  if (pressed('Space')) {
    bullets.push(...ship.tryShoot());
  }

  ship.update(dt);
  bullets.forEach(b => b.update(dt));
  asteroids.forEach(a => a.update(dt));
  particles.forEach(p => p.update(dt));
  scorePopups.forEach(s => s.update(dt));
  powerUps.forEach(p => p.update(dt));

  bullets     = bullets.filter(b => !b.dead);
  particles   = particles.filter(p => !p.dead);
  scorePopups = scorePopups.filter(s => !s.dead);
  powerUps    = powerUps.filter(p => !p.dead);

  // Bala vs asteroide
  const newAsteroids = [];
  for (const b of bullets) {
    for (const a of asteroids) {
      if (!a.dead && !b.dead && dist(b, a) < a.radius) {
        b.dead = true;
        a.dead = true;
        score += POINTS[a.size];
        explode(a.x, a.y, a.size * 6, a.color, a.size);
        scorePopups.push(new ScorePopup(a.x, a.y - a.radius, `${POINTS[a.size]}`, a.color, a.size));
        newAsteroids.push(...a.split());

        // Aparición rara de un power up (el escudo sale con más frecuencia)
        const candidates = [];
        if (powerUpsToSpawn.shield > 0) candidates.push(['shield', 3]);
        if (powerUpsToSpawn.rapid  > 0) candidates.push(['rapid', 1]);
        if (powerUpsToSpawn.spread > 0) candidates.push(['spread', 1]);
        if (candidates.length && Math.random() < 0.11) {
          const total = candidates.reduce((sum, [, w]) => sum + w, 0);
          let r = Math.random() * total;
          let type = candidates[candidates.length - 1][0];
          for (const [t, w] of candidates) {
            if (r < w) { type = t; break; }
            r -= w;
          }
          powerUps.push(new PowerUp(a.x, a.y, type));
          powerUpsToSpawn[type]--;
        }
      }
    }
  }
  asteroids = asteroids.filter(a => !a.dead).concat(newAsteroids);
  bullets   = bullets.filter(b => !b.dead);

  // Nave vs asteroide
  if (ship.invincible <= 0) {
    for (const a of asteroids) {
      if (dist(ship, a) < ship.radius + a.radius * 0.82) {
        if (ship.shield > 0) {
          ship.shield--;
          bounceOffShield(ship, a);
        } else {
          killShip();
        }
        break;
      }
    }
  }

  // Nave vs power up
  for (const p of powerUps) {
    if (!p.dead && dist(ship, p) < ship.radius + p.radius) {
      p.dead = true;
      if (p.type === 'shield') ship.shield = Math.min(ship.shield + 1, SHIELD_MAX);
      else if (p.type === 'spread') ship.activateSpread();
      else ship.activatePower();
    }
  }
  powerUps = powerUps.filter(p => !p.dead);

  // Nivel completado
  if (asteroids.length === 0) nextLevel();
}

// ── Draw ──────────────────────────────────────────────────────────────────────
function drawLifeIcon(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth   = 1.2;
  ctx.lineJoin    = 'round';
  ctx.beginPath();
  ctx.moveTo( 9,  0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-3,  0);
  ctx.lineTo(-6,  5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawShieldIndicator(x, baselineY) {
  if (ship.shield <= 0) return;
  const len = 18;
  const gap = 10;
  const topY = baselineY - 14;
  const botY = topY + len;
  for (let i = 0; i < ship.shield; i++) {
    ctx.strokeStyle = SHIELD_COLORS[i];
    ctx.lineWidth   = SHIELD_LINE_WIDTHS[i];
    ctx.beginPath();
    ctx.moveTo(x + i * gap, topY);
    ctx.lineTo(x + i * gap, botY);
    ctx.stroke();
  }
}

function drawHUD() {
  ctx.fillStyle = '#fff';
  ctx.font = '15px monospace';

  ctx.textAlign = 'left';
  const scoreText = `SCORE  ${score}`;
  ctx.fillText(scoreText, 14, 26);

  drawShieldIndicator(14 + ctx.measureText(scoreText).width + 20, 26);

  ctx.textAlign = 'center';
  ctx.fillText(`NIVEL ${level}`, W / 2, 26);

  for (let i = 0; i < lives; i++)
    drawLifeIcon(W - 16 - i * 22, 18);

}

function drawOverlay(title, sub) {
  ctx.textAlign   = 'center';
  ctx.fillStyle   = '#fff';
  ctx.font        = 'bold 46px monospace';
  ctx.fillText(title, W / 2, H / 2 - 18);
  ctx.font        = '18px monospace';
  ctx.fillStyle   = 'rgba(255,255,255,0.65)';
  ctx.fillText(sub, W / 2, H / 2 + 22);
}

function draw() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  particles.forEach(p => p.draw());
  asteroids.forEach(a => a.draw());
  powerUps.forEach(p => p.draw());
  bullets.forEach(b => b.draw());
  scorePopups.forEach(s => s.draw());
  ship.draw();

  drawHUD();

  if (state === 'gameover')
    drawOverlay('GAME OVER', `PUNTAJE: ${score}   —   ESPACIO PARA REINICIAR`);
}

// ── Loop principal ────────────────────────────────────────────────────────────
let lastTime = null;

function loop(ts) {
  const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.05);
  lastTime = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

initGame();
requestAnimationFrame(loop);
