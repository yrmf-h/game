// ===== 콤.js: 콤보 판정 · Q+↑ 어퍼컷 · 적중 기록 전담 =====
function isComboActive(f) {
    return !!(
        f &&
        f.comboCount >= 1 &&
        f.comboTimer > 0 &&
        (frameCount - f.lastHitTime) <= COMBO_WINDOW_FRAMES
    );
}

function recordComboHit(att, type) {
    if (!att) return;
    att.lastHitSkill = type;
    att.lastHitTime = frameCount;
    att.comboCount += 1;
    att.comboTimer = 140;
}

function triggerUppercut(f) {
    if (!f || f.knockdownTimer > 0 || f.isBlocking || f.isCrouching) return false;
    if (f.activeAttack && f.activeAttack.spec && f.activeAttack.spec.motion === 'uppercut') return true;
    if ((f.cooldowns.punch || 0) > 8) return false;

    f.cooldowns.punch = 20;
    f.cooldowns.kick = Math.max(f.cooldowns.kick || 0, 6);
    f.hasHitThisAttack = false;
    f.isAirSlamming = false;
    f.attackTimer = 18;
    f.activeAttack = {
        skillType: 'punch',
        spec: spec(17, 70, -18, 56, 30, 'rgba(125,211,252,0.98)', '#38bdf8', 'uppercut'),
        wasCrouching: false,
        dashSpeed: 3.5
    };
    if (!f.isJumping) {
        f.isJumping = true;
        f.velocityY = -8.4;
    } else {
        f.velocityY = Math.min(f.velocityY, -5.2);
    }
    const tag = f.slot === 'p2' ? 'P2 ' : '';
    if (typeof spawnAfterimage === 'function') spawnAfterimage(f, '#38bdf8');
    if (typeof setComboBanner === 'function') {
        setComboBanner(f, `${tag}UPPERCUT!`, `${tag}어퍼컷 발동`, '#38bdf8', 'uppercut');
    }
    return true;
}

function evaluateCombo(att, type, crouch, nowFrame) {
    if (!att || att.comboCount <= 0) return null;
    if (nowFrame - att.lastHitTime > COMBO_WINDOW_FRAMES) return null;

    if (att.lastHitSkill === 'punch' && type === 'punch' && !crouch) {
        return {
            bonusDamage: 4,
            bonusKnockback: 8,
            label: 'UPPERCUT COMBO!',
            sub: '연계 어퍼컷 추가 타격',
            color: '#38bdf8',
            motion: 'uppercut'
        };
    }
    if (type === 'kick') {
        return {
            bonusDamage: 5,
            bonusKnockback: 10,
            label: crouch ? 'SWEEP K.O.!' : `CHAIN x${att.comboCount + 1}!`,
            sub: crouch ? '앉아 다리걸기 타격' : '콤보 마무리 강화',
            color: '#fbbf24',
            motion: crouch ? 'low_kick' : null
        };
    }
    return {
        bonusDamage: 2,
        bonusKnockback: 4,
        label: `COMBO x${att.comboCount + 1}`,
        sub: '연계 유지 중',
        color: '#a5f3fc'
    };
}
