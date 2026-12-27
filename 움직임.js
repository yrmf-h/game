// ===== 동작: 날라차기 · 공중 대시 · 겹침 방지 =====
const baseTrigger = triggerSkill;
triggerSkill = function (f, opp, type) {
    if (!isGameStarted || p1.hp <= 0 || p2.hp <= 0 || f.isBlocking) return;

    if (type === 'kick' && f.dashWindow > 0 && !f.isAirSlamming && f.cooldowns.kick <= 6) {
        if (f.isCrouching) {
            f.y += f.height - f.normalHeight;
            f.height = f.normalHeight;
            f.isCrouching = false;
        }
        f.velocityY = f.isJumping ? 0 : -6;
        f.isJumping = true;
        f.dashWindow = 0;
        f.activeAttack = {
            skillType: 'kick',
            spec: { damage: FLYING_KICK.damage, reach: FLYING_KICK.reach, offsetY: 55, height: 45,
                    knockback: FLYING_KICK.knockback,
                    color: 'rgba(251,146,60,0.98)', glow: '#f97316', motion: 'kick' },
            wasCrouching: false, dashSpeed: FLYING_KICK.speed, flying: true, comboMotion: null
        };
        f.attackTimer = 22;
        f.cooldowns.kick = SKILLS.kick.cooldown;
        f.hasHitThisAttack = false;
        setComboBanner(f, '날라차기!', '대시 → 발차기', '#fb923c');
        return;
    }

    if (type === 'dash' && (f.isAirSlamming || (f.isJumping && f.airDashUsed))) return;

    const before = f.activeAttack;
    baseTrigger(f, opp, type);
    if (type === 'dash' && f.activeAttack && f.activeAttack !== before) {
        f.dashWindow = 30;
        if (f.isJumping) f.airDashUsed = true;
    }
};

const baseUpdate = updateManualFighter;
updateManualFighter = function (f, opp, controls) {
    const act = f.activeAttack;
    const airMove = f.isJumping && act && act.dashSpeed > 0;
    const y0 = f.y;
    baseUpdate(f, opp, controls);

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
    if (f.dashWindow > 0) f.dashWindow--;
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
