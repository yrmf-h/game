// ===== 기록.js: 보스전 타이머 · 쿠키(ID+기록) 저장 · 시작 화면 (맨 마지막) =====
let startAt = 0, endAt = 0, newBest = false, best = null;
const COOKIE_KEY = 'sf_boss_records';

// ---- 쿠키 저장/불러오기 (서버 불필요) ----
function readRecords() {
    const row = document.cookie.split('; ').find(x => x.startsWith(COOKIE_KEY + '='));
    if (!row) return [];
    try {
        const list = JSON.parse(decodeURIComponent(row.slice(COOKIE_KEY.length + 1)));
        return Array.isArray(list) ? list : [];
    } catch (e) {
        return [];
    }
}

function writeRecords(list) {
    const top = list
        .filter(x => x && typeof x.id === 'string' && typeof x.sec === 'number' && !Number.isNaN(x.sec))
        .sort((a, b) => a.sec - b.sec)
        .slice(0, 5);
    const maxAge = 60 * 60 * 24 * 365; // 1년
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(JSON.stringify(top))}; max-age=${maxAge}; path=/; SameSite=Lax`;
    return top;
}

const quitBtn = document.createElement('button');
quitBtn.type = 'button';
quitBtn.textContent = '게임 종료';
quitBtn.style.cssText = 'position:absolute;top:12px;right:16px;padding:6px 12px;font-size:12px;font-weight:bold;'
    + 'color:#fff;background:#be123c;border:1px solid #fb7185;border-radius:8px;cursor:pointer;z-index:5';
quitBtn.addEventListener('click', () => {
    if (typeof exitFullscreen === 'function') exitFullscreen();
    window.close();
    setTimeout(() => {
        if (!window.closed) alert('브라우저 탭을 직접 닫아주세요 (Ctrl+W)');
    }, 150);
});
startOverlay.appendChild(quitBtn);

const board = document.createElement('div');
board.style.cssText = 'position:absolute;top:48px;right:16px;font-size:12px;text-align:right;color:#fde047;line-height:1.5';
startOverlay.appendChild(board);

function showRecords() {
    const top = readRecords().sort((a, b) => a.sec - b.sec).slice(0, 5);
    best = top.length ? top[0].sec : null;
    if (top.length === 0) {
        board.textContent = '보스 클리어 TOP 5\n기록 없음';
    } else {
        board.textContent = ['보스 클리어 TOP 5', ...top.map((x, i) => `${i + 1}위 ${x.id} ${x.sec.toFixed(2)}초`)].join('\n');
    }
    board.style.whiteSpace = 'pre';
}
showRecords();

// ---- 아이디 입력창 (비밀번호 없음) ----
const panel = document.createElement('div');
panel.style.cssText = 'display:none;position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);z-index:20;'
    + 'background:#0f172a;border:2px solid #facc15;border-radius:12px;padding:18px;color:#fff;text-align:center;width:300px';
panel.innerHTML = `<b></b><br>
    <input placeholder="아이디 (닉네임)" maxlength="20" style="margin:10px 8px;padding:8px;width:220px;user-select:text"><br>
    <button type="button">기록 저장</button> <button type="button">건너뛰기</button>
    <div style="font-size:12px;color:#cbd5e1;margin-top:8px">기록은 이 브라우저 쿠키에 저장됩니다</div>`;
document.getElementById('gameWrapper').appendChild(panel);
const title = panel.querySelector('b');
const idBox = panel.querySelector('input');
const [saveBtn, skipBtn] = panel.querySelectorAll('button');
const message = panel.querySelector('div');
let pendingSec = null;

function closePanel() {
    panel.style.display = 'none';
    pendingSec = null;
    if (endActions) endActions.style.display = '';
    restartBtn.style.display = 'block';
    if (typeof homeBtn !== 'undefined' && homeBtn) homeBtn.style.display = 'block';
}

function submit() {
    if (pendingSec === null) return;
    const id = idBox.value.trim();
    if (!id) {
        message.style.color = '#fca5a5';
        message.textContent = '아이디를 입력해주세요';
        idBox.focus();
        return;
    }
    const list = readRecords();
    const existing = list.find(x => x.id === id);
    if (existing) {
        if (pendingSec < existing.sec) existing.sec = pendingSec;
    } else {
        list.push({ id, sec: pendingSec });
    }
    writeRecords(list);
    closePanel();
    showRecords();
}
saveBtn.addEventListener('click', submit);
skipBtn.addEventListener('click', closePanel);
panel.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') submit();
});

function askRecord(sec) {
    pendingSec = sec;
    restartBtn.style.display = 'none';
    setTimeout(() => {
        title.textContent = `클리어 ${sec.toFixed(2)}초`;
        message.style.color = '#cbd5e1';
        message.textContent = '기록은 이 브라우저 쿠키에 저장됩니다';
        panel.style.display = 'block';
        for (const k in keys) keys[k] = false;
        idBox.focus();
    }, 1200);
}

// ---- 타이머 ----
const timeReset = resetMatch;
resetMatch = function (keep) {
    timeReset(keep);
    startAt = performance.now();
    endAt = 0;
    newBest = false;
};

const timeDamage = applyDamage;
applyDamage = function (att, def, ...rest) {
    timeDamage(att, def, ...rest);
    if (gameMode === 'boss' && def === p2 && p2.hp <= 0 && !endAt) {
        endAt = performance.now();
        const sec = Math.round((endAt - startAt) / 10) / 100;
        newBest = best === null || sec < best;
        askRecord(sec);
    }
};

const timeDraw = draw;
draw = function () {
    timeDraw();
    if (gameMode !== 'boss' || !isGameStarted) return;
    if (p1.hp <= 0 && !endAt) endAt = performance.now();
    const sec = ((endAt || performance.now()) - startAt) / 1000;
    text(sec.toFixed(2), 530, 44, 24, '#fde047', 'center');
    if (p2.hp <= 0) text(`클리어 시간 ${sec.toFixed(2)}초${newBest ? '  ★ 최고 기록!' : ''}`,
        530, 200, 26, '#fff', 'center');
};

// ---- 시작 화면으로 ----
function goHome() {
    isGameStarted = false;
    resetMatch(false);
    for (const k in keys) keys[k] = false;
    startOverlay.style.display = 'flex';
    showRecords();
}
restartBtn.textContent = '다시하기 (Enter)';
if (typeof homeBtn !== 'undefined' && homeBtn) {
    homeBtn.addEventListener('click', () => {
        closePanel();
        goHome();
    });
}

window.addEventListener('keydown', e => {
    if (pendingSec !== null) {
        if (!panel.contains(e.target)) e.stopPropagation();
        return;
    }
    if (isGameStarted && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        goHome();
    }
}, true);
