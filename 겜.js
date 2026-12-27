// ===== 겜.js: 설정 · 캐릭터 · 공통 함수 =====
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const startOverlay = document.getElementById('startOverlay');
const practiceModeBtn = document.getElementById('practiceModeBtn');
const bossModeBtn = document.getElementById('bossModeBtn');
const twoPModeBtn = document.getElementById('twoPModeBtn');
const restartBtn = document.getElementById('restartBtn');
canvas.width = 1060;
canvas.height = 560;

const GROUND_Y = 472;
const GRAVITY = 0.72;
const COMBO_WINDOW_FRAMES = 95;
const keys = {};
let gameMode = 'practice';
let isGameStarted = false;

// 기술 모양 만들기: 데미지, 거리, 위치, 높이, 밀림, 색, 빛, 동작
const spec = (damage, reach, offsetY, height, knockback, color, glow, motion) =>
    ({ damage, reach, offsetY, height, knockback, color, glow, motion });

const dashSpec = spec(12, 58, 24, 28, 20, 'rgba(52,211,153,0.96)', '#10b981', 'dash_punch');
const ultSpec = spec(40, 0, 12, 68, 42, 'rgba(251,113,133,0.98)', '#f43f5e', 'ultimate');

const SKILLS = {
    punch: {
        stand: spec(7, 48, 20, 22, 10, 'rgba(125,211,252,0.95)', '#38bdf8', 'punch'),
        crouch: spec(6, 52, 36, 18, 8, 'rgba(56,189,248,0.95)', '#0ea5e9', 'low_punch'),
        duration: 9, cooldown: 11, dashSpeed: 0, ultCost: 0
    },
    kick: {
        stand: spec(13, 68, 26, 30, 24, 'rgba(251,191,36,0.96)', '#f59e0b', 'kick'),
        crouch: spec(12, 76, 45, 20, 20, 'rgba(245,158,11,0.96)', '#fbbf24', 'low_kick'),
        airSlam: spec(17, 82, 16, 54, 28, 'rgba(251,146,60,0.98)', '#f97316', 'air_slam'),
        duration: 14, cooldown: 22, dashSpeed: 0, ultCost: 0
    },
    dash: {
        stand: { ...dashSpec }, crouch: { ...dashSpec },
        duration: 15, cooldown: 28, dashSpeed: 10.5, ultCost: 0
    },
    ult: {
        stand: { ...ultSpec }, crouch: { ...ultSpec },
        duration: 18, cooldown: 50, dashSpeed: 0, ultCost: 100, isUltimate: true
    }
};

const BOSS_MOVES = {
    slam: { damage: 18, reach: 96, offsetY: 28, height: 46, knockback: 28, windup: 18, active: 12,
            recover: 22, cooldown: 42, dashSpeed: 0, color: 'rgba(244,63,94,0.96)', glow: '#e11d48' },
    charge: { damage: 20, reach: 84, offsetY: 24, height: 54, knockback: 34, windup: 16, active: 20,
              recover: 26, cooldown: 68, dashSpeed: 12.2, color: 'rgba(251,146,60,0.98)', glow: '#f97316' },
    barrage: { damage: 15, knockback: 22, windup: 20, active: 10, recover: 28, cooldown: 82,
               dashSpeed: 0, isBarrage: true, color: '#c084fc', glow: '#a855f7' }
};

let p1, p2, projectiles, particles, shockwaves, afterimages, screenShake, hitStop;
let roundNumber, wins, ultCutIn, frameCount, practiceIdleTimer;

function createFighter(slot) {
    const isP1 = slot === 'p1';
    const isBoss = !isP1 && gameMode === 'boss';
    const isDummy = !isP1 && gameMode === 'practice';
    const width = isBoss ? 84 : 56;
    const height = isBoss ? 148 : 110;
    const maxHp = isBoss ? 260 : (isDummy ? 150 : 100);
    return {
        slot, width, height, maxHp, hp: maxHp,
        x: isP1 ? 810 : (isBoss ? 196 : 190),
        y: GROUND_Y - height,
        normalHeight: height,
        crouchHeight: isBoss ? height : 70,
        speed: isP1 || gameMode === '2p' ? 6.4 : (isBoss ? 3.5 : 0),
        color: isP1 ? '#3b82f6' : (isBoss ? '#9333ea' : '#f43f5e'),
        glow: isP1 ? '#60a5fa' : (isBoss ? '#e879f9' : '#fb7185'),
        ult: isP1 || gameMode === '2p' ? 100 : 50, maxUlt: 100,
        facing: isP1 ? -1 : 1,
        isJumping: false, isAirSlamming: false, isBlocking: false, isCrouching: false,
        ultShieldTimer: 0, velocityY: 0, attackTimer: 0, activeAttack: null,
        hasHitThisAttack: false, hitFlash: 0,
        lastHitSkill: null, lastHitTime: 0, comboCount: 0, comboTimer: 0,
        comboBanner: { text: '', sub: '', timer: 0, color: '#ffd166', motion: null },
        cooldowns: { punch: 0, kick: 0, dash: 0, ult: 0 },
        maxCooldowns: { punch: 11, kick: 22, dash: 28, ult: 50 },
        aiState: 'approach', aiTimer: 16, activeMove: null,
        aiCooldowns: { slam: 10, charge: 25, barrage: 35 }
    };
}

function resetMatch(keepScore = true) {
    if (!keepScore) { roundNumber = 1; wins = { p1: 0, p2: 0 }; }
    else roundNumber += 1;
    p1 = createFighter('p1');
    p2 = createFighter('p2');
    projectiles = []; particles = []; shockwaves = []; afterimages = [];
    screenShake = 0; hitStop = 0; frameCount = 0; practiceIdleTimer = 0;
    ultCutIn = { timer: 0, maxTimer: 26, title: '' };
    restartBtn.style.display = 'none';
}
resetMatch(false);

function startGame(mode) {
    gameMode = mode;
    isGameStarted = true;
    startOverlay.style.display = 'none';
    resetMatch(false);
}
practiceModeBtn.addEventListener('click', () => startGame('practice'));
bossModeBtn.addEventListener('click', () => startGame('boss'));
twoPModeBtn.addEventListener('click', () => startGame('2p'));

function activateBossUltShield() {
    if (gameMode !== 'boss' || p2.hp <= 0) return;
    p2.ultShieldTimer = 42;
    p2.facing = p1.x >= p2.x ? 1 : -1;
    spawnShockwave(p2.x + p2.width / 2, p2.y + p2.height / 2, '#c084fc', 120, 5);
}

function spawnShockwave(x, y, color, maxRadius = 85, lineWidth = 4) {
    shockwaves.push({ x, y, radius: 8, maxRadius, lineWidth, alpha: 0.95, color });
}

function spawnAfterimage(c, color) {
    afterimages.push({ x: c.x, y: c.y, width: c.width, height: c.height, alpha: 0.45, color });
}

function setComboBanner(attacker, text, sub, color = '#ffd166', motion = null) {
    attacker.comboBanner = { text, sub, timer: 90, color, motion };
}

function evaluateCombo() {} // 내용은 콤.js에서 채웁니다

function spawnParticles(x, y, color, count = 12, speedScale = 1) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (1.8 + Math.random() * 5.2) * speedScale;
        particles.push({ x, y, color, alpha: 1, size: 3 + Math.random() * 5.5,
                         vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.8 });
    }
}

function getMeleeBox(attacker) {
    const active = attacker.activeAttack;
    if (!active || active.skillType === 'ult') return null;
    const reach = active.spec.reach;
    const x = attacker.facing === 1 ? attacker.x + attacker.width : attacker.x - reach;
    return { x, y: attacker.y + active.spec.offsetY, width: reach, height: active.spec.height };
}

function getBossMeleeBox() {
    const move = p2.activeMove;
    if (!move || move.isBarrage) return null;
    const x = p2.facing === 1 ? p2.x + p2.width : p2.x - move.reach;
    return { x, y: p2.y + move.offsetY, width: move.reach, height: move.height };
}

function rectsOverlap(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x &&
           a.y < b.y + b.height && a.y + a.height > b.y;
}

// ===== 겜2.js: 공격 · 데미지 · 이동 · 보스 · 화면 · 조작 =====
const clampX = f => { f.x = Math.max(0, Math.min(canvas.width - f.width, f.x)); };
const midX = f => f.x + f.width / 2;
const midY = f => f.y + f.height / 2;

function stand(f) {
    if (!f.isCrouching) return;
    f.y += f.height - f.normalHeight;
    f.height = f.normalHeight;
    f.isCrouching = false;
}

function triggerSkill(f, opp, type) {
    const skill = SKILLS[type];
    if (!isGameStarted || p1.hp <= 0 || p2.hp <= 0 || f.isBlocking) return;
    const combo = f.comboCount >= 1 && f.comboTimer > 0 && frameCount - f.lastHitTime <= COMBO_WINDOW_FRAMES;
    if (combo ? f.cooldowns[type] > 6 : (f.cooldowns[type] > 0 || f.attackTimer > 0)) return;
    if (f.ult < skill.ultCost) return;
    f.cooldowns[type] = skill.cooldown;
    f.hasHitThisAttack = false;

    if (type === 'kick' && f.isJumping) {
        f.isAirSlamming = true;
        f.velocityY = 18.5;
        f.attackTimer = 26;
        f.activeAttack = { skillType: type, spec: skill.airSlam, wasCrouching: false, dashSpeed: 0 };
        return;
    }
    if (type === 'ult') {
        f.ult -= skill.ultCost;
        stand(f);
        ultCutIn = { timer: 26, maxTimer: 26, title: (f.slot === 'p1' ? 'P1' : 'P2') + ' HYPER WAVE!' };
        projectiles.push({ owner: f.slot, x: f.facing === 1 ? f.x + f.width + 8 : f.x - 138, y: f.y + 8,
            width: 130, height: 82, vx: f.facing * 15, damage: skill.stand.damage,
            knockback: skill.stand.knockback, color: '#fb7185', isUltimate: true });
        screenShake = 12;
        activateBossUltShield();
    }
    const s = f.isCrouching ? skill.crouch : skill.stand;
    f.activeAttack = { skillType: type, spec: s, wasCrouching: f.isCrouching, dashSpeed: skill.dashSpeed };
    f.attackTimer = skill.duration;
}

function applyDamage(att, def, damage, knock, dir, type, crouch, isUlt) {
    if (gameMode === 'boss' && def === p2 && isUlt) {
        activateBossUltShield();
        setComboBanner(p2, 'ULT SHIELD BLOCK!', '보스가 궁극기를 방어했습니다', '#c084fc');
        return;
    }
    const blocked = gameMode !== '2p' && def.isBlocking && def.facing !== dir;
    const c = att ? evaluateCombo(att, type, crouch, frameCount) : null;
    if (c) { damage += c.bonusDamage; knock += c.bonusKnockback; }
    if (blocked) { damage = Math.max(1, Math.round(damage * 0.1)); knock *= 0.45; }

    const practice = gameMode === 'practice' && def === p2;
    def.hp = Math.max(practice ? 1 : 0, def.hp - damage);
    if (practice) practiceIdleTimer = 85;
    def.hitFlash = 8;
    def.x += dir * knock;
    clampX(def);
    def.ult = Math.min(100, def.ult + (blocked ? 6 : 14));
    screenShake = Math.min(20, damage * 0.6);
    hitStop = blocked ? 1 : 4;

    if (att && !blocked) {
        att.comboCount++;
        att.comboTimer = 140;
        if (c.label) setComboBanner(att, c.label, c.sub, c.color);
        if (!isUlt) att.ult = Math.min(100, att.ult + Math.max(8, damage * 1.4));
    }
    const color = blocked ? '#67e8f9' : '#ffd166';
    spawnShockwave(midX(def), midY(def), color);
    spawnParticles(midX(def), midY(def), color);
    if (def.hp <= 0) {
        wins[def === p1 ? 'p2' : 'p1']++;
        restartBtn.style.display = 'block';
    }
}

function updateManualFighter(f, opp, ctl) {
    const busy = f.attackTimer > 0;
    f.isBlocking = gameMode !== '2p' && !!ctl.guard && !!keys[ctl.guard] && !f.isJumping && !busy;
    if (!busy) {
        const down = !!keys[ctl.down] && !f.isJumping && !f.isBlocking;
        if (down !== f.isCrouching) {
            const h = down ? f.crouchHeight : f.normalHeight;
            f.y += f.height - h;
            f.height = h;
            f.isCrouching = down;
        }
    }
    if (busy && f.activeAttack.dashSpeed > 0 && !f.isJumping) {
        f.x += f.facing * f.activeAttack.dashSpeed;
        spawnAfterimage(f, '#34d399');
    } else if (!busy && !f.isBlocking) {
        const v = f.isCrouching ? f.speed * 0.48 : f.speed;
        if (keys[ctl.right]) { f.facing = 1; f.x += v; }
        if (keys[ctl.left]) { f.facing = -1; f.x -= v; }
    }
    clampX(f);
    if (keys[ctl.up] && !f.isJumping && !f.isBlocking && !busy) {
        f.isJumping = true;
        f.velocityY = -14.8;
    }
    if (f.isJumping) {
        f.velocityY += GRAVITY * (f.isAirSlamming ? 1.45 : 1);
        f.y += f.velocityY;
        if (f.y >= GROUND_Y - f.height) {
            f.y = GROUND_Y - f.height;
            f.isJumping = false;
            f.velocityY = 0;
            if (f.isAirSlamming) {
                f.isAirSlamming = false;
                spawnShockwave(midX(f), GROUND_Y, '#fb923c', 145, 5);
                const box = { x: f.facing === 1 ? f.x - 16 : f.x - 76, y: GROUND_Y - 64, width: f.width + 92, height: 64 };
                if (!f.hasHitThisAttack && rectsOverlap(box, opp)) {
                    f.hasHitThisAttack = true;
                    applyDamage(f, opp, SKILLS.kick.airSlam.damage, SKILLS.kick.airSlam.knockback, f.facing, 'kick', false, false);
                }
            }
        }
    }
    const a = f.activeAttack;
    if (busy && a && !f.hasHitThisAttack) {
        const box = getMeleeBox(f);
        if (box && rectsOverlap(box, opp)) {
            f.hasHitThisAttack = true;
            applyDamage(f, opp, a.spec.damage, a.spec.knockback, f.facing, a.skillType, a.wasCrouching, false);
        }
    }
    if (f.attackTimer > 0 && --f.attackTimer === 0) { f.activeAttack = null; f.isAirSlamming = false; }
    for (const k in f.cooldowns) if (f.cooldowns[k] > 0) f.cooldowns[k]--;
    if (f.hitFlash > 0) f.hitFlash--;
    if (f.comboTimer > 0 && --f.comboTimer === 0) { f.comboCount = 0; f.lastHitSkill = null; }
}

function updateDummy() {
    p2.facing = p1.x >= p2.x ? 1 : -1;
    if (p2.hitFlash > 0) p2.hitFlash--;
    if (practiceIdleTimer > 0) practiceIdleTimer--;
    else p2.hp = Math.min(p2.maxHp, p2.hp + 1.2);
}

function updateBossAi() {
    const b = p2, rage = b.hp <= b.maxHp * 0.5, dx = p1.x - b.x, dist = Math.abs(dx);
    if (b.ultShieldTimer > 0) b.ultShieldTimer--;
    if (b.hitFlash > 0) b.hitFlash--;
    for (const k in b.aiCooldowns) if (b.aiCooldowns[k] > 0) b.aiCooldowns[k]--;
    const start = key => {
        const m = BOSS_MOVES[key];
        b.activeMove = { ...m, damage: Math.round(m.damage * (rage ? 1.2 : 1)) };
        b.aiCooldowns[key] = Math.round(m.cooldown * (rage ? 0.78 : 1));
        b.aiState = 'windup';
        b.aiTimer = rage ? Math.max(10, m.windup - 4) : m.windup;
        b.hasHitThisAttack = false;
    };
    const m = b.activeMove;
    if (b.aiState === 'approach') {
        b.facing = dx >= 0 ? 1 : -1;
        const c = b.aiCooldowns, r = Math.random();
        if (dist <= 125 && c.slam === 0) start('slam');
        else if (dist >= 140 && dist <= 450 && c.charge === 0 && r < 0.1) start('charge');
        else if (dist >= 210 && c.barrage === 0 && r < 0.1) start('barrage');
        else if (dist > 95) b.x += b.facing * b.speed * (rage ? 1.28 : 1);
    } else if (b.aiState === 'windup') {
        if (--b.aiTimer <= 0) {
            b.aiState = 'attack';
            b.attackTimer = m.active;
            if (m.isBarrage) {
                [-24, 14, 52].forEach((oy, i) => projectiles.push({ owner: 'p2',
                    x: (b.facing === 1 ? b.x + b.width + 8 : b.x - 36) - b.facing * i * 24,
                    y: b.y + 34 + oy * 0.45, width: 32, height: 22, vx: b.facing * (rage ? 12.5 : 10.5),
                    damage: m.damage, knockback: m.knockback, color: m.color }));
                b.hasHitThisAttack = true;
            }
        }
    } else if (b.aiState === 'attack') {
        b.x += b.facing * m.dashSpeed * (rage ? 1.15 : 1);
        const box = getBossMeleeBox();
        if (box && !b.hasHitThisAttack && rectsOverlap(box, p1)) {
            b.hasHitThisAttack = true;
            applyDamage(null, p1, m.damage, m.knockback, b.facing, 'punch', false, false);
        }
        if (--b.attackTimer <= 0) { b.aiState = 'recover'; b.aiTimer = m.recover; }
    } else if (--b.aiTimer <= 0) {
        b.activeMove = null;
        b.aiState = 'approach';
    }
    clampX(b);
}

function updateProjectiles() {
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        p.x += p.vx;
        const def = p.owner === 'p1' ? p2 : p1;
        const att = p.owner === 'p1' ? p1 : (gameMode === '2p' ? p2 : null);
        if (!p.hasHit && def.hp > 0 && rectsOverlap(p, def)) {
            p.hasHit = true; // 한 번만 타격
            applyDamage(att, def, p.damage, p.knockback, Math.sign(p.vx), 'ult', false, !!p.isUltimate);
            if (!p.isUltimate || (gameMode === 'boss' && def === p2)) { projectiles.splice(i, 1); continue; }
        }
        if (p.x + p.width < 0 || p.x > canvas.width) projectiles.splice(i, 1);
    }
}

function updateEffects() {
    for (const p of particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.25; p.alpha -= 0.032; }
    for (const s of shockwaves) { s.radius += (s.maxRadius - s.radius) * 0.22 + 3.5; s.alpha -= 0.055; }
    for (const a of afterimages) a.alpha -= 0.045;
    particles = particles.filter(p => p.alpha > 0);
    shockwaves = shockwaves.filter(s => s.alpha > 0 && s.radius < s.maxRadius);
    afterimages = afterimages.filter(a => a.alpha > 0);
    if (ultCutIn.timer > 0) ultCutIn.timer--;
    for (const f of [p1, p2]) if (f.comboBanner.timer > 0) f.comboBanner.timer--;
}

function box(x, y, w, h, color, alpha = 1) {
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
}
function text(str, x, y, size = 14, color = '#fff', align = 'left') {
    ctx.font = `bold ${size}px sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
}

function drawFighter(f) {
    const boss = gameMode === 'boss' && f === p2;
    if (boss && f.aiState === 'windup') box(f.x - 7, f.y - 7, f.width + 14, f.height + 14, '#ffbe0b', 0.5);
    box(f.x, f.y, f.width, f.height, f.hitFlash > 0 ? '#fff' : f.color);
    box(f.facing === 1 ? f.x + f.width - 20 : f.x + 10, f.y + (f.isCrouching ? 11 : 18), 10, 8, '#fff');
    const hit = f.activeAttack ? getMeleeBox(f) : (boss && f.aiState === 'attack' ? getBossMeleeBox() : null);
    if (hit) box(hit.x, hit.y, hit.width, hit.height, f.activeAttack ? f.activeAttack.spec.color : f.activeMove.color);
    if (f.isBlocking || (boss && f.ultShieldTimer > 0)) {
        ctx.strokeStyle = boss ? '#f0abfc' : '#bae6fd';
        ctx.lineWidth = 4;
        ctx.strokeRect(f.x - 8, f.y - 8, f.width + 16, f.height + 16);
    }
}

function drawBar(f, x, name) {
    box(x, 22, 415, 26, '#3b1016');
    box(x, 22, 415 * f.hp / f.maxHp, 26, f === p1 ? '#22c55e' : '#e11d48');
    box(x, 53, 415, 10, '#0f172a');
    box(x, 53, 415 * f.ult / 100, 10, f.ult >= 100 ? '#fb7185' : '#a855f7');
    text(`${name}  ${Math.ceil(f.hp)} / ${f.maxHp}`, x + 8, 40);
}

function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    g.addColorStop(0, gameMode === 'boss' ? '#12071f' : '#0b1021');
    g.addColorStop(1, gameMode === 'boss' ? '#be123c' : '#4c1d95');
    box(0, 0, canvas.width, GROUND_Y, g);
    box(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y, '#1e2238');
    box(0, GROUND_Y, canvas.width, 4, '#fdf2f8');
    for (const a of afterimages) box(a.x, a.y, a.width, a.height, a.color, a.alpha);
    drawBar(p1, 601, `P1 (승 ${wins.p1})`);
    drawBar(p2, 44, gameMode === 'boss' ? 'BOSS' : gameMode === '2p' ? `P2 (승 ${wins.p2})` : 'DUMMY');
    drawFighter(p1);
    drawFighter(p2);
    for (const p of projectiles) box(p.x, p.y, p.width, p.height, p.color, 0.9);
    for (const s of shockwaves) {
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.lineWidth;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    for (const p of particles) box(p.x, p.y, p.size, p.size, p.color, p.alpha);
    if (ultCutIn.timer > 0) text(ultCutIn.title, 530, 200, 30, '#fda4af', 'center');
    const banner = p1.comboBanner.timer > 0 ? p1.comboBanner : p2.comboBanner;
    if (banner.timer > 0) {
        text(banner.text, 530, 114, 26, banner.color, 'center');
        text(banner.sub, 530, 136, 13, '#fff', 'center');
    }
    if (gameMode !== 'practice' && (p1.hp <= 0 || p2.hp <= 0)) {
        text(p2.hp <= 0 ? 'PLAYER 1 WIN!' : (gameMode === 'boss' ? 'BOSS WIN!' : 'PLAYER 2 WIN!'), 530, 250, 46, '#4ade80', 'center');
    }
}

function gameLoop() {
    frameCount++;
    ctx.save();
    if (screenShake > 0) {
        ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
        screenShake = Math.max(0, screenShake - 0.8);
    }
    draw();
    ctx.restore();
    if (isGameStarted) {
        if (hitStop > 0) hitStop--;
        else if (p1.hp > 0 && p2.hp > 0) {
            updateManualFighter(p1, p2, { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', guard: ' ' });
            if (gameMode === '2p') updateManualFighter(p2, p1, { left: 'a', right: 'd', up: 'w', down: 's' });
            else if (gameMode === 'boss') updateBossAi();
            else updateDummy();
            updateProjectiles();
        }
    }
    updateEffects();
    requestAnimationFrame(gameLoop);
}

// 한글 입력 상태에서도 글자 키를 인식
const keyName = e => e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key;
document.addEventListener('keydown', e => {
    const k = keyName(e);
    keys[k] = true;
    if (k.startsWith('Arrow') || k === ' ' || k === '/') e.preventDefault();
    if (!isGameStarted || e.repeat) return;
    if (k === 'Enter' && gameMode !== 'practice' && (p1.hp <= 0 || p2.hp <= 0)) return resetMatch(true);
    const map = gameMode === '2p'
        ? { ',': [p1, 'punch'], '.': [p1, 'kick'], '/': [p1, 'dash'], '-': [p1, 'ult'],
            e: [p2, 'punch'], r: [p2, 'kick'], t: [p2, 'dash'], y: [p2, 'ult'] }
        : { q: [p1, 'punch'], w: [p1, 'kick'], e: [p1, 'dash'], r: [p1, 'ult'] };
    if (map[k]) {
        const f = map[k][0];
        triggerSkill(f, f === p1 ? p2 : p1, map[k][1]);
    }
});
document.addEventListener('keyup', e => { keys[keyName(e)] = false; });
restartBtn.addEventListener('click', () => resetMatch(true));
window.addEventListener('load', gameLoop); // 모든 js를 읽은 뒤 시작