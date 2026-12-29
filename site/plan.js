// 「今天吃」的计算：调料对照表和时间线。
(() => {
  const LAYERS = 2;   // 双层蒸锅，一轮最多蒸两道
  const REFILL = 3;   // 两轮之间补热水、等水再开的分钟数
  const BOIL = 10;    // 第一轮之前烧水的分钟数
  const SAME = { 姜丝: '姜', 姜末: '姜', 姜片: '姜', 蒜末: '蒜', 黑胡椒: '胡椒', 白胡椒: '胡椒', 白胡椒或黑胡椒: '胡椒', 糖: '白糖' };
  const ORDER = ['生抽', '老抽', '蚝油', '料酒', '白糖', '盐', '胡椒', '淀粉', '姜', '蒜', '葱', '八角', '水', '油', '香油'];

  function table(dishes) {
    const rows = new Map();
    dishes.forEach((d, i) => d.seasoning.forEach(s => {
      const key = SAME[s.name] || s.name;
      if (!rows.has(key)) rows.set(key, dishes.map(() => ''));
      const cell = (key === s.name ? '' : s.name + ' ') + s.amount || '适量';
      rows.get(key)[i] += (rows.get(key)[i] ? '；' : '') + cell;
    }));
    const rank = k => { const i = ORDER.indexOf(k); return i < 0 ? 99 : i; };
    return [...rows].sort((a, b) => rank(a[0]) - rank(b[0])).map(([name, cells]) => ({ name, cells }));
  }

  // 0 = 第一轮上锅（水开上汽）。汤和炒菜倒推，和最后一轮一起好。
  function timeline(dishes) {
    const ev = [], add = (t, text) => ev.push({ t, text });
    const prep = (d, start) => d.prep.forEach(p => add(start - p.min, `${d.name}：${p.text}`));
    const steam = dishes.filter(d => d.pot === '蒸'), other = dishes.filter(d => d.pot !== '蒸');
    const heats = [...new Set(steam.map(d => d.heat))].sort((a, b) => (b === '大火') - (a === '大火'));
    const rounds = heats.flatMap(h => {
      const g = steam.filter(d => d.heat === h), r = [];
      for (let i = 0; i < g.length; i += LAYERS) r.push(g.slice(i, i + LAYERS));
      return r;
    });
    let t = 0;
    rounds.forEach((r, i) => {
      if (i) { add(t, '蒸锅补热水，等水再开'); t += REFILL; }
      else add(-BOIL, dishes.some(d => d.heat === '电饭煲') ? '蒸锅烧水' : '蒸锅烧水，同时煮饭');
      add(t, `${r.map(d => d.name + (r.length > 1 && d.later.length ? '（放上层）' : '')).join('、')}上锅，${r[0].heat}`);
      const off = Math.max(...r.map(d => d.cook));
      r.forEach(d => { prep(d, t); d.later.forEach(l => add(t + l.min, `${d.name}：${l.text}`)); });
      for (const c of [...new Set(r.map(d => d.cook))]) {
        const done = r.filter(d => d.cook === c), rest = done.filter(d => d.rest), now = done.filter(d => !d.rest);
        add(t + c, [c === off ? '关火' : '先别关火', now.length && `端出${now.map(d => d.name).join('、')}`,
          ...rest.map(d => `${d.name}盖着焖${d.rest}分钟`)].filter(Boolean).join('，'));
      }
      t += Math.max(...r.map(d => d.cook + d.rest));
    });
    const end = t || Math.max(0, ...other.map(d => d.cook + d.rest));
    other.forEach(d => {
      const s = end - d.cook - d.rest;
      prep(d, s); add(s, `${d.name}：开始${d.heat}${d.pot}，${d.cook}分钟`);
      d.later.forEach(l => add(s + l.min, `${d.name}：${l.text}`));
    });
    add(end, '开饭');
    const by = new Map();
    ev.map((e, i) => ({ ...e, i })).sort((a, b) => a.t - b.t || a.i - b.i)
      .forEach(e => by.set(e.t, [...(by.get(e.t) || []), e.text]));
    return { end, rounds: rounds.length, rows: [...by].map(([t, texts]) => ({ t, texts })) };
  }
  globalThis.Plan = { table, timeline };
})();
