const canvas = document.getElementById("battle-canvas");
const ctx = canvas.getContext("2d");

const waveDisplay = document.getElementById("wave-display");
const levelDisplay = document.getElementById("level-display");
const bestWaveDisplay = document.getElementById("best-wave-display");
const killsDisplay = document.getElementById("kills-display");
const powerDisplay = document.getElementById("power-display");
const bossWarning = document.getElementById("boss-warning");
const heroCardsEl = document.getElementById("hero-cards");

const speedBtn = document.getElementById("speed-btn");
const pauseBtn = document.getElementById("pause-btn");
const resetBtn = document.getElementById("reset-btn");
const statusBtn = document.getElementById("status-btn");
const closeStatusBtn = document.getElementById("close-status-btn");
const statusModal = document.getElementById("status-modal");
const statusGrid = document.getElementById("status-grid");

// ==========================================
// 遊戲狀態
// ==========================================
let wave = 1;
let bestWave = Number(localStorage.getItem("shadow_wave_best") || 1);
let level = 1;
let exp = 0;
let nextExp = 30;
let kills = 0;
let speedMultiplier = 1;
let isPaused = false;
let lastTime = performance.now();

bestWaveDisplay.textContent = bestWave;
levelDisplay.textContent = `Lv.${level}`;

let heroes = [];
let enemies = [];
const bearTankImg = new Image();
bearTankImg.src = "assets/bear_tank.png";
const bearAttackImg = new Image();
bearAttackImg.src = "assets/bear_attack.png";
const bearCritImg = new Image();
bearCritImg.src = "assets/bear_crit.png";
const bearUltImg = new Image();
bearUltImg.src = "assets/bear_ult.png";
const catMeleeImg = new Image();
catMeleeImg.src = "assets/cat_melee.png";
const bunnyRangedImg = new Image();
bunnyRangedImg.src = "assets/bunny_ranged.png";
const catHealerImg = new Image();
catHealerImg.src = "assets/cat_healer.png";

let projectiles = [];
let particles = [];
let popups = [];
let slashEffects = [];
let screenShake = 0;
let ambientMotes = Array.from({ length: 18 }, () => ({
  x: Math.random(),
  y: 0.15 + Math.random() * 0.58,
  r: 1.5 + Math.random() * 2.5,
  vy: -0.01 - Math.random() * 0.015,
  phase: Math.random() * Math.PI * 2,
}));
let clouds = [
  { x: 0.15, y: 0.16, s: 1.0, v: 0.008 },
  { x: 0.52, y: 0.11, s: 1.3, v: 0.005 },
  { x: 0.84, y: 0.20, s: 0.9, v: 0.010 },
];

// ==========================================
// 1. 我方 4 人可愛動物編制 (10 項完整屬性)
// ==========================================
const HERO_TEMPLATES = [
  {
    id: "healer",
    name: "白貓牧師",
    species: "cat",
    role: "治療",
    startX: 0.12,
    color: "#ffffff",
    earColor: "#ffb6c1",
    hp: 320,
    att: 28,          // 治療量基準
    def: 12,
    dodge: 0.12,      // 12%
    attSpeed: 1.0,    // 每秒攻擊/治療次數
    critRate: 0.15,
    burst: 1.5,       // 爆擊倍率
    maxEnergy: 100,
    energyGain: 22,   // 每次行動獲得能量
    specialAttRate: 2.2, // 大招倍率
    range: 0.45,
    moveSpeed: 0.10,
  },
  {
    id: "ranged",
    name: "垂耳兔弓手",
    species: "bunny",
    role: "遠攻",
    startX: 0.19,
    color: "#ffe4ec",
    earColor: "#ff9ebb",
    hp: 340,
    att: 42,
    def: 10,
    dodge: 0.22,
    attSpeed: 1.35,
    critRate: 0.25,
    burst: 1.8,
    maxEnergy: 100,
    energyGain: 18,
    specialAttRate: 2.6,
    range: 0.42,
    moveSpeed: 0.12,
  },
  {
    id: "melee",
    name: "橘貓劍士",
    species: "cat",
    role: "近戰",
    startX: 0.26,
    color: "#ffb36b",
    earColor: "#ff8c42",
    hp: 480,
    att: 52,
    def: 18,
    dodge: 0.18,
    attSpeed: 1.2,
    critRate: 0.30,
    burst: 2.0,
    maxEnergy: 100,
    energyGain: 20,
    specialAttRate: 2.8,
    range: 0.10,
    moveSpeed: 0.15,
  },
  {
    id: "tank",
    name: "白熊騎士",
    species: "bear",
    role: "坦克",
    startX: 0.33,
    color: "#ffffff",
    earColor: "#4a2c2a",
    hp: 820,
    att: 26,
    def: 35,
    dodge: 0.10,
    attSpeed: 0.9,
    critRate: 0.10,
    burst: 1.5,
    maxEnergy: 100,
    energyGain: 25,
    specialAttRate: 2.4,
    range: 0.08,
    moveSpeed: 0.13,
  },
];

function createUnit(tpl, team, startX, scaleFactor = 1, isBoss = false) {
  return {
    ...tpl,
    team,
    x: startX,
    y: 0.74,
    hp: Math.round(tpl.hp * scaleFactor),
    maxHp: Math.round(tpl.hp * scaleFactor),
    att: Math.round(tpl.att * scaleFactor),
    def: Math.round(tpl.def * scaleFactor),
    dodge: Math.min(0.70, tpl.dodge), // Dodge 上限 70%
    energy: 0,
    atkTimer: 0,
    hitFlash: 0,
    lunge: 0,
    actionState: "idle",
    actionTimer: 0,
    actionDuration: 0.35,
    walkPhase: Math.random() * Math.PI * 2,
    isBoss,
    alive: true,
  };
}

function spawnHeroes() {
  const levelScale = Math.pow(1.05, level - 1);
  heroes = HERO_TEMPLATES.map((tpl) => createUnit(tpl, "hero", tpl.startX, levelScale, false));
  renderHeroCards();
}

function spawnEnemyWave() {
  enemies = [];
  const isBossWave = wave % 10 === 0;
  // 每波強度遞增 5%；每 10 波 Boss 強度額外增強 20%
  const waveScale = Math.pow(1.05, wave - 1);
  const finalScale = isBossWave ? waveScale * 1.2 : waveScale;

  bossWarning.classList.toggle("hidden", !isBossWave);
  powerDisplay.textContent = `${Math.round(finalScale * 100)}%`;
  waveDisplay.textContent = wave;

  const count = isBossWave ? 1 : Math.floor(Math.random() * 4) + 1; // 1-4 位敵人
  const enemyTypes = [
    { name: "粉紅史萊姆", species: "slime", color: "#ff85a2", earColor: "#ff5c8a", hp: 140, att: 22, def: 6, dodge: 0.05, attSpeed: 0.9, critRate: 0.10, burst: 1.5, maxEnergy: 100, energyGain: 15, specialAttRate: 1.8, range: 0.09, moveSpeed: 0.12 },
    { name: "紫紫小蝙蝠", species: "bat", color: "#b388ff", earColor: "#7c4dff", hp: 110, att: 28, def: 4, dodge: 0.15, attSpeed: 1.15, critRate: 0.18, burst: 1.6, maxEnergy: 100, energyGain: 18, specialAttRate: 2.0, range: 0.11, moveSpeed: 0.15 },
    { name: "調皮小狐狸", species: "fox", color: "#ff9e6d", earColor: "#ff6b35", hp: 160, att: 25, def: 9, dodge: 0.12, attSpeed: 1.0, critRate: 0.15, burst: 1.7, maxEnergy: 100, energyGain: 16, specialAttRate: 2.1, range: 0.09, moveSpeed: 0.13 },
  ];

  for (let i = 0; i < count; i++) {
    const base = isBossWave
      ? { name: "皇冠史萊姆王", species: "slime", color: "#ff5c77", earColor: "#ffd166", hp: 620, att: 48, def: 18, dodge: 0.10, attSpeed: 0.85, critRate: 0.20, burst: 1.8, maxEnergy: 100, energyGain: 25, specialAttRate: 2.5, range: 0.12, moveSpeed: 0.09 }
      : enemyTypes[Math.floor(Math.random() * enemyTypes.length)];

    const startX = 0.92 + i * 0.075;
    enemies.push(createUnit(base, "enemy", startX, finalScale, isBossWave));
  }
}

// ==========================================
// 2. 傷害與閃避公式
// ==========================================
function calculateDamage(attacker, defender, isSpecial = false) {
  // 1. 閃避判定 (上限 70%)
  const dodgeChance = Math.min(0.70, defender.dodge);
  if (Math.random() < dodgeChance) {
    return { dodged: true, damage: 0, isCrit: false };
  }

  // 2. 基礎傷害 (普攻 or 大招倍率)
  let raw = attacker.att * (isSpecial ? attacker.specialAttRate : 1);

  // 3. 爆擊判定 (burst 為爆擊倍率)
  const isCrit = Math.random() < attacker.critRate;
  if (isCrit) {
    raw *= attacker.burst;
  }

  // 4. DEF 固定減傷 + 最低 1% 保底傷害
  const minDamage = Math.max(1, raw * 0.01);
  const finalDamage = Math.round(Math.max(minDamage, raw - defender.def));

  return { dodged: false, damage: finalDamage, isCrit };
}

function addPopup(x, y, text, color = "#fff", size = 18) {
  popups.push({
    x,
    y,
    text,
    color,
    size,
    life: 0.75,
    maxLife: 0.75,
  });
}

function spawnParticles(x, y, color, count = 6) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.8) * 0.25,
      color,
      size: 3 + Math.random() * 4,
      life: 0.45,
      maxLife: 0.45,
    });
  }
}

function spawnSlashEffect(x, y, dir, type = "normal") {
  slashEffects.push({
    x,
    y,
    dir,
    type, // "normal" | "crit" | "ult" | "heal"
    life: type === "ult" ? 0.45 : type === "crit" ? 0.32 : 0.22,
    maxLife: type === "ult" ? 0.45 : type === "crit" ? 0.32 : 0.22,
  });
}

function findNearestTarget(unit, list) {
  let nearest = null;
  let minDist = Infinity;
  for (const t of list) {
    if (!t.alive) continue;
    const d = Math.abs(t.x - unit.x);
    if (d < minDist) {
      minDist = d;
      nearest = t;
    }
  }
  return { target: nearest, dist: minDist };
}

// ==========================================
// 3. 自動戰鬥更新迴圈
// ==========================================
function update(dt) {
  if (isPaused) return;
  const simDt = dt * speedMultiplier;

  screenShake = Math.max(0, screenShake - dt * 25);

  // 雲朵與飄浮光點
  for (const c of clouds) {
    c.x += c.v * simDt;
    if (c.x > 1.15) c.x = -0.15;
  }
  for (const m of ambientMotes) {
    m.y += m.vy * simDt;
    m.phase += simDt * 3;
    if (m.y < 0.1) m.y = 0.72;
  }
  for (let i = slashEffects.length - 1; i >= 0; i--) {
    slashEffects[i].life -= simDt;
    if (slashEffects[i].life <= 0) slashEffects.splice(i, 1);
  }

  // 更新我方 4 人
  for (const h of heroes) {
    if (!h.alive) continue;
    h.hitFlash = Math.max(0, h.hitFlash - simDt * 4);
    h.lunge = Math.max(0, h.lunge - simDt * 5);
    if (h.actionTimer > 0) {
      h.actionTimer = Math.max(0, h.actionTimer - simDt);
      if (h.actionTimer === 0) h.actionState = "idle";
    }

    const { target, dist } = findNearestTarget(h, enemies);
    if (!target) continue;

    if (dist > h.range) {
      h.x += h.moveSpeed * simDt;
      h.walkPhase += simDt * 12;
    } else {
      h.atkTimer += simDt;
      const cooldown = 1 / h.attSpeed;
      if (h.atkTimer >= cooldown) {
        h.atkTimer = 0;
        h.lunge = 1;

        const isSpecial = h.energy >= h.maxEnergy;
        if (isSpecial) {
          h.energy = 0;
        } else {
          h.energy = Math.min(h.maxEnergy, h.energy + h.energyGain);
        }

        if (h.role === "治療") {
          // 治療血量最低的隊友 (大招全體補血)
          if (isSpecial) {
            for (const ally of heroes) {
              if (!ally.alive) continue;
              const healAmt = Math.round(h.att * h.specialAttRate);
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
              addPopup(ally.x, ally.y - 0.14, `+${healAmt}`, "#52d681", 20);
              spawnParticles(ally.x, ally.y - 0.08, "#8ef5b0", 6);
            }
          } else {
            const injured = heroes
              .filter((a) => a.alive)
              .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
            if (injured) {
              const healAmt = h.att;
              injured.hp = Math.min(injured.maxHp, injured.hp + healAmt);
              addPopup(injured.x, injured.y - 0.14, `+${healAmt}`, "#52d681", 16);
              spawnParticles(injured.x, injured.y - 0.08, "#8ef5b0", 4);
            }
          }
        } else if (h.role === "遠攻") {
          // 發射紅蘿蔔箭矢
          projectiles.push({
            x: h.x + 0.02,
            y: h.y - 0.06,
            target,
            attacker: h,
            isSpecial,
            speed: 0.85,
            color: isSpecial ? "#ff758c" : "#ff9f43",
          });
        } else {
          // 近戰 / 坦克直接攻擊
          applyHit(h, target, isSpecial);
        }
      }
    }
  }

  // 更新敵方 1-4 位
  for (const e of enemies) {
    if (!e.alive) continue;
    e.hitFlash = Math.max(0, e.hitFlash - simDt * 4);
    e.lunge = Math.max(0, e.lunge - simDt * 5);

    const { target, dist } = findNearestTarget(e, heroes);
    if (!target) continue;

    if (dist > e.range) {
      e.x -= e.moveSpeed * simDt;
      e.walkPhase += simDt * 12;
    } else {
      e.atkTimer += simDt;
      const cooldown = 1 / e.attSpeed;
      if (e.atkTimer >= cooldown) {
        e.atkTimer = 0;
        e.lunge = 1;
        const isSpecial = e.energy >= e.maxEnergy;
        if (isSpecial) {
          e.energy = 0;
        } else {
          e.energy = Math.min(e.maxEnergy, e.energy + e.energyGain);
        }
        applyHit(e, target, isSpecial);
      }
    }
  }

  // 更新飛行道具 (遠攻箭矢)
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (!p.target || !p.target.alive) {
      projectiles.splice(i, 1);
      continue;
    }
    const dx = p.target.x - p.x;
    if (Math.abs(dx) < 0.03) {
      applyHit(p.attacker, p.target, p.isSpecial);
      projectiles.splice(i, 1);
    } else {
      p.x += Math.sign(dx) * p.speed * simDt;
    }
  }

  // 更新粒子
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * simDt;
    pt.y += pt.vy * simDt;
    pt.vy += 0.5 * simDt;
    pt.life -= simDt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  // 更新跳字
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.y -= 0.08 * simDt;
    pop.life -= simDt;
    if (pop.life <= 0) popups.splice(i, 1);
  }

  // 檢查波數結算
  const aliveEnemies = enemies.filter((e) => e.alive).length;
  const aliveHeroes = heroes.filter((h) => h.alive).length;

  if (aliveHeroes === 0) {
    // 我方全滅 -> 記錄最高波次並回到第 1 波重新開始
    if (wave > bestWave) {
      bestWave = wave;
      localStorage.setItem("shadow_wave_best", String(bestWave));
      bestWaveDisplay.textContent = bestWave;
    }
    wave = 1;
    spawnHeroes();
    spawnEnemyWave();
  } else if (aliveEnemies === 0) {
    // 若剛打贏 Boss 波 (每 10 波)，我方存活角色狀態回復滿血
    if (wave % 10 === 0) {
      for (const h of heroes) {
        if (h.alive) {
          h.hp = h.maxHp;
          addPopup(h.x, h.y - 0.16, "BOSS CLEAR! FULL HP", "#52d681", 16);
          spawnParticles(h.x, h.y - 0.08, "#8ef5b0", 8);
        }
      }
    }

    // 敵方全滅 -> 下一波
    wave += 1;
    if (wave > bestWave) {
      bestWave = wave;
      localStorage.setItem("shadow_wave_best", String(bestWave));
      bestWaveDisplay.textContent = bestWave;
    }
    for (const h of heroes) {
      if (h.alive) h.x = h.startX;
    }
    spawnEnemyWave();
  }

  updateHeroCards();
}

function gainExp(amount) {
  exp += amount;
  while (exp >= nextExp) {
    exp -= nextExp;
    level += 1;
    nextExp = Math.floor(30 * Math.pow(1.15, level - 1));
    levelDisplay.textContent = `Lv.${level}`;

    // 每升 1 級，全體能力微幅上升 5%
    const levelScale = Math.pow(1.05, level - 1);
    heroes.forEach((h, idx) => {
      const tpl = HERO_TEMPLATES[idx];
      const oldMaxHp = h.maxHp;
      h.maxHp = Math.round(tpl.hp * levelScale);
      h.att = Math.round(tpl.att * levelScale);
      h.def = Math.round(tpl.def * levelScale);
      if (h.alive) {
        h.hp = Math.min(h.maxHp, h.hp + (h.maxHp - oldMaxHp));
        addPopup(h.x, h.y - 0.18, `LV.${level} (+5%)`, "#ffd43b", 15);
      }
    });
    renderHeroCards();
  }
}

function applyHit(attacker, defender, isSpecial) {
  if (!defender.alive) return;
  const res = calculateDamage(attacker, defender, isSpecial);
  const dir = attacker.team === "hero" ? 1 : -1;

  if (isSpecial) {
    attacker.actionState = "ult";
    attacker.actionTimer = 0.75;
    attacker.actionDuration = 0.75;
    if (attacker.species === "bear") {
      addPopup(attacker.x, attacker.y - 0.18, "★熊熊重擊！", "#ffd43b", 20);
    }
  } else if (res.isCrit) {
    attacker.actionState = "crit";
    attacker.actionTimer = 0.45;
    attacker.actionDuration = 0.45;
  } else {
    attacker.actionState = "attack";
    attacker.actionTimer = 0.35;
    attacker.actionDuration = 0.35;
  }

  if (res.dodged) {
    addPopup(defender.x, defender.y - 0.14, "DODGE!", "#74c0fc", 16);
    return;
  }

  defender.hp = Math.max(0, defender.hp - res.damage);
  defender.hitFlash = 1;

  const effectType = isSpecial ? "ult" : res.isCrit ? "crit" : "normal";
  spawnSlashEffect(defender.x, defender.y - 0.06, dir, effectType);
  if (isSpecial) screenShake = 14;
  else if (res.isCrit) screenShake = Math.max(screenShake, 7);

  const popColor = isSpecial ? "#ff5c8a" : res.isCrit ? "#ffd43b" : "#ffffff";
  const popText = isSpecial ? `★${res.damage}!` : res.isCrit ? `CRIT ${res.damage}` : `${res.damage}`;
  addPopup(defender.x, defender.y - 0.14, popText, popColor, res.isCrit || isSpecial ? 24 : 18);
  spawnParticles(defender.x, defender.y - 0.06, isSpecial ? "#ff85a2" : "#ffe066", isSpecial ? 16 : res.isCrit ? 10 : 5);

  if (defender.hp <= 0) {
    defender.alive = false;
    if (defender.team === "enemy") {
      kills += 1;
      killsDisplay.textContent = kills;
      gainExp(defender.isBoss ? 50 : 12);
    }
  }
}

// ==========================================
// 4. 超萌 2D 動物繪製 (Canvas)
// ==========================================
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * window.devicePixelRatio;
  canvas.height = rect.height * window.devicePixelRatio;
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function drawCuteUnit(u, w, h) {
  if (!u.alive) return;
  const cx = u.x * w + (u.team === "hero" ? u.lunge * 14 : -u.lunge * 14);
  const bounce = Math.abs(Math.sin(u.walkPhase)) * 5;
  const cy = u.y * h - bounce;
  const scale = u.isBoss ? 1.55 : 1.0;
  const r = 24 * scale;

  ctx.save();
  ctx.translate(cx, cy - r);

  // 腳底陰影
  ctx.fillStyle = "rgba(74, 53, 72, 0.18)";
  ctx.beginPath();
  ctx.ellipse(0, r + bounce, r * 0.85, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (u.team === "hero") {
    let img =
      u.id === "tank"
        ? bearTankImg
        : u.id === "melee"
        ? catMeleeImg
        : u.id === "ranged"
        ? bunnyRangedImg
        : catHealerImg;
    let extraX = 0;
    let extraY = 0;
    let rot = 0;
    let scaleX = 1;
    let scaleY = 1;
    const p = u.actionDuration > 0 ? Math.min(1, Math.max(0, 1 - u.actionTimer / u.actionDuration)) : 1;

    if (u.actionState === "ult") {
      if (u.id === "tank") img = bearUltImg;
      // 大招：高高躍起蓄力 -> 猛力前衝砸下 -> 震撼落地擠壓
      if (p < 0.35) {
        const up = p / 0.35;
        extraY = -62 * up;
        extraX = -10 * up;
        rot = -0.22 * up + Math.sin(p * 70) * 0.06;
        scaleX = 1.08 + 0.14 * up;
        scaleY = 1.08 + 0.14 * up;
      } else if (p < 0.65) {
        const slam = (p - 0.35) / 0.30;
        extraY = -62 * (1 - slam);
        extraX = -10 + 55 * slam;
        rot = -0.22 + 0.52 * slam;
        scaleX = 1.32;
        scaleY = 0.78;
      } else {
        const rec = (p - 0.65) / 0.35;
        extraX = 45 * (1 - rec);
        rot = 0.30 * (1 - rec);
        scaleX = 1.20 - 0.20 * rec;
        scaleY = 0.85 + 0.15 * rec;
      }

      // 大招華麗光芒爆發 + 旋轉光線
      const glow = ctx.createRadialGradient(extraX, -r * 0.4 + extraY, 10, extraX, -r * 0.4 + extraY, 90 * scale);
      glow.addColorStop(0, "rgba(255, 230, 90, 0.92)");
      glow.addColorStop(0.45, "rgba(255, 110, 160, 0.55)");
      glow.addColorStop(0.75, "rgba(31, 184, 154, 0.3)");
      glow.addColorStop(1, "rgba(255, 215, 70, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(extraX, -r * 0.4 + extraY, 90 * scale, 0, Math.PI * 2);
      ctx.fill();

      // 放射狀光芒線條
      ctx.save();
      ctx.translate(extraX, -r * 0.4 + extraY);
      ctx.rotate(p * 4);
      ctx.strokeStyle = "rgba(255, 245, 160, 0.75)";
      ctx.lineWidth = 3;
      for (let ray = 0; ray < 8; ray++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(24 * scale, 0);
        ctx.lineTo(75 * scale, 0);
        ctx.stroke();
      }
      ctx.restore();
    } else if (u.actionState === "crit") {
      if (u.id === "tank") img = bearCritImg;
      // 爆擊：大幅度拋物線躍起 + 猛烈前傾重擊
      const arc = Math.sin(p * Math.PI);
      extraY = -42 * arc;
      extraX = 36 * arc;
      rot = 0.38 * arc;
      scaleX = 1 + 0.22 * arc;
      scaleY = 1 - 0.14 * arc;
    } else if (u.actionState === "attack") {
      if (u.id === "tank") img = bearAttackImg;
      // 普攻：明顯後拉蓄力 -> 大步前衝揮擊 -> 回正
      if (p < 0.22) {
        const w = p / 0.22;
        extraX = -14 * w;
        rot = -0.18 * w;
      } else if (p < 0.62) {
        const strike = (p - 0.22) / 0.40;
        extraX = -14 + 54 * strike;
        rot = -0.18 + 0.48 * strike;
        scaleX = 1.22;
        scaleY = 0.86;
      } else {
        const back = (p - 0.62) / 0.38;
        extraX = 40 * (1 - back);
        rot = 0.30 * (1 - back);
      }
    } else {
      // 待機/走路呼吸感
      const breath = Math.sin(performance.now() * 0.006);
      scaleX = 1 + breath * 0.03;
      scaleY = 1 - breath * 0.03;
    }

    const spriteSize = 86 * scale;
    if (img.complete && img.naturalWidth > 0) {
      // 多重動作殘影 (爆擊 2 層、大招 3 層)
      if (u.actionState === "crit" || u.actionState === "ult") {
        const ghosts = u.actionState === "ult" ? 3 : 2;
        for (let g = ghosts; g >= 1; g--) {
          ctx.save();
          ctx.globalAlpha = 0.28 / g;
          ctx.translate(extraX - g * 16, extraY - g * 5);
          ctx.rotate(rot * (1 - g * 0.2));
          ctx.scale(scaleX, scaleY);
          ctx.drawImage(img, -spriteSize / 2, -spriteSize + r, spriteSize, spriteSize);
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(extraX, extraY);
      ctx.rotate(rot);
      ctx.scale(scaleX, scaleY);
      if (u.hitFlash > 0.2) ctx.globalAlpha = 0.65;
      ctx.drawImage(img, -spriteSize / 2, -spriteSize + r, spriteSize, spriteSize);
      ctx.restore();
    }

    // 頭頂血條
    const barW = 54 * scale;
    const barY = -spriteSize + r + extraY - 12;
    ctx.fillStyle = "rgba(60, 40, 55, 0.65)";
    ctx.fillRect(-barW / 2, barY, barW, 6);
    ctx.fillStyle = "#52d681";
    ctx.fillRect(-barW / 2, barY, barW * (u.hp / u.maxHp), 6);

    ctx.restore();
    return;
  }

  // 耳朵 (其他物種)
  ctx.fillStyle = u.hitFlash > 0.2 ? "#fff" : u.earColor;
  if (u.species === "cat" || u.species === "fox") {
    // 尖尖貓耳
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.4);
    ctx.lineTo(-r * 0.9, -r * 1.15);
    ctx.lineTo(-r * 0.2, -r * 0.8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 0.4);
    ctx.lineTo(r * 0.9, -r * 1.15);
    ctx.lineTo(r * 0.2, -r * 0.8);
    ctx.fill();
  } else if (u.species === "bunny") {
    // 長長兔耳
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 1.2, 6 * scale, 16 * scale, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.38, -r * 1.2, 6 * scale, 16 * scale, 0.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (u.species === "dog") {
    // 垂垂狗耳
    ctx.beginPath();
    ctx.ellipse(-r * 0.85, -r * 0.15, 7 * scale, 13 * scale, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.85, -r * 0.15, 7 * scale, 13 * scale, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 圓滾滾身體
  ctx.fillStyle = u.hitFlash > 0.2 ? "#ffffff" : u.color;
  ctx.strokeStyle = "#5c4359";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Boss 皇冠
  if (u.isBoss) {
    ctx.fillStyle = "#ffd43b";
    ctx.beginPath();
    ctx.moveTo(-16, -r - 2);
    ctx.lineTo(-10, -r - 18);
    ctx.lineTo(0, -r - 8);
    ctx.lineTo(10, -r - 18);
    ctx.lineTo(16, -r - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 可愛眼睛與腮紅
  const dir = u.team === "hero" ? 1 : -1;
  ctx.fillStyle = "#3d2b3d";
  ctx.beginPath();
  ctx.arc(-6 * scale + dir * 3, -3 * scale, 3 * scale, 0, Math.PI * 2);
  ctx.arc(8 * scale + dir * 3, -3 * scale, 3 * scale, 0, Math.PI * 2);
  ctx.fill();

  // 腮紅
  ctx.fillStyle = "rgba(255, 118, 158, 0.55)";
  ctx.beginPath();
  ctx.ellipse(-10 * scale + dir * 3, 4 * scale, 4.5 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(12 * scale + dir * 3, 4 * scale, 4.5 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 頭頂血條
  const barW = 48 * scale;
  const barY = -r - (u.isBoss ? 28 : 16);
  ctx.fillStyle = "rgba(60, 40, 55, 0.65)";
  ctx.fillRect(-barW / 2, barY, barW, 6);
  ctx.fillStyle = u.team === "hero" ? "#52d681" : "#ff5c77";
  ctx.fillRect(-barW / 2, barY, barW * (u.hp / u.maxHp), 6);

  ctx.restore();
}

function drawDetailedBackground(w, h) {
  const groundY = 0.74 * h;

  // 1. 夢幻漸層天空與柔光太陽
  const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
  skyGrad.addColorStop(0, "#9fd8ff");
  skyGrad.addColorStop(0.55, "#ffd9ec");
  skyGrad.addColorStop(1, "#fff1d6");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, groundY);

  // 柔光太陽與光暈
  const sunX = w * 0.78;
  const sunY = h * 0.22;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 130);
  sunGlow.addColorStop(0, "rgba(255, 250, 210, 0.95)");
  sunGlow.addColorStop(0.4, "rgba(255, 225, 190, 0.45)");
  sunGlow.addColorStop(1, "rgba(255, 225, 190, 0)");
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();

  // 2. 遠景山丘與童話城堡剪影
  ctx.fillStyle = "#d9c2e9";
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.quadraticCurveTo(w * 0.22, groundY - 95, w * 0.48, groundY - 30);
  ctx.quadraticCurveTo(w * 0.75, groundY - 110, w, groundY - 25);
  ctx.lineTo(w, groundY);
  ctx.closePath();
  ctx.fill();

  // 童話城堡尖塔 (中央偏右)
  const castleX = w * 0.62;
  ctx.fillStyle = "#c7aedc";
  ctx.fillRect(castleX - 45, groundY - 115, 90, 115);
  ctx.fillRect(castleX - 65, groundY - 85, 25, 85);
  ctx.fillRect(castleX + 40, groundY - 85, 25, 85);
  // 尖頂
  ctx.fillStyle = "#b596d1";
  ctx.beginPath();
  ctx.moveTo(castleX - 50, groundY - 115);
  ctx.lineTo(castleX, groundY - 165);
  ctx.lineTo(castleX + 50, groundY - 115);
  ctx.fill();
  // 城堡拱形發光窗
  ctx.fillStyle = "rgba(255, 245, 190, 0.75)";
  ctx.beginPath();
  ctx.arc(castleX, groundY - 65, 12, Math.PI, 0);
  ctx.fillRect(castleX - 12, groundY - 65, 24, 28);
  ctx.fill();

  // 3. 雲朵
  ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
  for (const c of clouds) {
    const cx = c.x * w;
    const cy = c.y * h;
    ctx.beginPath();
    ctx.arc(cx, cy, 22 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 20 * c.s, cy - 6 * c.s, 26 * c.s, 0, Math.PI * 2);
    ctx.arc(cx + 42 * c.s, cy, 20 * c.s, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 中景可愛樹叢與發光小燈籠
  const treePositions = [0.08, 0.24, 0.44, 0.85, 0.94];
  for (const tx of treePositions) {
    const x = tx * w;
    ctx.fillStyle = "#b08968";
    ctx.fillRect(x - 6, groundY - 55, 12, 55);
    ctx.fillStyle = "#95d5b2";
    ctx.beginPath();
    ctx.arc(x, groundY - 70, 32, 0, Math.PI * 2);
    ctx.arc(x - 20, groundY - 55, 22, 0, Math.PI * 2);
    ctx.arc(x + 20, groundY - 55, 22, 0, Math.PI * 2);
    ctx.fill();
    // 掛在樹上的發光小燈籠
    ctx.fillStyle = "#ffe066";
    ctx.beginPath();
    ctx.arc(x + 14, groundY - 38, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 飄浮光點
  for (const m of ambientMotes) {
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(m.phase);
    ctx.fillStyle = "#fff9c4";
    ctx.beginPath();
    ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 6. 細膩前景草地與小花
  const grassGrad = ctx.createLinearGradient(0, groundY, 0, h);
  grassGrad.addColorStop(0, "#9be564");
  grassGrad.addColorStop(1, "#6ec248");
  ctx.fillStyle = grassGrad;
  ctx.fillRect(0, groundY, w, h - groundY);

  ctx.fillStyle = "#7fd64c";
  ctx.fillRect(0, groundY, w, 8);

  // 小花點綴
  const flowerColors = ["#ffb3c6", "#fff3b0", "#bde0fe"];
  for (let i = 0; i < 16; i++) {
    const fx = ((i * 0.065 + 0.03) % 1) * w;
    const fy = groundY + 14 + (i % 3) * 14;
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.beginPath();
    ctx.arc(fx, fy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSlashEffects(w, h) {
  for (const s of slashEffects) {
    const progress = 1 - s.life / s.maxLife;
    const x = s.x * w;
    const y = s.y * h;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s.dir, 1);
    ctx.globalAlpha = Math.max(0, 1 - progress);

    if (s.type === "normal") {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + progress * 14, -0.9, 0.9);
      ctx.stroke();
    } else if (s.type === "crit") {
      ctx.strokeStyle = "#ffd43b";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 32 + progress * 24, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(4, 0, 22 + progress * 18, -0.8, 0.8);
      ctx.stroke();
    } else if (s.type === "ult") {
      // 大招：發光衝擊環 + 巨型雙重斬擊波
      ctx.strokeStyle = "#ff5c8a";
      ctx.lineWidth = 8 * (1 - progress * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, 20 + progress * 65, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#ffd43b";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 40 + progress * 45, -1.3, 1.3);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function draw() {
  const w = canvas.width / window.devicePixelRatio;
  const h = canvas.height / window.devicePixelRatio;

  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (screenShake > 0.2) {
    const sx = (Math.random() - 0.5) * screenShake;
    const sy = (Math.random() - 0.5) * screenShake;
    ctx.translate(sx, sy);
  }

  drawDetailedBackground(w, h);

  // 畫角色
  for (const hero of heroes) drawCuteUnit(hero, w, h);
  for (const enemy of enemies) drawCuteUnit(enemy, w, h);

  // 畫戰鬥動作特效 (平A / 爆擊 / 大招)
  drawSlashEffects(w, h);

  // 畫飛行道具
  for (const p of projectiles) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 畫粒子
  for (const pt of particles) {
    ctx.globalAlpha = pt.life / pt.maxLife;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x * w, pt.y * h, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 畫傷害/治療跳字
  for (const pop of popups) {
    ctx.globalAlpha = pop.life / pop.maxLife;
    ctx.font = `900 ${pop.size}px sans-serif`;
    ctx.textAlign = "center";
    ctx.strokeStyle = "#4a3548";
    ctx.lineWidth = 3;
    ctx.strokeText(pop.text, pop.x * w, pop.y * h);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x * w, pop.y * h);
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

// ==========================================
// 5. 底部隊伍卡片 UI 同步
// ==========================================
function renderHeroCards() {
  heroCardsEl.innerHTML = heroes
    .map(
      (h, idx) => `
      <div class="hero-card" id="card-${idx}">
        <div class="hero-card-header">
          <span>${h.name}</span>
          <span class="role-tag">${h.role}</span>
        </div>
        <div class="bar-wrap"><div class="hp-bar" id="hp-${idx}" style="width:100%"></div></div>
        <div class="bar-wrap"><div class="en-bar" id="en-${idx}" style="width:0%"></div></div>
        <div class="hero-mini-stats">
          <span>ATT ${h.att}</span>
          <span>DEF ${h.def}</span>
          <span>閃避 ${Math.round(h.dodge * 100)}%</span>
        </div>
      </div>`
    )
    .join("");
}

function updateHeroCards() {
  heroes.forEach((h, idx) => {
    const card = document.getElementById(`card-${idx}`);
    const hpEl = document.getElementById(`hp-${idx}`);
    const enEl = document.getElementById(`en-${idx}`);
    if (!card || !hpEl || !enEl) return;
    card.classList.toggle("dead", !h.alive);
    hpEl.style.width = `${(h.hp / h.maxHp) * 100}%`;
    enEl.style.width = `${(h.energy / h.maxEnergy) * 100}%`;
  });
}

// 控制按鈕
speedBtn.addEventListener("click", () => {
  speedMultiplier = speedMultiplier === 1 ? 2 : speedMultiplier === 2 ? 3 : 1;
  speedBtn.textContent = `${speedMultiplier}x`;
});

pauseBtn.addEventListener("click", () => {
  isPaused = !isPaused;
  pauseBtn.textContent = isPaused ? "繼續" : "暫停";
});

resetBtn.addEventListener("click", () => {
  wave = 1;
  kills = 0;
  killsDisplay.textContent = 0;
  spawnHeroes();
  spawnEnemyWave();
});

function renderStatusModal() {
  statusGrid.innerHTML = heroes
    .map(
      (h) => `
      <div class="status-card">
        <h3><span>${h.name}</span><span class="role-tag">${h.role}</span></h3>
        <div class="status-row"><span>HP (生命)</span><span>${h.hp} / ${h.maxHp}</span></div>
        <div class="status-row"><span>ATT (攻擊)</span><span>${h.att}</span></div>
        <div class="status-row"><span>DEF (防禦)</span><span>${h.def}</span></div>
        <div class="status-row"><span>DODGE (閃避)</span><span>${Math.round(h.dodge * 100)}%</span></div>
        <div class="status-row"><span>攻速 (att-speed)</span><span>${h.attSpeed}/s</span></div>
        <div class="status-row"><span>爆擊率</span><span>${Math.round(h.critRate * 100)}%</span></div>
        <div class="status-row"><span>爆擊倍率 (burst)</span><span>${h.burst}x</span></div>
        <div class="status-row"><span>ENERGY (能量)</span><span>${h.energy} / ${h.maxEnergy}</span></div>
        <div class="status-row"><span>能量匯集</span><span>+${h.energyGain}/次</span></div>
        <div class="status-row"><span>大招倍率</span><span>${h.specialAttRate}x</span></div>
      </div>`
    )
    .join("");
}

statusBtn.addEventListener("click", () => {
  renderStatusModal();
  statusModal.classList.remove("hidden");
});

closeStatusBtn.addEventListener("click", () => {
  statusModal.classList.add("hidden");
});

// 啟動主迴圈
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

spawnHeroes();
spawnEnemyWave();
requestAnimationFrame(loop);
