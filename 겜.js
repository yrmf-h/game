// ===== 겜.js: 설정 · 루프 · 판정 · 애니풍 렌더 · UI/툴팁 통합 =====
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const startOverlay = document.getElementById('startOverlay');
const practiceModeBtn = document.getElementById('practiceModeBtn');
const bossModeBtn = document.getElementById('bossModeBtn');
const twoPModeBtn = document.getElementById('twoPModeBtn');
const restartBtn = document.getElementById('restartBtn');
const endActions = document.getElementById('endActions');
const homeBtn = document.getElementById('homeBtn');
const uiTooltip = document.getElementById('uiTooltip');
canvas.width = 1060;
canvas.height = 560;

const GROUND_Y = 472;
const GRAVITY = 0.72;
const COMBO_WINDOW_FRAMES = 95;
const keys = {};
let gameMode = 'practice';
let isGameStarted = false;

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
        duration: 14, cooldown: 34, dashSpeed: 0, ultCost: 0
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
    const maxHp = isBoss ? 400 : (isDummy ? 200 : 200);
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
        knockdownTimer: 0, knockdownMax: 48, launchDir: 1,
        launchVx: 0, launchVy: 0, airLaunched: false, landedOnce: false,
        lowKickCooldown: 0,
        lastKickTime: -999, flyingKickArmedTimer: 0, uppercutLockTimer: 0,
        stun: 0,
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
    if (typeof resetBossSwordState === 'function') resetBossSwordState();
    setEndActionsVisible(false);
}
resetMatch(false);

function enterFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
    }
}

function exitFullscreen() {
    if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
    }
}

function startGame(mode) {
    enterFullscreen();
    gameMode = mode;
    isGameStarted = true;
    startOverlay.style.display = 'none';
    resetMatch(false);
    if (typeof resetBossSwordState === 'function') resetBossSwordState();
    if (typeof startAt !== 'undefined') { startAt = performance.now(); endAt = 0; newBest = false; }
}
practiceModeBtn.addEventListener('click', () => startGame('practice'));
const bossGimmickModal = document.getElementById('bossGimmickModal');
const bossGimmickEnterBtn = document.getElementById('bossGimmickEnterBtn');
const bossGimmickCancelBtn = document.getElementById('bossGimmickCancelBtn');

function openBossGimmickGuide() {
    if (!bossGimmickModal) return startGame('boss');
    bossGimmickModal.style.display = 'flex';
    bossGimmickEnterBtn?.focus();
}

function closeBossGimmickGuide() {
    if (bossGimmickModal) bossGimmickModal.style.display = 'none';
}

bossModeBtn.addEventListener('click', openBossGimmickGuide);
bossGimmickEnterBtn?.addEventListener('click', () => {
    closeBossGimmickGuide();
    startGame('boss');
});
bossGimmickCancelBtn?.addEventListener('click', closeBossGimmickGuide);
bossGimmickModal?.addEventListener('click', e => {
    if (e.target === bossGimmickModal) closeBossGimmickGuide();
});
twoPModeBtn.addEventListener('click', () => startGame('2p'));

const clampX = f => { f.x = Math.max(0, Math.min(canvas.width - f.width, f.x)); };

function separateFighters() {
    if (!p1 || !p2) return;
    if (p1.knockdownTimer > 0 || p2.knockdownTimer > 0) return;
    if (p1.airLaunched || p2.airLaunched) return;
    const verticalOverlap = p1.y < p2.y + p2.height - 12 && p1.y + p1.height - 12 > p2.y;
    if (!verticalOverlap) return;

    const overlapX = Math.min(p1.x + p1.width, p2.x + p2.width) - Math.max(p1.x, p2.x);
    if (overlapX <= 0) return;

    const p1Center = p1.x + p1.width / 2;
    const p2Center = p2.x + p2.width / 2;
    const dir = p1Center >= p2Center ? 1 : -1;
    const push = overlapX / 2 + 0.5;

    if (gameMode === 'practice') {
        p1.x += dir * overlapX;
    } else {
        p1.x += dir * push;
        p2.x -= dir * push;
    }
    clampX(p1);
    clampX(p2);
}

const midX = f => f.x + f.width / 2;
const midY = f => f.y + f.height / 2;

function stand(f) {
    if (!f.isCrouching) return;
    f.y += f.height - f.normalHeight;
    f.height = f.normalHeight;
    f.isCrouching = false;
}

function activateBossUltShield() {
    if (gameMode !== 'boss' || p2.hp <= 0) return;
    p2.ultShieldTimer = 42;
    p2.facing = p1.x >= p2.x ? 1 : -1;
    spawnShockwave(midX(p2), midY(p2), '#c084fc', 120, 5);
}

function spawnShockwave(x, y, color, maxRadius = 85, lineWidth = 4) {
    shockwaves.push({ x, y, radius: 8, maxRadius, lineWidth, alpha: 0.95, color });
}

function spawnAfterimage(c, color) {
    afterimages.push({ x: c.x, y: c.y, width: c.width, height: c.height, alpha: 0.45, color });
}

function setComboBanner(attacker, textStr, sub, color = '#ffd166', motion = null) {
    attacker.comboBanner = { text: textStr, sub, timer: 90, color, motion };
}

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
    const hitDir = active.reverseHitbox ? -attacker.facing : attacker.facing;
    const x = hitDir === 1 ? attacker.x + attacker.width : attacker.x - reach;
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

function triggerSkill(f, opp, type) {
    const skill = SKILLS[type];
    if (!isGameStarted || p1.hp <= 0 || p2.hp <= 0 || f.isBlocking || f.knockdownTimer > 0) return;
    if (type === 'kick' && f.isCrouching && !f.isJumping && f.lowKickCooldown > 0) return;

    const combo = typeof isComboActive === 'function'
        ? isComboActive(f)
        : (f.comboCount >= 1 && f.comboTimer > 0 && frameCount - f.lastHitTime <= COMBO_WINDOW_FRAMES);
    if (combo ? f.cooldowns[type] > 10 : (f.cooldowns[type] > 4 || f.attackTimer > 6)) return;
    if (f.ult < skill.ultCost) return;

    f.cooldowns[type] = skill.cooldown;
    if (type === 'kick' && !f.isJumping && typeof recordKickForFlying === 'function') recordKickForFlying(f);
    if (type === 'kick' && f.isCrouching && !f.isJumping) {
        f.lowKickCooldown = 78;
        if (typeof setComboBanner === 'function') setComboBanner(f, 'LEG SWEEP!', '앉아 다리걸기', '#fbbf24', 'low_kick');
    }
    f.hasHitThisAttack = false;

    if (type === 'kick' && f.isJumping && typeof tryJumpKickMove === 'function') {
        const jumpMove = tryJumpKickMove(f, skill);
        if (jumpMove) {
            f.isAirSlamming = jumpMove.isAirSlamming;
            f.velocityY = jumpMove.velocityY;
            f.attackTimer = jumpMove.attackTimer;
            f.activeAttack = jumpMove.activeAttack;
            return;
        }
    }

    if (type === 'punch' && typeof tryComboUppercut === 'function') {
        const uppercutMove = tryComboUppercut(f, type);
        if (uppercutMove) {
            f.activeAttack = {
                skillType: uppercutMove.skillType,
                spec: uppercutMove.spec,
                wasCrouching: uppercutMove.wasCrouching,
                dashSpeed: uppercutMove.dashSpeed
            };
            f.attackTimer = uppercutMove.duration;
            return;
        }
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
    const blocked = def.isBlocking && def.facing !== dir;
    const c = (att && typeof evaluateCombo === 'function') ? evaluateCombo(att, type, crouch, frameCount) : null;
    if (c) { damage += c.bonusDamage; knock += c.bonusKnockback; }
    if (blocked) { damage = Math.max(1, Math.round(damage * 0.1)); knock *= 0.45; }

    const isCounterHit = !blocked && type === 'punch' && (
        def.attackTimer > 0 ||
        (def.activeMove && (def.aiState === 'windup' || def.aiState === 'attack')) ||
        def.isBlocking
    );
    if (isCounterHit) {
        damage = Math.round(damage * 1.35);
        knock = Math.max(knock, 26);
    }

    const practice = gameMode === 'practice' && def === p2;
    def.hp = Math.max(practice ? 1 : 0, def.hp - damage);
    if (practice) practiceIdleTimer = 85;
    def.hitFlash = 8;
    def.ult = Math.min(100, def.ult + (blocked ? 6 : 14));
    screenShake = Math.min(20, damage * 0.6);
    hitStop = blocked ? 1 : (isCounterHit ? 7 : 5);

    const shouldLaunch = !blocked && (isCounterHit || (type === 'kick' && crouch)) && typeof startBackLaunch === 'function';
    if (shouldLaunch) {
        startBackLaunch(def, dir, knock);
        if (att) {
            setComboBanner(
                att,
                isCounterHit ? 'COUNTER K.D!' : 'AIR K.D!',
                isCounterHit ? '주먹 카운터 다운!' : '앉아 발차기 공중 다운',
                isCounterHit ? '#fb7185' : '#fbbf24'
            );
        }
    } else {
        def.x += dir * knock;
        clampX(def);
    }

    if (att && !blocked) {
        if (typeof recordComboHit === 'function') {
            recordComboHit(att, type);
        } else {
            att.lastHitSkill = type;
            att.lastHitTime = frameCount;
            att.comboCount++;
            att.comboTimer = 140;
        }
        if (c && c.label && !shouldLaunch) {
            setComboBanner(att, c.label, c.sub, c.color, c.motion || null);
        }
        if (!isUlt) att.ult = Math.min(100, att.ult + Math.max(8, damage * 1.4));
    }
    const color = blocked ? '#67e8f9' : (isCounterHit ? '#fb7185' : '#ffd166');
    spawnShockwave(midX(def), midY(def), color);
    spawnParticles(midX(def), midY(def), color);
    if (def.hp <= 0) {
        wins[def === p1 ? 'p2' : 'p1']++;
        setEndActionsVisible(true);
    }
}

function updateManualFighter(f, opp, ctl) {
    if (typeof updateBackLaunch === 'function' && updateBackLaunch(f)) return;

    const busy = f.attackTimer > 0;
    f.isBlocking = !!ctl.guard && !!keys[ctl.guard] && !f.isJumping && !busy;
    if (!busy) {
        const down = !!keys[ctl.down] && !f.isJumping && !f.isBlocking;
        if (down !== f.isCrouching) {
            const h = down ? f.crouchHeight : f.normalHeight;
            f.y += f.height - h;
            f.height = h;
            f.isCrouching = down;
        }
    }
    if (busy && f.activeAttack.dashSpeed !== 0 && (!f.isJumping || f.activeAttack.spec?.motion === 'flying_kick')) {
        f.x += f.facing * f.activeAttack.dashSpeed;
        spawnAfterimage(f, f.activeAttack.spec?.motion === 'flying_kick' ? '#fbbf24' : '#34d399');
    } else if (!busy && !f.isBlocking) {
        const v = f.isCrouching ? f.speed * 0.48 : f.speed;
        if (keys[ctl.right]) { f.facing = 1; f.x += v; }
        if (keys[ctl.left]) { f.facing = -1; f.x -= v; }
    }
    clampX(f);
    if (keys[ctl.up] && !f.isJumping && !f.isBlocking && !busy && (f.uppercutLockTimer || 0) === 0) {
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
            const hitDir = a.hitDirection || (a.reverseHitbox ? -f.facing : f.facing);
            applyDamage(f, opp, a.spec.damage, a.spec.knockback, hitDir, a.skillType, a.wasCrouching, false);
        }
    }
    if (f.attackTimer > 0 && --f.attackTimer === 0) { f.activeAttack = null; f.isAirSlamming = false; }
    for (const k in f.cooldowns) if (f.cooldowns[k] > 0) f.cooldowns[k]--;
    if (f.lowKickCooldown > 0) f.lowKickCooldown--;
    if (f.flyingKickArmedTimer > 0) f.flyingKickArmedTimer--;
    if (f.uppercutLockTimer > 0) f.uppercutLockTimer--;
    if (f.hitFlash > 0) f.hitFlash--;
    if (f.stun > 0) f.stun--;
    if (f.comboTimer > 0 && --f.comboTimer === 0) { f.comboCount = 0; f.lastHitSkill = null; }
}

function updateDummy() {
    p2.facing = p1.x >= p2.x ? 1 : -1;
    if (typeof updateBackLaunch === 'function' && updateBackLaunch(p2)) return;
    if (p2.lowKickCooldown > 0) p2.lowKickCooldown--;
    if (p2.hitFlash > 0) p2.hitFlash--;
    if (practiceIdleTimer > 0) practiceIdleTimer--;
    else p2.hp = Math.min(p2.maxHp, p2.hp + 1.2);
}

function updateBossAi() {
    const b = p2, rage = b.hp <= b.maxHp * 0.5, dx = p1.x - b.x, dist = Math.abs(dx);
    if (b.ultShieldTimer > 0) b.ultShieldTimer--;
    for (const k in b.aiCooldowns) if (b.aiCooldowns[k] > 0) b.aiCooldowns[k]--;
    if (typeof updateBackLaunch === 'function' && updateBackLaunch(b)) return;
    if (b.lowKickCooldown > 0) b.lowKickCooldown--;
    if (b.hitFlash > 0) b.hitFlash--;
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
            p.hasHit = true;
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
    const dir = f.facing;
    const cx = f.x + f.width / 2;
    const bottomY = f.y + f.height;
    const isHit = f.hitFlash > 0;

    const groundDist = Math.max(0, GROUND_Y - bottomY);
    const shadowScale = Math.max(0.35, 1 - groundDist / 260);
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y + 3, f.width * 0.65 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (boss && f.aiState === 'windup') {
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(f.x - 10, f.y - 10, f.width + 20, f.height + 20);
        ctx.restore();
    }

    if (f.knockdownTimer > 0 && typeof drawBackLaunchFighter === 'function') {
        drawBackLaunchFighter(f);
        return;
    }

    const ctl = f === p1 ? { left: 'ArrowLeft', right: 'ArrowRight' } : (gameMode === '2p' ? { left: 'a', right: 'd' } : null);
    const moving = !f.isJumping && (
        (ctl && !f.isBlocking && f.attackTimer === 0 && (keys[ctl.left] || keys[ctl.right])) ||
        (boss && f.aiState === 'approach' && Math.abs(p1.x - f.x) > 95) ||
        (f.activeAttack && f.activeAttack.dashSpeed > 0)
    );
    const walk = moving ? Math.sin(frameCount * 0.34) : 0;
    const breath = Math.sin(frameCount * 0.13) * 2.4;
    const atk = f.activeAttack?.spec?.motion || f.activeAttack?.skillType || null;
    const atkRatio = f.attackTimer > 0 ? Math.min(1, f.attackTimer / 14) : 0;

    const mainCol = isHit ? '#ffffff' : f.color;
    const subCol = isHit ? '#f1f5f9' : f.glow;
    const ink = '#090d1a';

    const strokeBone = (x1, y1, x2, y2, r, fill) => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = ink;
        ctx.lineWidth = r * 2 + 5.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = fill;
        ctx.lineWidth = r * 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
    };

    const hipY = bottomY - (f.isCrouching ? f.height * 0.34 : f.height * 0.38);
    const shoulderY = f.y + f.height * (f.isCrouching ? 0.34 : 0.28) + breath * 0.4;
    const headY = f.y + (f.isCrouching ? 16 : 14) + breath * 0.5;
    const lean = atk === 'back_kick' ? -dir * 10 : (f.activeAttack?.dashSpeed > 0 ? dir * 9 : (f.isBlocking ? -dir * 6 : 0));

    ctx.save();
    ctx.shadowColor = f.glow;
    ctx.shadowBlur = isHit ? 28 : 13;

    const scarfWave = Math.sin(frameCount * 0.24 + (f === p1 ? 0 : 2)) * 9;
    ctx.beginPath();
    ctx.moveTo(cx + lean - dir * 5, shoulderY - 2);
    ctx.quadraticCurveTo(cx + lean - dir * 24, shoulderY - 10 + scarfWave, cx + lean - dir * (boss ? 46 : 34), shoulderY + 12 + scarfWave);
    ctx.lineWidth = boss ? 9 : 6.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.lineWidth = boss ? 5 : 3.5;
    ctx.strokeStyle = subCol;
    ctx.stroke();

    strokeBone(cx - dir * 6, hipY, cx - dir * 14 - walk * 13 * dir, bottomY - 6 - Math.max(0, -walk) * 6, boss ? 11 : 8, subCol);

    let footX = cx + dir * 14 + walk * 13 * dir;
    let footY = bottomY - 6 - Math.max(0, walk) * 6;
    if (atk === 'air_slam' || f.isAirSlamming) {
        const p = 1 - Math.min(1, f.attackTimer / 26);
        const arc = Math.sin(p * Math.PI);
        const reach = Math.min(f.activeAttack?.spec?.reach || 82, 98);
        footX = cx + dir * (18 + reach * (0.45 + p * 0.55));
        footY = shoulderY - 12 + arc * 26 + p * (bottomY - shoulderY - 18);
    } else if (atk === 'flying_kick') {
        const reach = Math.min(f.activeAttack.spec.reach + 10, 122);
        footX = cx + dir * reach;
        footY = hipY - 18;
    } else if (atk === 'back_kick') {
        const reach = Math.min(f.activeAttack.spec.reach + 18, 124);
        const kickOut = 0.65 + (1 - atkRatio) * 0.35;
        footX = cx - dir * (reach * kickOut);
        footY = hipY - 6 - (1 - atkRatio) * 14;
    } else if (atk === 'kick' || atk === 'low_kick') {
        const reach = Math.min(f.activeAttack.spec.reach + 14, 118);
        footX = cx + dir * (reach * (0.75 + atkRatio * 0.25));
        footY = atk === 'low_kick' ? bottomY - 14 : hipY - 10;
    }
    strokeBone(cx + dir * 6, hipY, footX, footY, boss ? 12 : 9, mainCol);

    const grad = ctx.createLinearGradient(cx, shoulderY, cx, hipY);
    grad.addColorStop(0, subCol);
    grad.addColorStop(0.55, mainCol);
    grad.addColorStop(1, ink);
    strokeBone(cx, hipY + 2, cx + lean, shoulderY, boss ? 18 : 13, grad);

    const headR = boss ? 18 : 13.5;
    const hx = cx + lean;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(hx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = subCol;
    ctx.beginPath();
    ctx.moveTo(hx - headR * 0.85, headY - 3);
    ctx.lineTo(hx + dir * headR * 0.9, headY - 6);
    ctx.lineTo(hx + dir * headR * 0.35, headY - headR * 1.25);
    ctx.lineTo(hx - dir * headR * 0.2, headY - headR * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    const eyeX = dir === 1 ? hx + 3 : hx - 12;
    ctx.beginPath();
    ctx.moveTo(eyeX, headY - 1);
    ctx.lineTo(eyeX + 9, headY - 3);
    ctx.lineTo(eyeX + 7, headY + 4);
    ctx.closePath();
    ctx.fill();

    strokeBone(cx + lean - dir * 8, shoulderY + 3, cx + lean - dir * 20 + walk * 7, shoulderY + 24, boss ? 9 : 6.5, subCol);

    let handX = cx + lean + dir * 20 - walk * 7;
    let handY = shoulderY + 22;
    const isUppercut = atk === 'uppercut' || (atk === 'punch' && f.isJumping);
    if (isUppercut || atk === 'punch' || atk === 'low_punch' || atk === 'dash_punch' || (boss && f.aiState === 'attack')) {
        const reach = f.activeAttack ? Math.min(f.activeAttack.spec.reach + 6, 98) : 78;
        if (isUppercut) {
            handX = cx + lean + dir * (reach * 0.65);
            handY = headY - 26 - atkRatio * 12;
        } else {
            handX = cx + lean + dir * reach;
            handY = atk === 'low_punch' ? shoulderY + 30 : shoulderY + 4;
        }
    } else if (f.isBlocking) {
        handX = cx + lean + dir * 16;
        handY = headY + 4;
    }
    strokeBone(cx + lean + dir * 6, shoulderY + 3, handX, handY, boss ? 10 : 7.5, mainCol);

    ctx.fillStyle = f.activeAttack?.spec?.glow || '#ffffff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(handX, handY, boss ? 9 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (atk && f.attackTimer > 0) {
        ctx.strokeStyle = f.activeAttack.spec.color;
        ctx.lineWidth = atk === 'back_kick' ? 7 : 5;
        ctx.beginPath();
        const arcDir = atk === 'back_kick' ? -dir : dir;
        const arcX = arcDir === 1 ? f.x + f.width + 26 : f.x - 26;
        const arcY = atk === 'low_kick' ? bottomY - 22 : (atk === 'back_kick' ? hipY - 6 : f.y + f.height * 0.45);
        ctx.arc(arcX, arcY, atk === 'back_kick' ? 40 : 34, arcDir === 1 ? -0.85 : Math.PI - 0.85, arcDir === 1 ? 0.85 : Math.PI + 0.85);
        ctx.stroke();
    }

    if (atk === 'ultimate' || (f.activeAttack && f.activeAttack.skillType === 'ult')) {
        ctx.save();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 4;
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.arc(cx, midY(f), 58 + Math.sin(frameCount * 0.6) * 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    ctx.restore();

    if (f.isBlocking || (boss && f.ultShieldTimer > 0)) {
        ctx.save();
        ctx.strokeStyle = boss ? '#f0abfc' : '#7dd3fc';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = boss ? '#e879f9' : '#38bdf8';
        ctx.shadowBlur = 18;
        ctx.strokeRect(f.x - 10, f.y - 10, f.width + 20, f.height + 20);
        ctx.restore();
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

    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 66) {
        ctx.beginPath();
        ctx.moveTo(x, GROUND_Y);
        ctx.lineTo((x - canvas.width / 2) * 1.35 + canvas.width / 2, canvas.height);
        ctx.stroke();
    }
    ctx.restore();

    box(0, GROUND_Y, canvas.width, 4, '#fdf2f8');
    for (const a of afterimages) box(a.x, a.y, a.width, a.height, a.color, a.alpha);
    drawBar(p1, 601, `P1 (승 ${wins.p1})`);
    drawBar(p2, 44, gameMode === 'boss' ? 'BOSS' : gameMode === '2p' ? `P2 (승 ${wins.p2})` : 'DUMMY');
    drawFighter(p1);
    drawFighter(p2);

    for (const p of projectiles) {
        ctx.save();
        const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.width, p.y + p.height);
        if (p.isUltimate) {
            grad.addColorStop(0, 'rgba(251, 113, 133, 0.25)');
            grad.addColorStop(0.5, '#fb7185');
            grad.addColorStop(1, '#ffffff');
            ctx.shadowColor = '#f43f5e';
            ctx.shadowBlur = 28;
        } else {
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, '#ffffff');
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 16;
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.width, p.height, p.isUltimate ? 24 : 8);
        ctx.fill();

        if (p.isUltimate) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(p.x + 8, p.y + p.height * 0.5);
            ctx.lineTo(p.x + p.width - 8, p.y + p.height * 0.5);
            ctx.stroke();
        }
        ctx.restore();
    }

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

    if (ultCutIn.timer > 0) {
        const alpha = Math.min(1, ultCutIn.timer / 10);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(0, 162, canvas.width, 64);
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 162);
        ctx.lineTo(canvas.width, 162);
        ctx.moveTo(0, 226);
        ctx.lineTo(canvas.width, 226);
        ctx.stroke();
        text(ultCutIn.title, 530, 204, 32, '#fda4af', 'center');
        ctx.restore();
    }

    const banner = p1.comboBanner.timer > 0 ? p1.comboBanner : p2.comboBanner;
    if (banner.timer > 0) {
        text(banner.text, 530, 114, 26, banner.color, 'center');
        text(banner.sub, 530, 136, 13, '#fff', 'center');
    }
    if (isGameStarted) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(18, GROUND_Y + 26, canvas.width - 36, 48);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(18, GROUND_Y + 26, canvas.width - 36, 48);
        if (gameMode === '2p') {
            text('P1: ←→:이동  ↑:점프  ↓ 앉기 M:펀치  ,:킥  .:대시 /: 궁극기', 530, GROUND_Y + 46, 12, '#93c5fd', 'center');
            text('P2: A D:이동  W:점프  S:앉기 E: 펀치 R:킥 · T:대시 Y:궁극기  |  ESC: 시작화면', 530, GROUND_Y + 65, 12, '#fca5a5', 'center');
        } else {
            text('이동: ← →  ·  점프: ↑  ·  앉기: ↓  ·  펀치: Q  ·  킥: W  ·  대시: E  ·  궁극기: Space', 530, GROUND_Y + 46, 13, '#e2e8f0', 'center');
            text('특수: Q+↑ 어퍼컷 · W+E 날라차기 · ↑+W 내려찍기 · ↓+W 다리걸기  |  종료 시 Enter: 다시하기 · ESC: 시작화면', 530, GROUND_Y + 65, 12, '#fde047', 'center');
        }
        ctx.restore();
    }

    if (gameMode !== 'practice' && (p1.hp <= 0 || p2.hp <= 0)) {
        text(p2.hp <= 0 ? 'PLAYER 1 WIN!' : (gameMode === 'boss' ? 'BOSS WIN!' : 'PLAYER 2 WIN!'), 530, 250, 46, '#4ade80', 'center');
    }
}

function gameLoop() {
    frameCount++;
    try {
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
                updateManualFighter(p1, p2, { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', guard: 'ShiftRight' });
                if (gameMode === '2p') updateManualFighter(p2, p1, { left: 'a', right: 'd', up: 'w', down: 's', guard: 'ShiftLeft' });
                else if (gameMode === 'boss') updateBossAi();
                else updateDummy();
                separateFighters();
                updateProjectiles();
                separateFighters();
            }
        }
        updateEffects();
    } catch (err) {
        console.error('gameLoop guard:', err);
    }
    requestAnimationFrame(gameLoop);
}

const keyName = e => {
    if (e.code === 'Comma') return ',';
    if (e.code === 'Period') return '.';
    if (e.code === 'Slash') return '/';
    if (e.code === 'ShiftLeft') return 'ShiftLeft';
    if (e.code === 'ShiftRight') return 'ShiftRight';
    if (e.code && e.code.startsWith('Key')) return e.code.slice(3).toLowerCase();
    return e.key;
};
const isDevToolsShortcut = e => {
    const key = (e.key || '').toLowerCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;
    if (e.key === 'F12' || e.code === 'F12') return true;
    if (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 'k'].includes(key)) return true;
    if (e.metaKey && e.altKey && ['i', 'j', 'c'].includes(key)) return true;
    if (ctrlOrMeta && key === 'u') return true;
    return false;
};

window.addEventListener('keydown', e => {
    if (isDevToolsShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    }
}, true);

document.addEventListener('contextmenu', e => {
    e.preventDefault();
});

document.addEventListener('keydown', e => {
    if (isDevToolsShortcut(e)) {
        e.preventDefault();
        return;
    }
    const k = keyName(e);
    keys[k] = true;
    if (k.startsWith('Arrow') || k === ' ' || k === '/' || k === 'Tab') e.preventDefault();
    if (!isGameStarted || e.repeat) return;
    if (k === 'Enter' && gameMode !== 'practice' && (p1.hp <= 0 || p2.hp <= 0)) return resetMatch(true);

    const handleDualSpecial = (fighter, opp, punchKey, kickKey, dashKey, upKey) => {
        const nowTs = e.timeStamp || performance.now();

        if ((k === punchKey || k === upKey) && keys[punchKey] && keys[upKey]) {
            if (typeof triggerUppercut === 'function' && triggerUppercut(fighter)) {
                fighter.uppercutLockTimer = 16;
                return true;
            }
        }
        if (k === upKey && (fighter.uppercutLockTimer || 0) > 0) {
            return true;
        }
        if (k === dashKey && typeof tryFlyingKickCommand === 'function' && tryFlyingKickCommand(fighter)) {
            return true;
        }
        return false;
    };

    if (gameMode === '2p') {
        if ((k === 'e' || k === 'w') && keys['e'] && keys['w']) {
            if (typeof triggerUppercut === 'function' && triggerUppercut(p2)) {
                p2.uppercutLockTimer = 16;
                return;
            }
        }
        if (handleDualSpecial(p1, p2, 'm', ',', '.', 'ArrowUp')) return;
        if (handleDualSpecial(p2, p1, 'e', 'r', 't', 'w')) return;
    } else {
        if (handleDualSpecial(p1, p2, 'q', 'w', 'e', 'ArrowUp')) return;
    }

    const map = gameMode === '2p'
        ? { m: [p1, 'punch'], ',': [p1, 'kick'], '.': [p1, 'dash'], '/': [p1, 'ult'],
            e: [p2, 'punch'], r: [p2, 'kick'], t: [p2, 'dash'], y: [p2, 'ult'] }
        : { q: [p1, 'punch'], w: [p1, 'kick'], e: [p1, 'dash'], ' ': [p1, 'ult'] };
    if (map[k]) {
        const f = map[k][0];
        triggerSkill(f, f === p1 ? p2 : p1, map[k][1]);
    }
});
document.addEventListener('keyup', e => { keys[keyName(e)] = false; });
window.addEventListener('blur', () => {
    for (const key in keys) keys[key] = false;
});

function setEndActionsVisible(visible) {
    if (!endActions) return;
    endActions.classList.toggle('show', visible);
}

function returnToStart() {
    isGameStarted = false;
    setEndActionsVisible(false);
    resetMatch(false);
    if (typeof resetBossSwordState === 'function') resetBossSwordState();
    if (startOverlay) startOverlay.style.display = 'flex';
}

restartBtn?.addEventListener('click', () => resetMatch(true));
homeBtn?.addEventListener('click', returnToStart);

function showTooltip(el) {
    if (!uiTooltip || !el) return;
    const textVal = el.getAttribute('data-tooltip');
    if (!textVal) return;
    const rect = el.getBoundingClientRect();
    uiTooltip.textContent = textVal;
    uiTooltip.style.left = `${rect.left + rect.width / 2}px`;
    uiTooltip.style.top = `${rect.top}px`;
    uiTooltip.classList.add('visible');
    uiTooltip.setAttribute('aria-hidden', 'false');
}

function hideTooltip() {
    if (!uiTooltip) return;
    uiTooltip.classList.remove('visible');
    uiTooltip.setAttribute('aria-hidden', 'true');
}

document.addEventListener('mouseover', e => {
    const target = e.target.closest('[data-tooltip]');
    if (target) showTooltip(target);
});
document.addEventListener('mouseout', e => {
    const target = e.target.closest('[data-tooltip]');
    if (target && !target.contains(e.relatedTarget)) hideTooltip();
});
document.addEventListener('focusin', e => {
    const target = e.target.closest('[data-tooltip]');
    if (target) showTooltip(target);
});
document.addEventListener('focusout', e => {
    if (e.target.closest('[data-tooltip]')) hideTooltip();
});

window.addEventListener('load', gameLoop);
