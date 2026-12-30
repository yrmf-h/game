// ===== 보스.js: 기믹 중심 검 보스 전체 통합본 =====
const BOSS_SWORD_CONFIG = {
    slash: {
        damage: 21, reach: 114, offsetY: 18, height: 64, knockback: 26,
        windup: 18, active: 14, recover: 18, cooldown: 40, dashSpeed: 3.4,
        color: 'rgba(244,63,94,0.96)', glow: '#fb7185'
    },
    bladeDash: {
        damage: 25, reach: 146, offsetY: 16, height: 78, knockback: 36,
        windup: 22, active: 22, recover: 24, cooldown: 72, dashSpeed: 11.2,
        color: 'rgba(251,146,60,0.98)', glow: '#f97316'
    },
    wave: {
        damage: 25, windup: 14, active: 12, recover: 16, cooldown: 28,
        color: '#38bdf8', glow: '#7dd3fc'
    },
    grabThrow: {
        range: 126,
        liftFrames: 56,
        cooldownFrames: 220,
        clinchHitsToGrab: 2,
        damage: 19,
        knockback: 46
    },
    ultCharge: {
        chargeFrames: 270,
        hitsRequired: 9,
        ultGainOnHit: 16,
        oneShotDamage: 9999
    }
};

const bossSwordState = {
    phase: 'idle',
    chargeTimer: 0,
    chargeMax: 270,
    hitsLanded: 0,
    hitsRequired: 9,
    releaseTimer: 0,
    swordAngle: -0.9,
    slashTrail: [],
    floorMarks: [],
    flashTimer: 0,
    wavePatternStep: 0,
    pendingFollowupWave: 0,
    feintDash: false,
    grabPhase: 'none',
    grabTimer: 0,
    grabCooldown: 90,
    grabDir: 1,
    clinchHits: 0,
    backstepTimer: 0,
    backstepCooldown: 0,
    backstepDir: -1,
    parryWindow: 0,
    parryCooldown: 0,
    parryFlash: 0
};

function resetBossSwordState() {
    bossSwordState.phase = 'idle';
    bossSwordState.chargeTimer = 0;
    bossSwordState.hitsLanded = 0;
    bossSwordState.hitsRequired = BOSS_SWORD_CONFIG.ultCharge.hitsRequired;
    bossSwordState.releaseTimer = 0;
    bossSwordState.swordAngle = -0.9;
    bossSwordState.slashTrail = [];
    bossSwordState.floorMarks = [];
    bossSwordState.flashTimer = 0;
    bossSwordState.wavePatternStep = 0;
    bossSwordState.pendingFollowupWave = 0;
    bossSwordState.feintDash = false;
    bossSwordState.grabPhase = 'none';
    bossSwordState.grabTimer = 0;
    bossSwordState.grabCooldown = 90;
    bossSwordState.grabDir = 1;
    bossSwordState.clinchHits = 0;
    bossSwordState.backstepTimer = 0;
    bossSwordState.backstepCooldown = 0;
    bossSwordState.backstepDir = -1;
    bossSwordState.parryWindow = 0;
    bossSwordState.parryCooldown = 0;
    bossSwordState.parryFlash = 0;
}

function isPlayerDashing(f) {
    return !!(f && f.attackTimer > 0 && f.activeAttack && (
        f.activeAttack.skillType === 'dash' || f.activeAttack.dashSpeed > 0
    ));
}

function isPlayerAirSlamming(f) {
    return !!(f && (
        f.isAirSlamming ||
        (f.attackTimer > 0 && f.activeAttack && f.activeAttack.spec && f.activeAttack.spec.motion === 'air_slam')
    ));
}

function spawnSwordWave(b, highMode = false) {
    const dir = b.facing;
    const w = 96;
    const h = highMode ? 130 : 235;
    const y = highMode ? GROUND_Y - 265 : GROUND_Y - h;
    projectiles.push({
        owner: 'p2',
        x: dir === 1 ? b.x + b.width + 6 : b.x - w - 6,
        y,
        width: w,
        height: h,
        vx: dir * (highMode ? 8.8 : 7.6),
        damage: BOSS_SWORD_CONFIG.wave.damage,
        knockback: 24,
        color: highMode ? '#c084fc' : '#38bdf8',
        isSwordWave: true,
        highWave: highMode,
        parryableByDash: !highMode
    });
    spawnShockwave(dir === 1 ? b.x + b.width + 16 : b.x - 16, y + h * 0.5, highMode ? '#c084fc' : '#38bdf8', 120, 4);
    screenShake = Math.max(screenShake, 7);
}

function addFloorMark(x, width, color = '#f43f5e') {
    bossSwordState.floorMarks.push({ x, width, color, timer: 150, maxTimer: 150 });
}

function startBossGrabLift(b) {
    const dir = p1.x >= midX(b) ? 1 : -1;
    b.facing = dir;
    b.activeMove = null;
    b.aiState = 'grab';
    b.attackTimer = 0;
    b.knockdownTimer = 0;

    p1.isBlocking = false;
    p1.isCrouching = false;
    p1.height = p1.normalHeight;
    p1.activeAttack = null;
    p1.attackTimer = 0;
    p1.isJumping = false;
    p1.isAirSlamming = false;

    bossSwordState.grabPhase = 'lifting';
    bossSwordState.grabTimer = BOSS_SWORD_CONFIG.grabThrow.liftFrames;
    bossSwordState.grabCooldown = BOSS_SWORD_CONFIG.grabThrow.cooldownFrames;
    bossSwordState.grabDir = dir;
    bossSwordState.clinchHits = 0;
    bossSwordState.swordAngle = -1.55;

    setComboBanner(b, 'GRABBED!', '내려찍기로만 탈출 가능!', '#fb7185');
    spawnShockwave(midX(p1), midY(p1), '#fb7185', 105, 5);
}

function escapeBossGrabBySlam(b) {
    const dir = p1.x >= midX(b) ? 1 : -1;
    bossSwordState.grabPhase = 'none';
    bossSwordState.grabTimer = 0;
    bossSwordState.grabCooldown = Math.max(bossSwordState.grabCooldown, BOSS_SWORD_CONFIG.grabThrow.cooldownFrames);

    p1.isAirSlamming = false;
    p1.isJumping = true;
    p1.height = p1.normalHeight;
    p1.activeAttack = null;
    p1.attackTimer = 0;
    p1.velocityY = -8.5;
    p1.y = Math.min(p1.y, GROUND_Y - p1.normalHeight - 12);
    p1.ult = Math.min(100, p1.ult + 16);

    b.hitFlash = 14;
    b.activeMove = null;
    b.aiState = 'recover';
    b.aiTimer = 28;
    if (typeof startBackLaunch === 'function') {
        startBackLaunch(b, dir, 26);
    } else {
        b.knockdownTimer = 38;
        b.knockdownMax = 38;
        b.launchDir = dir;
    }

    hitStop = 7;
    screenShake = Math.max(screenShake, 15);
    spawnShockwave(midX(b), midY(b), '#38bdf8', 180, 6);
    spawnParticles(midX(b), midY(b), '#bae6fd', 24, 1.4);
    setComboBanner(p1, 'SLAM ESCAPE!', '내려찍기로 잡기 탈출 성공!', '#38bdf8');
}

function releaseBossGrabThrow(b) {
    const cfg = BOSS_SWORD_CONFIG.grabThrow;
    const throwDir = bossSwordState.grabDir || b.facing || 1;
    bossSwordState.grabPhase = 'none';
    bossSwordState.grabTimer = 0;

    p1.x = Math.max(0, Math.min(canvas.width - p1.width, midX(b) + throwDir * 44 - p1.width / 2));
    p1.y = GROUND_Y - p1.normalHeight - 36;
    applyDamage(b, p1, cfg.damage, cfg.knockback, throwDir, 'kick', false, false);

    if (typeof startBackLaunch === 'function') {
        startBackLaunch(p1, throwDir, cfg.knockback);
        p1.launchVx = throwDir * 16.5;
        p1.launchVy = -15.5;
        p1.airLaunched = true;
    }

    spawnShockwave(midX(b) + throwDir * 40, midY(b) - 20, '#f43f5e', 175, 6);
    spawnParticles(midX(b) + throwDir * 40, midY(b) - 20, '#fda4af', 24, 1.45);
    screenShake = Math.max(screenShake, 17);

    b.aiState = 'recover';
    b.aiTimer = 14;
    bossSwordState.swordAngle = 0.85;
}

function startBossUltCharge(b) {
    b.ult = 0;
    b.activeMove = null;
    b.aiState = 'idle';
    b.attackTimer = 0;
    b.isBlocking = false;
    bossSwordState.phase = 'charging';
    bossSwordState.chargeMax = BOSS_SWORD_CONFIG.ultCharge.chargeFrames;
    bossSwordState.chargeTimer = bossSwordState.chargeMax;
    bossSwordState.hitsLanded = 0;
    bossSwordState.hitsRequired = BOSS_SWORD_CONFIG.ultCharge.hitsRequired;
    setComboBanner(b, 'ULT CHARGE!', '9타 연타로 끊어라! (0 / 9)', '#f43f5e');
    spawnShockwave(midX(b), midY(b), '#f43f5e', 190, 6);
}

function triggerBossUltRelease(b) {
    bossSwordState.phase = 'releasing';
    bossSwordState.releaseTimer = 28;
    b.ult = 0;
    screenShake = 26;
    bossSwordState.flashTimer = 20;
    addFloorMark(0, canvas.width, '#fb7185');
    spawnShockwave(midX(b), midY(b), '#fb7185', 450, 10);
    spawnParticles(midX(b), midY(b), '#f43f5e', 38, 1.8);

    const beam = { x: 0, y: GROUND_Y - 210, width: canvas.width, height: 210 };
    if (p1.hp > 0 && rectsOverlap(beam, p1)) {
        p1.isBlocking = false;
        applyDamage(b, p1, BOSS_SWORD_CONFIG.ultCharge.oneShotDamage, 80, b.facing, 'ult', false, true);
    }
}


function isPlayerAttackingBoss(f) {
    if (!f) return false;
    if (f.attackTimer > 0 && f.activeAttack) return true;
    if (f.isAirSlamming) return true;
    return false;
}

function triggerBossBackstep(b) {
    if (!b || bossSwordState.backstepCooldown > 0 || bossSwordState.backstepTimer > 0) return false;
    const dir = p1.x >= midX(b) ? -1 : 1;
    b.facing = p1.x >= midX(b) ? 1 : -1;
    b.activeMove = null;
    b.aiState = 'backstep';
    b.attackTimer = 0;
    bossSwordState.backstepDir = dir;
    bossSwordState.backstepTimer = 14;
    bossSwordState.backstepCooldown = 78;
    spawnAfterimage(b, '#a855f7');
    spawnShockwave(midX(b), midY(b), '#c084fc', 85, 3);
    setComboBanner(b, 'BACKSTEP!', '보스가 공격을 회피했습니다', '#c084fc');
    return true;
}

function triggerBossParry(b) {
    if (!b || bossSwordState.parryCooldown > 0 || bossSwordState.parryWindow > 0) return false;
    b.facing = p1.x >= midX(b) ? 1 : -1;
    bossSwordState.parryWindow = 16;
    bossSwordState.parryCooldown = 92;
    bossSwordState.parryFlash = 14;
    spawnShockwave(midX(b), midY(b), '#38bdf8', 115, 5);
    setComboBanner(b, 'PARRY READY!', '보스 검 반사 자세', '#38bdf8');
    return true;
}

function reflectProjectileByBoss(p, b) {
    const dir = p1.x >= midX(b) ? 1 : -1;
    p.owner = 'p2';
    p.hasHit = false;
    p.reflectedByBoss = true;
    p.vx = dir * Math.max(15, Math.abs(p.vx) * 1.35);
    p.damage = Math.round((p.damage || 16) * 1.45);
    p.knockback = Math.max(28, (p.knockback || 24) * 1.25);
    p.color = '#38bdf8';
    p.x = dir === 1 ? b.x + b.width + 10 : b.x - p.width - 10;
    bossSwordState.parryWindow = 0;
    bossSwordState.parryFlash = 18;
    hitStop = 6;
    screenShake = Math.max(screenShake, 12);
    spawnShockwave(midX(b), midY(b), '#7dd3fc', 175, 6);
    spawnParticles(midX(b), midY(b), '#bae6fd', 20, 1.4);
    setComboBanner(b, 'REFLECT!!', '투사체 패링 반사!', '#38bdf8');
}

const baseApplyDamage = typeof applyDamage === 'function' ? applyDamage : null;
if (baseApplyDamage) {
    applyDamage = function (att, def, damage, knock, dir, type, crouch, isUlt) {
        if (gameMode === 'boss' && def === p2 && bossSwordState.backstepTimer > 0) {
            spawnShockwave(midX(def), midY(def), '#c084fc', 70, 3);
            return;
        }

        if (gameMode === 'boss' && def === p2 && att === p1 && bossSwordState.parryWindow > 0 && !isUlt) {
            bossSwordState.parryWindow = 0;
            bossSwordState.parryFlash = 18;
            const knockDir = midX(p1) >= midX(p2) ? 1 : -1;
            const counterDmg = Math.max(12, Math.round((damage || 10) * 1.4));
            hitStop = 7;
            screenShake = Math.max(screenShake, 14);
            spawnShockwave(midX(p2), midY(p2), '#7dd3fc', 180, 6);
            spawnParticles(midX(p2), midY(p2), '#bae6fd', 22, 1.4);
            setComboBanner(p2, 'PARRY COUNTER!', '근접 공격 패링 반사!', '#38bdf8');
            return baseApplyDamage(p2, p1, counterDmg, 32, knockDir, 'kick', false, false);
        }

        if (
            gameMode === 'boss' &&
            def === p2 &&
            att === p1 &&
            bossSwordState.phase === 'charging' &&
            !isUlt
        ) {
            bossSwordState.hitsLanded += 1;
            const left = Math.max(0, bossSwordState.hitsRequired - bossSwordState.hitsLanded);
            spawnShockwave(midX(def), midY(def), '#38bdf8', 85, 4);
            spawnParticles(midX(def), midY(def), '#bae6fd', 12, 1.15);
            screenShake = Math.max(screenShake, 6);

            if (bossSwordState.hitsLanded >= bossSwordState.hitsRequired) {
                bossSwordState.phase = 'idle';
                bossSwordState.chargeTimer = 0;
                def.ult = 0;
                def.hitFlash = 16;
                if (typeof startBackLaunch === 'function') {
                    startBackLaunch(def, dir, 22);
                    def.launchVx = dir * 9.5;
                    def.launchVy = -11.5;
                } else {
                    def.knockdownTimer = 46;
                    def.knockdownMax = 46;
                    def.launchDir = dir;
                }
                setComboBanner(p1, 'BREAK!!', '궁극기 파훼 성공!', '#4ade80');
                return;
            }

            setComboBanner(
                p1,
                `BREAK ${bossSwordState.hitsLanded} / ${bossSwordState.hitsRequired}`,
                `남은 타수 ${left}회 — 계속 쳐!`,
                '#38bdf8'
            );
            def.hitFlash = 4;
            return;
        }

        if (gameMode === 'boss' && def === p2 && att === p1 && bossSwordState.grabPhase === 'none') {
            const dist = Math.abs(midX(p1) - midX(p2));
            if (dist <= BOSS_SWORD_CONFIG.grabThrow.range) {
                bossSwordState.clinchHits++;
                if (bossSwordState.clinchHits >= BOSS_SWORD_CONFIG.grabThrow.clinchHitsToGrab && bossSwordState.grabCooldown <= 0) {
                    startBossGrabLift(p2);
                    return;
                }
            }
        }

        if (gameMode === 'boss' && def === p1 && bossSwordState.floorMarks.length > 0) {
            damage = Math.round(damage * 1.15);
        }

        const res = baseApplyDamage(att, def, damage, knock, dir, type, crouch, isUlt);

        if (gameMode === 'boss' && def === p2 && isUlt && p2.hp > 0) {
            const stunFrames = 26;
            p2.stun = Math.max(p2.stun || 0, stunFrames);
            p2.ultShieldTimer = 0;
            p2.activeMove = null;
            p2.aiState = 'stunned';
            p2.aiTimer = Math.max(p2.aiTimer || 0, stunFrames);
            bossSwordState.parryWindow = 0;
            bossSwordState.swordAngle = -0.25;
            spawnShockwave(midX(p2), midY(p2), '#fda4af', 140, 5);
            setComboBanner(p1, 'ULT STUN!', '보스 짧은 스턴!', '#fda4af');
        }

        if (gameMode === 'boss' && def === p2 && att === p1 && bossSwordState.phase === 'idle' && p2.hp > 0) {
            const gain = isUlt
                ? Math.round(BOSS_SWORD_CONFIG.ultCharge.ultGainOnHit * 0.5)
                : BOSS_SWORD_CONFIG.ultCharge.ultGainOnHit;
            p2.ult = Math.min(p2.maxUlt || 100, (p2.ult || 0) + gain);
        }

        return res;
    };
}

const baseUpdateProjectiles = typeof updateProjectiles === 'function' ? updateProjectiles : null;
if (baseUpdateProjectiles) {
    updateProjectiles = function () {
        for (let i = projectiles.length - 1; i >= 0; i--) {
            const p = projectiles[i];
            if (p.owner === 'p2' && p.isSwordWave && p1 && p1.hp > 0) {
                const nextBox = { x: p.x + p.vx, y: p.y, width: p.width, height: p.height };
                if (isPlayerDashing(p1) && (rectsOverlap(p, p1) || rectsOverlap(nextBox, p1))) {
                    if (p.parryableByDash) {
                        projectiles.splice(i, 1);
                        hitStop = 7;
                        screenShake = Math.max(screenShake, 12);
                        p1.ult = Math.min(100, p1.ult + 20);
                        spawnShockwave(midX(p1), midY(p1), '#34d399', 155, 6);
                        setComboBanner(p1, 'DASH PARRY!', '저고도 검기 상쇄!', '#34d399');
                        continue;
                    }
                    p.parryableByDash = false;
                }
            }
        }
        if (gameMode === 'boss' && p2 && p2.hp > 0) {
            for (let i = projectiles.length - 1; i >= 0; i--) {
                const p = projectiles[i];
                if (p.owner === 'p1' && !p.reflectedByBoss) {
                    const parryBox = {
                        x: p2.x - 46,
                        y: p2.y - 24,
                        width: p2.width + 92,
                        height: p2.height + 48
                    };
                    if (rectsOverlap(p, parryBox)) {
                        if (bossSwordState.parryWindow > 0) {
                            reflectProjectileByBoss(p, p2);
                        } else if (bossSwordState.parryCooldown <= 0 && bossSwordState.phase === 'idle' && bossSwordState.grabPhase === 'none' && Math.random() < 0.45) {
                            triggerBossParry(p2);
                            reflectProjectileByBoss(p, p2);
                        }
                    }
                }
            }
        }
        return baseUpdateProjectiles();
    };
}

const baseUpdateBossAi = typeof updateBossAi === 'function' ? updateBossAi : null;
updateBossAi = function () {
    const b = p2;
    if (!b || gameMode !== 'boss') {
        if (baseUpdateBossAi) return baseUpdateBossAi();
        return;
    }

    if (b.hp >= b.maxHp && frameCount < 5 && bossSwordState.phase !== 'idle') {
        resetBossSwordState();
    }
    if (b.hp <= 0) return;

    if ((b.stun || 0) > 0) {
        b.stun--;
        b.activeMove = null;
        b.attackTimer = 0;
        if (b.stun === 0 && b.aiState === 'stunned') {
            b.aiState = 'approach';
        }
        updateBossEffects();
        return;
    }

    for (const k in b.aiCooldowns) if (b.aiCooldowns[k] > 0) b.aiCooldowns[k]--;
    if (b.hitFlash > 0) b.hitFlash--;
    if (b.ultShieldTimer > 0) b.ultShieldTimer--;
    if (bossSwordState.flashTimer > 0) bossSwordState.flashTimer--;
    if (bossSwordState.grabCooldown > 0) bossSwordState.grabCooldown--;
    if (bossSwordState.backstepCooldown > 0) bossSwordState.backstepCooldown--;
    if (bossSwordState.parryCooldown > 0) bossSwordState.parryCooldown--;
    if (bossSwordState.parryFlash > 0) bossSwordState.parryFlash--;
    if (bossSwordState.parryWindow > 0) bossSwordState.parryWindow--;

    if (bossSwordState.backstepTimer > 0) {
        bossSwordState.backstepTimer--;
        b.x += bossSwordState.backstepDir * 12.5;
        clampX(b);
        if (bossSwordState.backstepTimer % 3 === 0) spawnAfterimage(b, '#c084fc');
        if (bossSwordState.backstepTimer === 0 && b.aiState === 'backstep') {
            b.aiState = 'approach';
        }
        updateBossEffects();
        return;
    }

    if (bossSwordState.grabPhase === 'lifting') {
        const dir = bossSwordState.grabDir || b.facing || 1;
        p1.x = Math.max(0, Math.min(canvas.width - p1.width, midX(b) + dir * 18 - p1.width / 2));
        p1.y = b.y - p1.height * 0.45;
        p1.velocityY = 0;

        if (p1.activeAttack && p1.activeAttack.skillType !== 'kick') {
            p1.activeAttack = null;
            p1.attackTimer = 0;
        }
        if (isPlayerAirSlamming(p1)) {
            escapeBossGrabBySlam(b);
            updateBossEffects();
            return;
        }

        bossSwordState.grabTimer--;
        if (frameCount % 4 === 0) spawnAfterimage(p1, '#fb7185');
        if (bossSwordState.grabTimer <= 0) releaseBossGrabThrow(b);
        updateBossEffects();
        return;
    }

    if (typeof updateBackLaunch === 'function' && updateBackLaunch(b)) {
        updateBossEffects();
        return;
    }

    if (bossSwordState.phase === 'charging') {
        b.facing = p1.x >= b.x ? 1 : -1;
        bossSwordState.chargeTimer--;
        if (frameCount % 4 === 0) {
            spawnParticles(midX(b) + (Math.random() - 0.5) * 110, midY(b) + (Math.random() - 0.5) * 110, '#f43f5e', 4, 0.75);
        }
        if (bossSwordState.chargeTimer <= 0) triggerBossUltRelease(b);
        updateBossEffects();
        return;
    }

    if (bossSwordState.phase === 'releasing') {
        bossSwordState.releaseTimer--;
        if (bossSwordState.releaseTimer <= 0) bossSwordState.phase = 'idle';
        updateBossEffects();
        return;
    }

    if (bossSwordState.pendingFollowupWave > 0) {
        bossSwordState.pendingFollowupWave--;
        if (bossSwordState.pendingFollowupWave === 0) {
            b.facing = p1.x >= b.x ? 1 : -1;
            spawnSwordWave(b, true);
        }
    }

    const dx = p1.x - b.x;
    const dist = Math.abs(midX(p1) - midX(b));
    const rage = b.hp <= b.maxHp * 0.45;
    const moveMult = rage ? 1.15 : 0.95;

    const startSwordMove = (key) => {
        const cfg = BOSS_SWORD_CONFIG[key];
        bossSwordState.feintDash = key === 'bladeDash' && Math.random() < 0.4;
        b.activeMove = {
            ...cfg,
            isSword: true,
            moveKey: key,
            damage: rage ? Math.round(cfg.damage * 1.12) : cfg.damage
        };
        b.aiCooldowns[key] = rage ? Math.round(cfg.cooldown * 0.72) : cfg.cooldown;
        b.aiState = 'windup';
        b.aiTimer = rage ? Math.max(13, cfg.windup - 3) : cfg.windup;
        b.hasHitThisAttack = false;
    };

    if (b.aiState === 'approach' || !b.activeMove) {
        b.facing = dx >= 0 ? 1 : -1;

        if (bossSwordState.phase === 'idle' && bossSwordState.grabPhase === 'none') {
            const incomingProj = projectiles.some(p => p.owner === 'p1' && Math.abs((p.x + p.width * 0.5) - midX(b)) < 250);
            if (incomingProj && bossSwordState.parryCooldown <= 0 && Math.random() < 0.65) {
                triggerBossParry(b);
                updateBossEffects();
                return;
            }
            if (dist < 175 && isPlayerAttackingBoss(p1)) {
                const roll = Math.random();
                if (roll < 0.55 && bossSwordState.backstepCooldown <= 0) {
                    triggerBossBackstep(b);
                    updateBossEffects();
                    return;
                }
                if (roll < 0.85 && bossSwordState.parryCooldown <= 0) {
                    triggerBossParry(b);
                    updateBossEffects();
                    return;
                }
            }
        }

        if (bossSwordState.phase === 'idle' && (b.ult || 0) >= (b.maxUlt || 100)) {
            startBossUltCharge(b);
            updateBossEffects();
            return;
        }

        if (dist <= BOSS_SWORD_CONFIG.grabThrow.range && bossSwordState.grabCooldown <= 0 && Math.random() < (rage ? 0.65 : 0.48)) {
            startBossGrabLift(b);
            updateBossEffects();
            return;
        }

        if ((b.aiCooldowns.wave || 0) <= 0 && dist >= 120 && Math.random() < (rage ? 0.55 : 0.4)) {
            startSwordMove('wave');
        } else if (dist <= 132 && (b.aiCooldowns.slash || 0) <= 0) {
            startSwordMove('slash');
        } else if (dist >= 175 && (b.aiCooldowns.bladeDash || 0) <= 0 && Math.random() < (rage ? 0.1 : 0.06)) {
            startSwordMove('bladeDash');
        } else if (dist > 105) {
            b.x += b.facing * b.speed * moveMult;
            if (frameCount % 8 === 0 && typeof spawnAfterimage === 'function') spawnAfterimage(b, '#9333ea');
        }
    } else if (b.aiState === 'windup') {
        b.facing = dx >= 0 ? 1 : -1;
        bossSwordState.swordAngle = -1.42;
        if (--b.aiTimer <= 0) {
            b.aiState = 'attack';
            b.attackTimer = b.activeMove.active;
            if (b.activeMove.moveKey === 'wave') {
                const high = bossSwordState.wavePatternStep % 2 === 1;
                bossSwordState.wavePatternStep++;
                spawnSwordWave(b, high);
                if (!high) bossSwordState.pendingFollowupWave = 22;
                b.hasHitThisAttack = true;
            }
        }
    } else if (b.aiState === 'attack') {
        const m = b.activeMove;
        bossSwordState.swordAngle = 0.72;
        if (m.dashSpeed > 0) {
            b.x += b.facing * m.dashSpeed * (rage ? 1.1 : 0.96);
            if (frameCount % 3 === 0 && typeof spawnAfterimage === 'function') spawnAfterimage(b, m.glow);
        }
        const box = getBossMeleeBox();
        if (box) {
            bossSwordState.slashTrail.push({ x: box.x, y: box.y, w: box.width, h: box.height, color: m.color, alpha: 0.85 });
            if (!b.hasHitThisAttack && rectsOverlap(box, p1)) {
                b.hasHitThisAttack = true;
                const prevBlock = p1.isBlocking;
                if (bossSwordState.feintDash) p1.isBlocking = false;
                applyDamage(b, p1, m.damage, m.knockback, b.facing, 'kick', false, false);
                p1.isBlocking = prevBlock;
            }
        }
        if (--b.attackTimer <= 0) {
            if (m.moveKey === 'bladeDash') addFloorMark(Math.max(0, b.x - 40), b.width + 80, '#f97316');
            b.aiState = 'recover';
            b.aiTimer = m.recover;
        }
    } else if (b.aiState === 'recover') {
        bossSwordState.swordAngle = -0.35;
        if (--b.aiTimer <= 0) {
            b.activeMove = null;
            b.aiState = 'approach';
            bossSwordState.feintDash = false;
        }
    }

    clampX(b);
    updateBossEffects();
};

function updateBossEffects() {
    for (let i = bossSwordState.slashTrail.length - 1; i >= 0; i--) {
        bossSwordState.slashTrail[i].alpha -= 0.08;
        if (bossSwordState.slashTrail[i].alpha <= 0) bossSwordState.slashTrail.splice(i, 1);
    }
    for (let i = bossSwordState.floorMarks.length - 1; i >= 0; i--) {
        bossSwordState.floorMarks[i].timer--;
        if (bossSwordState.floorMarks[i].timer <= 0) bossSwordState.floorMarks.splice(i, 1);
    }
}

const baseDraw = typeof draw === 'function' ? draw : null;
if (baseDraw) {
    draw = function () {
        baseDraw();
        if (gameMode !== 'boss' || !p2) return;

        for (const m of bossSwordState.floorMarks) {
            const a = (m.timer / m.maxTimer) * 0.35;
            box(m.x, GROUND_Y - 8, m.width, 8, m.color, a);
        }

        for (const t of bossSwordState.slashTrail) {
            box(t.x, t.y, t.w, t.h, t.color, t.alpha * 0.55);
        }

        if (p2.hp > 0 && p2.knockdownTimer <= 0) {
            const pivotX = p2.facing === 1 ? p2.x + p2.width - 6 : p2.x + 6;
            const pivotY = p2.y + p2.height * 0.44;
            const charging = bossSwordState.phase === 'charging';
            const angle = charging ? Math.sin(frameCount * 0.55) * 0.25 - 1.2 : bossSwordState.swordAngle;

            if (bossSwordState.grabPhase === 'lifting') {
                ctx.save();
                ctx.strokeStyle = '#fb7185';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(midX(p1), midY(p1), 46, 0, Math.PI * 2);
                ctx.stroke();
                text('AIR SLAM TO ESCAPE!', midX(p1), p1.y - 18, 14, '#fde047', 'center');
                ctx.restore();
            }

            if (p2.aiState === 'windup' && bossSwordState.feintDash) {
                ctx.save();
                ctx.strokeStyle = '#facc15';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(midX(p2), midY(p2), 68, 0, Math.PI * 2);
                ctx.stroke();
                text('FEINT!', midX(p2), p2.y - 16, 14, '#fde047', 'center');
                ctx.restore();
            }

            ctx.save();
            ctx.translate(pivotX, pivotY);
            ctx.scale(p2.facing, 1);
            ctx.rotate(angle);
            ctx.shadowColor = charging ? '#f43f5e' : '#e879f9';
            ctx.shadowBlur = charging ? 30 : 16;

            ctx.fillStyle = charging ? 'rgba(244,63,94,0.45)' : 'rgba(192,132,252,0.35)';
            ctx.beginPath();
            ctx.moveTo(0, -13); ctx.lineTo(138, -5); ctx.lineTo(152, 0); ctx.lineTo(138, 5); ctx.lineTo(0, 13);
            ctx.closePath(); ctx.fill();

            ctx.fillStyle = charging ? '#ffe4e6' : '#f8fafc';
            ctx.beginPath();
            ctx.moveTo(6, -7); ctx.lineTo(124, -3); ctx.lineTo(136, 0); ctx.lineTo(124, 3); ctx.lineTo(6, 7);
            ctx.closePath(); ctx.fill();

            ctx.fillStyle = '#f59e0b'; ctx.fillRect(-10, -20, 16, 40);
            ctx.fillStyle = '#1e1b4b'; ctx.fillRect(-34, -6, 24, 12);
            ctx.restore();
        }

        for (const p of projectiles) {
            if (p.isSwordWave) {
                const dir = Math.sign(p.vx) || 1;
                const cx = dir === 1 ? p.x + p.width - 14 : p.x + 14;
                const cy = p.y + p.height * 0.5;
                ctx.save();
                ctx.shadowColor = p.highWave ? '#c084fc' : '#38bdf8';
                ctx.shadowBlur = 24;
                ctx.strokeStyle = p.highWave ? '#e9d5ff' : '#e0f2fe';
                ctx.lineWidth = 7;
                ctx.beginPath();
                ctx.arc(cx, cy, p.height * 0.45, dir === 1 ? -1.2 : Math.PI - 1.2, dir === 1 ? 1.2 : Math.PI + 1.2);
                ctx.stroke();
                text(p.highWave ? 'HIGH!' : 'DASH!', p.x + p.width / 2, p.y + 22, 13, '#ffffff', 'center');
                ctx.restore();
            }
        }

        if (bossSwordState.phase === 'charging') {
            const cx = p2.x + p2.width / 2;
            const cy = midY(p2);
            const ratio = Math.max(0, bossSwordState.chargeTimer / bossSwordState.chargeMax);
            const hitRatio = Math.min(1, bossSwordState.hitsLanded / bossSwordState.hitsRequired);

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(frameCount * 0.14);
            ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 5; ctx.setLineDash([18, 12]);
            ctx.beginPath(); ctx.arc(0, 0, 42 + ratio * 92, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();

            const bw = 360;
            const bx = 530 - bw / 2;
            box(bx, 82, bw, 20, '#1e1b4b', 0.92);
            box(bx, 82, bw * hitRatio, 20, '#38bdf8', 0.95);
            text(`ULT BREAK: ${bossSwordState.hitsLanded} / ${bossSwordState.hitsRequired}  (TIME ${Math.ceil(bossSwordState.chargeTimer / 60)}s)`, 530, 97, 13, '#ffffff', 'center');
        }

        if ((p2.stun || 0) > 0) {
            ctx.save();
            ctx.strokeStyle = '#fda4af';
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 5]);
            ctx.strokeRect(p2.x - 8, p2.y - 8, p2.width + 16, p2.height + 16);
            text('STUN', midX(p2), p2.y - 22, 14, '#fecdd3', 'center');
            ctx.restore();
        }

        if (bossSwordState.parryWindow > 0 || bossSwordState.parryFlash > 0) {
            ctx.save();
            ctx.strokeStyle = '#7dd3fc';
            ctx.lineWidth = 5;
            ctx.shadowColor = '#38bdf8';
            ctx.shadowBlur = 24;
            ctx.beginPath();
            ctx.arc(midX(p2), midY(p2), 78 + Math.sin(frameCount * 0.5) * 6, 0, Math.PI * 2);
            ctx.stroke();
            text('PARRY', midX(p2), p2.y - 24, 15, '#e0f2fe', 'center');
            ctx.restore();
        }

        if (bossSwordState.flashTimer > 0) {
            box(0, 0, canvas.width, canvas.height, '#fb7185', (bossSwordState.flashTimer / 20) * 0.55);
        }
    };
}
