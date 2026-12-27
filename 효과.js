// ===== 효과.js: 타격감 · 그래픽 · 효과음 (맨 마지막에 불러오기) =====
let audio, numbers = [], flash = 0;
const wake = () => { audio = audio || new AudioContext(); audio.resume(); };
document.addEventListener('keydown', wake);
document.addEventListener('click', wake);

function sound(freq, end, time, type = 'square', vol = 0.08) {
    if (!audio) return;
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(end, t + time);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + time);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + time);
}

// ---- 타격감 ----
const fxDamage = applyDamage;
applyDamage = function (att, def, ...rest) {
    const hp = def.hp;
    fxDamage(att, def, ...rest);
    const dealt = Math.round(hp - def.hp);
    const x = def.x + def.width / 2, y = def.y + def.height / 3;
    if (dealt <= 0) { sound(1200, 600, 0.15, 'triangle'); return; } // 쉴드
    const big = dealt >= 16;
    numbers.push({ x, y, n: dealt, life: 45, big });
    spawnParticles(x, y, big ? '#fb923c' : '#fde047', big ? 28 : 14, big ? 1.7 : 1.1);
    spawnShockwave(x, y, '#ffffff', big ? 130 : 65, big ? 7 : 3);
    hitStop = Math.max(hitStop, big ? 9 : 5);
    screenShake = Math.max(screenShake, big ? 20 : 9);
    sound(big ? 160 : 260, 40, big ? 0.28 : 0.12, 'sawtooth', big ? 0.18 : 0.1);
    if (big) flash = 0.45;
    if (def.hp <= 0) {
        hitStop = 40; flash = 0.9; screenShake = 30;
        spawnShockwave(x, y, '#facc15', 320, 10);
        sound(400, 30, 0.9, 'sawtooth', 0.2);
    }
};

const fxTrigger = triggerSkill;
triggerSkill = function (f, opp, type) {
    const before = f.activeAttack;
    fxTrigger(f, opp, type);
    if (!f.activeAttack || f.activeAttack === before) return;
    if (type === 'ult') sound(90, 900, 0.5, 'sawtooth', 0.15);
    else sound(500, 180, 0.07, 'triangle', 0.05);
};

// ---- 그래픽 ----
function glow(color, blur, fn) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    fn();
    ctx.restore();
}
function round(x, y, w, h, color, r = 10) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}
function poly(color, pts) {
    ctx.fillStyle = color;
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fill();
}

drawFighter = function (f) {
    const boss = gameMode === 'boss' && f === p2;
    const d = f.facing, cx = f.x + f.width / 2, front = d === 1 ? f.x + f.width : f.x;
    const rage = boss && f.hp <= f.maxHp * 0.5;
    const bob = f.isJumping || f.attackTimer > 0 ? 0 : Math.sin(frameCount * 0.09) * 2;
    round(cx - f.width * 0.6, GROUND_Y - 4, f.width * 1.2, 12, 'rgba(0,0,0,0.4)');

    const body = f.hitFlash > 0 ? '#fff' : (f.stun > 0 ? '#94a3b8' : f.color);
    glow(rage ? '#ff1744' : f.glow, rage ? 32 : 16,
        () => round(f.x, f.y + bob, f.width, f.height - bob, body, 14));
    round(f.x, f.y + bob + (boss ? 40 : 30), f.width, 8, 'rgba(255,255,255,0.35)', 2);
    if (boss) for (const s of [14, f.width - 14])
        poly(rage ? '#fb7185' : '#facc15', [[f.x + s - 11, f.y + bob], [f.x + s, f.y - 26], [f.x + s + 11, f.y + bob]]);
    const ex = front - d * 18, ey = f.y + bob + (f.isCrouching ? 13 : 18);
    round(ex - 8, ey, 16, 9, '#fff', 3);
    round(ex + d * 3 - 3, ey + 1, 6, 7, rage ? '#ff1744' : '#111', 2);
    round(front - d * 4 - 9, f.y + f.height * 0.48 + bob, 18, 18, '#fff', 9); // 주먹

    const a = f.activeAttack;
    const move = boss && f.aiState === 'attack' ? f.activeMove : null;
    const hit = a ? getMeleeBox(f) : (move ? getBossMeleeBox() : null);
    if (hit) {
        const color = a ? a.spec.color : move.color;
        const tip = d === 1 ? hit.x + hit.width : hit.x;
        const mid = hit.y + hit.height / 2;
        glow(color, 24, () => {
            if ((a && a.upper) || (move && move.upper)) {
                ctx.strokeStyle = color;
                ctx.lineWidth = 14;
                ctx.beginPath();
                ctx.arc(front, hit.y + hit.height * 0.6, hit.width, d === 1 ? -1.6 : Math.PI + 0.6,
                    d === 1 ? 0.9 : Math.PI * 1.5 + 0.1);
                ctx.stroke();
            } else {
                poly(color, [[front, hit.y], [tip, mid], [front, hit.y + hit.height]]);
                round(tip - 13, mid - 13, 26, 26, '#fff', 13);
            }
        });
    }
    if (boss && f.aiState === 'windup') glow('#ffbe0b', 20, () =>
        text('!', cx, f.y - 34, 34, frameCount % 8 < 4 ? '#ffbe0b' : '#fff', 'center'));
    if (boss && (f.guardHits > 0 || f.ultShieldTimer > 0)) glow('#c084fc', 30, () => {
        ctx.strokeStyle = '#f0abfc';
        ctx.fillStyle = 'rgba(192,132,252,0.18)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, f.y + f.height / 2, f.height * 0.65 + Math.sin(frameCount * 0.3) * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    });
};

drawBar = function (f, x, name) {
    f.ghost = Math.max(f.hp, (f.ghost || f.hp) - 0.6); // 깎인 체력 잔상
    round(x - 4, 18, 423, 50, 'rgba(5,8,18,0.8)', 8);
    box(x, 22, 415 * f.ghost / f.maxHp, 26, '#fff7ae');
    glow(f.glow, 14, () => box(x, 22, 415 * f.hp / f.maxHp, 26, f.hp > f.maxHp * 0.3 ? f.color : '#ef4444'));
    box(x, 54, 415, 9, '#0f172a');
    box(x, 54, 415 * f.ult / 100, 9, f.ult >= 100 && frameCount % 20 < 10 ? '#fff' : '#fb7185');
    text(`${name}  ${Math.ceil(f.hp)} / ${f.maxHp}`, x + 10, 40);
    if (f.comboCount >= 2) text(`${f.comboCount} HIT!`, x + 10, 104, 30, f.glow);
};

draw = function () {
    const boss = gameMode === 'boss';
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, boss ? '#12071f' : '#0b1021');
    sky.addColorStop(0.7, boss ? '#581c87' : '#312e81');
    sky.addColorStop(1, boss ? '#be123c' : '#be185d');
    box(-30, -30, 1120, GROUND_Y + 30, sky);
    [190, 530, 870].forEach((bx, i) => {
        const s = Math.sin(frameCount * 0.02 + i * 1.7) * 60;
        poly('rgba(165,180,252,0.09)', [[bx - 24, 0], [bx + 24, 0], [bx + s + 125, GROUND_Y], [bx + s - 125, GROUND_Y]]);
    });
    poly('#11162a', [[0, GROUND_Y], [170, 265], [380, GROUND_Y], [620, 215], [860, GROUND_Y], [1060, 255], [1060, GROUND_Y]]);
    box(-30, GROUND_Y, 1120, 130, '#141729');
    glow('#f472b6', 18, () => box(-30, GROUND_Y, 1120, 4, '#fdf2f8'));

    for (const a of afterimages) { ctx.globalAlpha = Math.max(0, a.alpha); round(a.x, a.y, a.width, a.height, a.color, 14); }
    ctx.globalAlpha = 1;
    drawFighter(p1);
    drawFighter(p2);
    for (const p of projectiles) glow(p.color, 30, () => {
        round(p.x, p.y, p.width, p.height, p.color, p.height / 2);
        round(p.x + p.width * 0.2, p.y + p.height * 0.3, p.width * 0.6, p.height * 0.4, '#fff', p.height / 4);
    });
    for (const s of shockwaves) glow(s.color, 14, () => {
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.lineWidth;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.stroke();
    });
    for (const p of particles) box(p.x, p.y, p.size, p.size, p.color, p.alpha);
    for (const n of numbers) {
        n.y -= 1.2;
        ctx.globalAlpha = Math.min(1, n.life-- / 20);
        glow('#000', 6, () => text(n.n, n.x, n.y, n.big ? 40 : 24, n.big ? '#fb923c' : '#fde047', 'center'));
        ctx.globalAlpha = 1;
    }
    numbers = numbers.filter(n => n.life > 0);

    drawBar(p1, 601, `P1 (승 ${wins.p1})`);
    drawBar(p2, 44, boss ? 'BOSS' : gameMode === '2p' ? `P2 (승 ${wins.p2})` : 'DUMMY');

    if (ultCutIn.timer > 0) {
        box(-30, 165, 1120, 70, '#e11d48', 0.8);
        glow('#fff', 20, () => text(ultCutIn.title, 430 + (26 - ultCutIn.timer) * 8, 213, 40, '#fff', 'center'));
    }
    const banner = p1.comboBanner.timer > 0 ? p1.comboBanner : p2.comboBanner;
    if (banner.timer > 0) glow(banner.color, 18, () => {
        text(banner.text, 530, 130, 26 + Math.max(0, banner.timer - 78), banner.color, 'center');
        text(banner.sub || '', 530, 154, 13, '#fff', 'center');
    });
    text(gameMode === '2p' ? '파랑  M 펀치 · , 발차기 · . 대시 · / 궁   |   빨강  E 펀치 · R 발차기 · T 대시 · Y 궁'
        : 'Q 펀치 · W 발차기 · E 대시 · Space 궁 · Q→↑ 어퍼컷 · W→E 날라차기', 530, 542, 14, '#cbd5e1', 'center');
    if (flash > 0) { box(-30, -30, 1120, 620, '#fff', flash); flash -= 0.07; }
    if (gameMode !== 'practice' && (p1.hp <= 0 || p2.hp <= 0)) {
        box(-30, -30, 1120, 620, '#050812', 0.55);
        glow('#facc15', 30, () => text(p2.hp <= 0 ? 'K.O!  PLAYER 1 WIN' : (boss ? 'K.O!  BOSS WIN' : 'K.O!  PLAYER 2 WIN'),
            530, 270, 56, '#facc15', 'center'));
        text('Enter 로 다시 싸우기', 530, 320, 18, '#fff', 'center');
    }
};