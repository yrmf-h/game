// ===== 동작: 날라차기 · 공중 대시 · 겹침 방지 =====
const upKey = f => (f === p1 ? 'ArrowUp' : 'w');

// 특수기: 공격 하나를 새로 시작
function special(f, type, name, sub, s, dashSpeed, time) {
    if (f.isCrouching) {
        f.y += f.height - f.normalHeight;
        f.height = f.normalHeight;
        f.isCrouching = false;
    }
    f.activeAttack = { skillType: type, spec: s, wasCrouching: false, dashSpeed };
    f.attackTimer = time;
    f.hasHitThisAttack = false;
    f.kickWindow = 0;
    f.punchWindow = 0;
    setComboBanner(f, name, sub, '#fb923c');
}

// W → E : 날라차기
function flyingKick(f) {
    special(f, 'kick', '날라차기!', '발차기 → 대시',
        { damage: FLYING_KICK.damage, reach: FLYING_KICK.reach, offsetY: 55, height: 45,
          knockback: FLYING_KICK.knockback, color: '#fb923c' }, FLYING_KICK.speed, 22);
    f.activeAttack.flying = true;
    f.velocityY = f.isJumping ? 0 : -6;
    f.isJumping = true;
    f.cooldowns.dash = SKILLS.dash.cooldown;
}

// Q + ↑ : 어퍼컷
function uppercut(f) {
    special(f, 'punch', '어퍼컷!', '펀치 + 위',
        { damage: 16, reach: 52, offsetY: -30, height: 100, knockback: 14, color: '#fde047' }, 0, 18);
    f.activeAttack.upper = true;
    f.velocityY = -9;
    f.isJumping = true;
    f.cooldowns.punch = 35;
}

const baseTrigger = triggerSkill;
triggerSkill = function (f, opp, type) {
    if (!isGameStarted || p1.hp <= 0 || p2.hp <= 0 || f.isBlocking) return;

    if (type === 'dash' && f.kickWindow > 0 && !f.isAirSlamming && f.cooldowns.dash <= 6) return flyingKick(f);
    if (type === 'dash' && (f.isAirSlamming || (f.isJumping && f.airDashUsed))) return;

    const before = f.activeAttack;
    baseTrigger(f, opp, type);
    if (!f.activeAttack || f.activeAttack === before) return;
    if (type === 'dash' && f.isJumping) f.airDashUsed = true;
    if (type === 'kick') f.kickWindow = 30;
    f.punchWindow = type === 'punch' ? 18 : 0; // 약 0.3초
};

const baseUpdate = updateManualFighter;
updateManualFighter = function (f, opp, controls) {
    // 펀치를 날린 뒤 끝나기 전에 위 키 → 어퍼컷
    if (f.punchWindow > 0 && keys[controls.up] && !f.isJumping) uppercut(f);

    const act = f.activeAttack;
    const airMove = f.isJumping && act && act.dashSpeed > 0;
    const y0 = f.y;
    baseUpdate(f, opp, controls);

    // 어퍼컷이 맞으면 상대를 띄움 (보스와 가드 중인 상대는 제외)
    if (act && act.upper && f.hasHitThisAttack && !act.launched) {
        act.launched = true;
        if (!(gameMode === 'boss' && opp === p2) && !opp.isBlocking) {
            opp.isJumping = true;
            opp.velocityY = -13;
        }
    }
    if (airMove) {
        f.x = Math.max(0, Math.min(canvas.width - f.width, f.x + f.facing * act.dashSpeed));
        if (act.skillType === 'dash') {
            f.y = y0;
            f.velocityY = 0;
            f.isJumping = true;
        } else if (act.flying && f.isJumping) {
            f.velocityY -= GRAVITY * 0.5;
            f.y -= GRAVITY * 0.5;
        }
        if (frameCount % 2 === 0) spawnAfterimage(f, '#34d399');
    }
    if (!f.isJumping) f.airDashUsed = false;
    if (f.kickWindow > 0) f.kickWindow--;
    if (f.punchWindow > 0) f.punchWindow--;
};

// 연습 상대도 떴다가 떨어지게
const baseDummy = updateDummy;
updateDummy = function () {
    baseDummy();
    if (!p2.isJumping) return;
    p2.velocityY += GRAVITY;
    p2.y += p2.velocityY;
    if (p2.y >= GROUND_Y - p2.height) {
        p2.y = GROUND_Y - p2.height;
        p2.isJumping = false;
    }
};

function separateFighters() {
    if (!rectsOverlap(p1, p2)) return;
    const left = p1.x + p1.width / 2 <= p2.x + p2.width / 2 ? p1 : p2;
    const right = left === p1 ? p2 : p1;
    const half = (left.x + left.width - right.x) / 2;
    left.x = Math.max(0, Math.min(canvas.width - left.width - right.width, left.x - half));
    right.x = Math.max(left.x + left.width, Math.min(canvas.width - right.width, right.x + half));
}

const baseProjectiles = updateProjectiles;
updateProjectiles = function () {
    separateFighters();
    baseProjectiles();
};

// ===== 맞으면 공격이 끊기고 잠깐 반격 불가 =====
const STUN = 20; // 60이 1초
const BOSS_ARMOR = 90; // 보스가 한 번 끊긴 뒤 안 끊기는 시간 (0이면 매번 끊김)

const stunDamage = applyDamage;
applyDamage = function (att, def, ...rest) {
    const hp = def.hp;
    stunDamage(att, def, ...rest);
    if (def.hp >= hp || def.isBlocking) return; // 막았으면 경직 없음
    if (gameMode === 'boss' && def === p2) {
        // 보스도 끊김. 단, 연속으로는 안 끊기게 잠깐 보호
        if (frameCount < (def.armorUntil || 0)) return;
        def.armorUntil = frameCount + BOSS_ARMOR;
        def.aiState = 'recover';
        def.aiTimer = 12;
        def.activeMove = null;
        def.attackTimer = 0;
    } else {
        def.stun = STUN;
        def.activeAttack = null;
        def.attackTimer = 0;
        def.isAirSlamming = false;
        def.punchWindow = 0;
    }
};

const stunTrigger = triggerSkill;
triggerSkill = function (f, opp, type) {
    if (!(f.stun > 0)) stunTrigger(f, opp, type);
};

const stunUpdate = updateManualFighter;
updateManualFighter = function (f, opp, controls) {
    stunUpdate(f, opp, controls);
    if (f.stun > 0) f.stun--;
};

// ===== 원투 후 잠깐 쉬기 =====
const ONE_TWO = { gap: 40, rest: 40 }; // 60이 1초

const oneTwoTrigger = triggerSkill;
triggerSkill = function (f, opp, type) {
    const before = f.activeAttack;
    oneTwoTrigger(f, opp, type);
    if (type !== 'punch' || !f.activeAttack || f.activeAttack === before) return;
    const chained = f.punchCount === 1 && frameCount - f.lastPunchAt <= ONE_TWO.gap;
    f.punchCount = chained ? 2 : 1;
    f.lastPunchAt = frameCount;
    if (chained) f.cooldowns.punch = ONE_TWO.rest;
};
