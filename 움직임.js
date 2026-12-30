// ===== 움직임.js: 날라차기(W->E) · 내려찍기(공중 W) · 다운 물리 전담 =====
function recordKickForFlying(f) {
    if (!f) return;
    f.lastKickTime = frameCount;
    f.flyingKickArmedTimer = 28;
}

function tryFlyingKickCommand(f) {
    if (!f || f.knockdownTimer > 0 || f.isBlocking) return false;
    const armed = (f.flyingKickArmedTimer || 0) > 0 && (frameCount - (f.lastKickTime || -999)) <= 32;
    if (!armed) return false;
    if ((f.cooldowns.kick || 0) > 10 && (f.cooldowns.dash || 0) > 12) return false;

    f.flyingKickArmedTimer = 0;
    f.cooldowns.kick = Math.min(f.cooldowns.kick || 0, 6);
    f.cooldowns.dash = 24;
    f.hasHitThisAttack = false;
    f.isAirSlamming = false;
    f.isJumping = true;
    f.velocityY = Math.min(f.velocityY, -6.5);
    f.attackTimer = 20;
    f.activeAttack = {
        skillType: 'kick',
        spec: spec(21, 114, 18, 38, 34, 'rgba(251,191,36,0.98)', '#fbbf24', 'flying_kick'),
        wasCrouching: false,
        dashSpeed: 11.5
    };
    if (typeof spawnAfterimage === 'function') spawnAfterimage(f, '#fbbf24');
    if (typeof setComboBanner === 'function') {
        setComboBanner(f, `${f.slot === 'p2' ? 'P2 ' : ''}FLYING KICK!`, `${f.slot === 'p2' ? 'P2 ' : ''}날라차기 발동`, '#fbbf24', 'flying_kick');
    }
    return true;
}

function tryJumpKickMove(f, skill) {
    if (!f || !f.isJumping) return null;
    // 공중에서 W는 무조건 내려찍기(air_slam)
    return {
        isAirSlamming: true,
        velocityY: 19.5,
        attackTimer: 28,
        activeAttack: {
            skillType: 'kick',
            spec: skill.airSlam,
            wasCrouching: false,
            dashSpeed: 0
        }
    };
}


function startBackLaunch(f, dir, knock) {
    f.knockdownTimer = f.knockdownMax || 48;
    f.launchDir = dir || 1;
    f.launchVx = (dir || 1) * Math.max(6, Math.min(15, knock * 0.45));
    f.launchVy = -11.5;
    f.airLaunched = true;
    f.landedOnce = false;
    f.activeAttack = null;
    f.attackTimer = 0;
    f.isAirSlamming = false;
}

function updateBackLaunch(f) {
    if (!f || f.knockdownTimer <= 0) return false;
    f.knockdownTimer--;
    if (f.airLaunched) {
        f.launchVy += GRAVITY * 0.85;
        f.x += f.launchVx;
        f.y += f.launchVy;
        if (typeof clampX === 'function') clampX(f);
        if (f.y >= GROUND_Y - f.height) {
            f.y = GROUND_Y - f.height;
            f.launchVy = 0;
            f.launchVx *= 0.45;
            if (!f.landedOnce) {
                f.landedOnce = true;
                if (typeof spawnShockwave === 'function') {
                    spawnShockwave(f.x + f.width / 2, GROUND_Y, '#fb7185', 90, 3);
                }
            }
            if (f.knockdownTimer < 14) f.airLaunched = false;
        }
    } else {
        f.x += f.launchVx * 0.25;
        if (typeof clampX === 'function') clampX(f);
    }
    if (f.knockdownTimer <= 0) {
        f.airLaunched = false;
        f.landedOnce = false;
        f.y = GROUND_Y - f.height;
        f.height = f.normalHeight;
        f.isCrouching = false;
    }
    return true;
}

function drawBackLaunchFighter(f) {
    const cx = f.x + f.width / 2;
    const cy = f.y + f.height / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((f.launchDir || 1) * -1.25);
    ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : f.color;
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-f.width * 0.5, -f.height * 0.28, f.width, f.height * 0.56, 12);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}
