// ===== 콤보 설정 (한 줄이 콤보 하나) =====
// prev: 직전에 맞힌 기술, next: 이번 기술, crouch: true면 앉아서만
const COMBOS = [
    { prev: ['punch'], next: ['punch'], bonus: 4, push: 8,
      name: '원투 펀치!', sub: '펀치 → 펀치', color: '#7dd3fc', motion: 'double_jab' },
    { prev: ['punch'], next: ['kick'], bonus: 7, push: 14,
      name: '스윕 킥 콤보!', sub: '펀치 → 발차기', color: '#fbbf24', motion: 'sweep_arc' },
    { prev: ['kick'], next: ['kick'], crouch: true, bonus: 7, push: 14,
      name: '스윕 킥 콤보!', sub: '앉아 발차기 연계', color: '#fbbf24', motion: 'sweep_arc' },
    { prev: ['dash'], next: ['punch', 'kick'], bonus: 9, push: 16,
      name: '대시 연타 피니시!', sub: '대시 → 연속타', color: '#34d399', motion: 'dash_cross' },
    { prev: ['punch', 'kick', 'dash'], next: ['ult'], bonus: 12, push: 20,
      name: '궁극기 연계 피니시!', sub: '콤보 → 궁극기', color: '#fb7185', motion: 'ult_burst' }
];

evaluateCombo = function (attacker, skillType, wasCrouching, nowFrame) {
    const inTime = nowFrame - attacker.lastHitTime <= COMBO_WINDOW_FRAMES;
    const prev = inTime ? attacker.lastHitSkill : null;
    const c = COMBOS.find(c => c.prev.includes(prev) && c.next.includes(skillType)
                               && (!c.crouch || wasCrouching));
    attacker.lastHitSkill = skillType;
    attacker.lastHitTime = nowFrame;
    if (!c) return { bonusDamage: 0, bonusKnockback: 0, label: null, sub: '', color: '#ffd166', comboMotion: null };
    return { bonusDamage: c.bonus, bonusKnockback: c.push, label: c.name,
             sub: `${c.sub} (+${c.bonus} DMG)`, color: c.color, comboMotion: c.motion };
};
