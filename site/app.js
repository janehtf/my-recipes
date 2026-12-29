const { recipes, notes } = window.DATA;
const app = document.getElementById('app'), bar = document.getElementById('bar'), back = document.getElementById('back');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const enc = encodeURIComponent, find = n => recipes.find(r => r.name === n);
let picked = [], q = '', tag = '', eatAt = '', eatSet = false, showBad = false; // eatSet：自己改过开饭时间

const link = r => `#/r/${enc(r.name)}`;
const todayLink = () => '#/today/' + picked.map(enc).join(',');
const pic = r => r.photo ? `<img class="pic" src="${r.photo}" alt="${esc(r.name)}" loading="lazy">`
  : `<div class="pic" aria-hidden="true"><div class="plate">${esc(plateChar(r))}</div></div>`;
// 没照片时，盘子里放一个能认出这道菜的字
const plateChar = r => (r.name.match(/[翅兰蛋汤菇饼鱼虾豆面饭]/) || [r.name[0]])[0];
const list = (tagName, xs, cls = '') => `<${tagName} class="${cls}">${xs.map(x => `<li>${esc(x)}</li>`).join('')}</${tagName}>`;
const ing = xs => `<ul class="ing">${xs.map(i => `<li><span>${esc(i.name)}</span><span>${esc(i.amount)}</span></li>`).join('')}</ul>`;
const flag = r => [r.bad && '不好吃', r.status].filter(Boolean).map(s => ` <span class="flag">${esc(s)}</span>`).join('');
const pickBtn = (r, cls) => { const on = picked.includes(r.name);
  return `<button class="${cls}" data-pick="${esc(r.name)}" aria-pressed="${on}">${on ? '已选，今天吃' : '今天吃'}</button>`; };

// notes.md 里可以写列表、表格和普通段落
function notesHtml() {
  const cells = l => l.replace(/^\||\|\s*$/g, '').split('|').map(c => esc(c.trim()));
  const kind = l => /^[-*] /.test(l) ? 'list' : l.startsWith('|') ? 'table' : 'text';
  return notes.split(/^## /m).filter(s => s.trim()).map(s => {
    const [h, ...lines] = s.split('\n'), groups = [];
    for (const l of lines.map(l => l.trim()).filter(Boolean)) {
      const g = groups[groups.length - 1];
      if (g && g.kind === kind(l) && g.kind !== 'text') g.lines.push(l); else groups.push({ kind: kind(l), lines: [l] });
    }
    return `<h2>${esc(h)}</h2>` + groups.map(({ kind, lines }) => {
      if (kind === 'list') return list('ul', lines.map(l => l.slice(2)), 'plain');
      if (kind === 'text') return `<p>${esc(lines[0])}</p>`;
      const [head, ...rows] = lines.filter(l => !/^[|\s:-]+$/.test(l)).map(cells);
      return `<div class="scroll"><table class="ref"><thead><tr>${head.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r =>
        `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }).join('');
  }).join('');
}
function body(r) {
  return `<h1>${esc(r.name)}</h1><p class="soft">${esc([r.serves, r.marinate && '腌' + r.marinate, r.time].filter(Boolean).join('，'))}${flag(r)}</p>
  <div class="cols"><div><h2>主料</h2>${ing(r.main)}<h2>调料</h2>${ing(r.seasoning)}</div>
  <div><h2>做法</h2>${list('ol', r.steps)}${r.notes.length ? `<h2>备注</h2>${list('ul', r.notes, 'plain')}` : ''}</div></div>`;
}
function cards() {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = recipes.filter(r => (!tag || r.tags.includes(tag)) && words.every(w =>
    [r.name, ...r.tags, ...[...r.main, ...r.seasoning].map(i => i.name + i.amount)].join(' ').toLowerCase().includes(w)));
  const bad = all.filter(r => r.bad).length, hit = all.filter(r => showBad || !r.bad);
  const more = document.getElementById('more');
  more.hidden = !bad;
  more.innerHTML = `<button class="quiet" data-bad>${showBad ? '收起' : '显示'}不好吃的（${bad}）</button>`;
  document.getElementById('grid').innerHTML = hit.map(r => `<div class="card"><a href="${link(r)}">${pic(r)}
    <b>${esc(r.name)}</b><small>${r.cook + r.rest}分钟${flag(r)}</small></a>${pickBtn(r, 'pick')}</div>`).join('')
    || `<p class="soft">${bad ? '只找到不好吃的。' : '没找到。换个菜名或食材试试。'}</p>`;
}
function home() {
  const tags = [...new Set(recipes.flatMap(r => r.tags))];
  app.innerHTML = `<input id="q" type="search" placeholder="搜菜名、食材、标签" aria-label="搜索" value="${esc(q)}">
    <div class="tags">${['', ...tags].map(t => `<button data-tag="${esc(t)}" aria-pressed="${t === tag}">${esc(t || '全部')}</button>`).join('')}</div>
    <div class="grid" id="grid"></div><div class="row" id="more"></div><div class="notes">${notesHtml()}</div>`;
  cards();
}
function detail(r) {
  app.innerHTML = `<div class="hero">${pic(r)}</div>${body(r)}<div class="row noprint">${pickBtn(r, 'btn')}</div>`;
}
const clock = (t, end) => {
  if (!eatAt) return t > 0 ? '+' + t : String(t).replace('-', '−');
  const [h, m] = eatAt.split(':').map(Number), x = (((h * 60 + m + t - end) % 1440) + 1440) % 1440;
  return String(x / 60 | 0).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
};
// 默认的开饭时间：墨尔本现在开始做，最早几点能吃（往后凑到整5分钟）
function earliest(ds) {
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const [h, m] = now.split(':').map(Number), p = Plan.timeline(ds);
  const x = Math.ceil((h * 60 + m + p.end - p.rows[0].t) / 5) * 5 % 1440;
  return String(x / 60 | 0).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
}
function timeTable(ds) {
  const p = Plan.timeline(ds);
  document.getElementById('time').innerHTML = `<table class="time"><tbody>${p.rows.map(r =>
    `<tr><th scope="row">${clock(r.t, p.end)}</th><td>${r.texts.map(x => `<p>${esc(x)}</p>`).join('')}</td></tr>`).join('')}</tbody></table>`;
  document.getElementById('hint').textContent = (!eatSet ? '默认按墨尔本时间现在开始做，最早能开饭的时间，可以改。' : eatAt ? '' : ds.some(d => d.pot === '蒸') ? '0 是水开上汽、第一锅放进去的时候，单位是分钟。' : '0 是最先下锅的时候，单位是分钟。')
    + (p.rounds > 1 ? `双层蒸锅一次放两道，火候不同也要分开，所以分${p.rounds}轮蒸。先蒸好的盖着保温。` : '')
    + (ds.some(d => d.heat === '电饭煲') ? '电饭煲被占用了，米饭要另外安排。' : '');
}
function today(ds) {
  if (!ds.length) { app.innerHTML = '<h1>今天吃</h1><p>还没选菜。</p><a class="btn main" href="#/">去选菜</a>'; return; }
  if (!eatSet) eatAt = earliest(ds);
  const cell = c => c ? `<button aria-pressed="false" data-done>${esc(c)}</button>` : '<span class="none">–</span>';
  app.innerHTML = `<h1>今天吃</h1><p class="soft">${ds.map(d => `<a href="${link(d)}">${esc(d.name)}</a>`).join('、')}</p>
  <h2>调料</h2><p class="soft noprint">加完一格点一下，会划掉。</p>
  <div class="scroll"><table class="season"><thead><tr><th></th>${ds.map(d => `<th scope="col">${esc(d.name)}</th>`).join('')}</tr></thead><tbody>
  <tr><th scope="row">主料</th>${ds.map(d => `<td>${d.main.map(i => esc(i.name + ' ' + i.amount)).join('<br>')}</td>`).join('')}</tr>
  ${ds.some(d => d.marinate) ? `<tr><th scope="row">腌多久</th>${ds.map(d => `<td>${esc(d.marinate) || '<span class="none">–</span>'}</td>`).join('')}</tr>` : ''}
  ${Plan.table(ds).map(r => `<tr><th scope="row">${esc(r.name)}</th>${r.cells.map(c => `<td>${cell(c)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <h2>各自的时间</h2><div class="scroll"><table><thead><tr><th>菜</th><th>时间</th><th>后放</th></tr></thead><tbody>
  ${ds.map(d => `<tr><td>${esc(d.name)}</td><td>${esc(d.time)}</td><td>${d.later.map(l => `第${l.min}分钟：${esc(l.text)}`).join('<br>') || '<span class="none">–</span>'}</td></tr>`).join('')}</tbody></table></div>
  <h2>一起做的顺序</h2><div class="row noprint"><label for="at">几点开饭</label><input id="at" type="time" value="${eatAt}"></div>
  <div class="scroll" id="time"></div><p class="soft" id="hint"></p>
  <div class="row noprint"><button class="btn" data-print>打印</button></div>`;
  timeTable(ds);
}
function exportPage() {
  app.innerHTML = `<div class="noprint"><h1>导出</h1><p>一共${recipes.length}道菜${recipes.some(r => r.bad) ? `，包括${recipes.filter(r => r.bad).length}道不好吃的` : ''}。</p>
  <div class="row"><button class="btn main" data-md>下载 Markdown（发给 Claude）</button><button class="btn" data-print>打印或存成 PDF</button></div></div>
  <div class="book">${recipes.map(r => `<article>${body(r)}</article>`).join('')}</div>`;
}
function download() {
  const text = '# 我的菜谱\n\n' + recipes.map(r => `# ${r.name}\n\n${r.raw}`).join('\n\n') + '\n\n# 其他\n\n' + notes + '\n';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  a.download = '我的菜谱.md'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function drawBar() {
  bar.hidden = !picked.length || /^#\/(today|export)/.test(location.hash);
  bar.innerHTML = `<span>${picked.map(esc).join('、')}</span><button data-clear>清空</button><a href="${todayLink()}">看今天吃（${picked.length}）</a>`;
}
function route() {
  const [, page, arg = ''] = location.hash.split('/');
  if (page === 'today') { // 选了什么菜写在网址里，可以直接把链接发给对方
    const ds = arg.split(',').map(s => find(decodeURIComponent(s))).filter(Boolean);
    picked = ds.map(d => d.name); today(ds);
  } else if (page === 'export') exportPage();
  else if (page === 'r' && find(decodeURIComponent(arg))) detail(find(decodeURIComponent(arg)));
  else home();
  back.hidden = !page;
  drawBar();
}
// 记下在站内点了几层：有上一页就退回去，从别人发的链接直接打开的就回首页
let depth = history.state?.depth ?? 0;
if (!history.state) history.replaceState({ depth }, '');
back.addEventListener('click', e => { if (depth > 0) { e.preventDefault(); history.back(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.pick) {
    picked = picked.includes(d.pick) ? picked.filter(n => n !== d.pick) : [...picked, d.pick];
    const on = picked.includes(d.pick);
    b.setAttribute('aria-pressed', on); b.textContent = on ? '已选，今天吃' : '今天吃'; drawBar();
  } else if ('tag' in d) { tag = d.tag; document.querySelectorAll('[data-tag]').forEach(x => x.setAttribute('aria-pressed', x === b)); cards(); }
  else if ('bad' in d) { showBad = !showBad; cards(); }
  else if ('done' in d) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
  else if ('clear' in d) { picked = []; route(); }
  else if ('print' in d) print();
  else if ('md' in d) download();
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') { q = e.target.value; cards(); }
  if (e.target.id === 'at') { eatAt = e.target.value; eatSet = true; timeTable(picked.map(find)); }
});
addEventListener('hashchange', () => {
  if (history.state) depth = history.state.depth; else history.replaceState({ depth: ++depth }, '');
  route(); scrollTo(0, 0);
});
route();
