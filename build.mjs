// 读 recipes/*.md 和 photos/，生成可以发布的 dist/。不需要安装任何东西：node build.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname, out = path.join(root, 'dist');
const nfc = s => s.normalize('NFC'); // Mac 和 Linux 的中文文件名编码可能不同
const errors = [];

const photos = {};
fs.mkdirSync(path.join(out, 'photos'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'photos'))) {
  const { name, ext } = path.parse(nfc(f));
  if (/^\.(jpe?g|png|webp)$/i.test(ext)) {
    photos[name] = name + ext;
    fs.copyFileSync(path.join(root, 'photos', f), path.join(out, 'photos', name + ext));
  } else if (/^\.hei[cf]$/i.test(ext)) errors.push(`photos/${f}：网页显示不了 HEIC，请先转成 JPG`);
}

function parse(file) {
  const raw = fs.readFileSync(path.join(root, 'recipes', file), 'utf8').replace(/\r\n/g, '\n').trim();
  const name = nfc(path.parse(file).name);
  const bad = m => errors.push(`recipes/${name}.md：${m}`);
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) { bad('开头缺少 --- 包起来的信息，参考 _template.md'); return null; }
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.search(/[:：]/);
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const sections = {};
  let cur;
  for (const line of m[2].split('\n')) {
    const h = line.match(/^##\s+(.+)/), li = line.match(/^\s*(?:[-*]|\d+[.、])\s*(.+)/);
    if (h) sections[cur = h[1].trim()] = [];
    else if (li && cur) sections[cur].push(li[1].trim());
    else if (line.trim() && cur) sections[cur].push(line.trim());
  }
  const num = k => {
    if (!meta[k]) return 0;
    if (!/^\d+$/.test(meta[k])) bad(`「${k}」只能写数字（分钟），现在是「${meta[k]}」`);
    return parseInt(meta[k]) || 0;
  };
  const timed = k => (meta[k] || '').split(/[；;]/).filter(s => s.trim()).map(s => {
    const t = s.trim().match(/^(\d+)\s+(.+)$/);
    if (!t) bad(`「${k}」要写成「分钟 做什么」，例如「15 腌肉」`);
    return t ? { min: +t[1], text: t[2] } : { min: 0, text: s };
  });
  const items = k => (sections[k] || []).map(s => {
    const t = s.match(/^(\S+)\s+(.+)$/);
    return t ? { name: t[1], amount: t[2] } : { name: s, amount: '' };
  });
  if (meta['评价'] && !['好吃', '不好吃'].includes(meta['评价'])) bad(`「评价」只能写「好吃」或「不好吃」，现在是「${meta['评价']}」`);
  if (!meta['时长']) bad('缺少「时长」');
  if (!sections['做法']) bad('缺少「## 做法」');
  const cook = num('时长'), rest = num('焖'), heat = meta['火候'] || '', pot = meta['锅'] || '蒸';
  return {
    name, // 还没有照片的菜先用 photos/placeholder.*
    photo: (p => p ? 'photos/' + encodeURIComponent(p) : null)(photos[name] || photos.placeholder),
    tags: (meta['标签'] || '').split(/[,，、]/).map(s => s.trim()).filter(Boolean),
    serves: meta['份量'] || '', status: meta['状态'] || '', bad: meta['评价'] === '不好吃', pot, heat, cook, rest,
    time: meta['时间'] || `${heat}${cook}分钟` + (rest ? ` + 盖盖子焖${rest}分钟` : ''),
    marinate: meta['腌'] || '', prep: timed('提前'), later: timed('后放'),
    main: items('主料'), seasoning: items('调料'),
    steps: sections['做法'] || [], notes: sections['备注'] || [], raw,
  };
}

const recipes = fs.readdirSync(path.join(root, 'recipes'))
  .filter(f => f.endsWith('.md') && !f.startsWith('_')).map(parse).filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
for (const p of Object.keys(photos))
  if (p !== 'placeholder' && !recipes.some(r => r.name === p)) console.warn(`提醒：photos/${photos[p]} 没有同名的菜谱，不会显示`);
if (errors.length) { console.error('没有生成，请先改这几处：\n- ' + errors.join('\n- ')); process.exit(1); }

const notes = fs.readFileSync(path.join(root, 'notes.md'), 'utf8').trim();
for (const f of fs.readdirSync(path.join(root, 'site'))) fs.copyFileSync(path.join(root, 'site', f), path.join(out, f));
fs.writeFileSync(path.join(out, 'data.js'), 'window.DATA = ' + JSON.stringify({ recipes, notes }) + ';\n');
console.log(`好了：${recipes.length} 道菜，${recipes.filter(r => photos[r.name]).length} 张照片。打开 dist/index.html 预览`);
