// Mermaid 흐름도(flowchart, graph)를 읽고 쓰고 배치합니다. 화면과 무관한 함수만 둡니다.
window.FLOW = (() => {
  const SHAPES = [['(((', [')))']], ['((', ['))']], ['([', ['])']], ['[[', [']]']], ['[(', [')]']], ['[/', ['/]', '\\]']], ['[\\', ['\\]', '/]']],
    ['{{', ['}}']], ['{', ['}']], ['(', [')']], ['[', [']']], ['>', [']']]];
  const ID = /[\p{L}\p{N}_]+(?:[-.][\p{L}\p{N}_]+)*/uy;
  const PLAIN = /(<|[xo](?=[-=]))?(~~~+|--+[->]|--+[xo](?=\s|$)|-\.+->?|==+[=>]|==+[xo](?=\s|$))/y;
  const INLINE = /(<|[xo](?=[-=]))?(?:--\s*(?![->])(.+?)\s*--+[->xo]|-\.\s*(.+?)\s*\.+->?|==\s*(?![=>])(.+?)\s*==+[=>xo])/y;
  const ENT = { quot: '"', amp: '&', lt: '<', gt: '>', nbsp: ' ', apos: "'" };
  const decode = s => s.replace(/[#&](#?\w+);/g, (m, k) => {
    if (ENT[k]) return ENT[k];
    const n = Number(k.replace('#', ''));
    return Number.isInteger(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
  });
  const clean = s => {
    s = s.trim();
    if (s.length > 1 && s[0] === '"' && s.endsWith('"')) s = s.slice(1, -1).trim();
    if (s.length > 1 && s[0] === '`' && s.endsWith('`')) s = s.slice(1, -1);
    s = s.replace(/<br\s*\/?>|\\n/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '').replace(/\bfa[a-z]?:fa-[\w-]+/g, '');
    return decode(s).split('\n').map(l => l.trim()).filter(Boolean);
  };

  class FlowError extends Error {
    constructor(line, message) { super(`${line}번째 줄: ${message}`); this.line = line; }
  }

  // 따옴표 안의 줄바꿈과 세미콜론은 문장을 끊지 않습니다.
  function statements(src) {
    const out = [];
    let buf = '', line = 1, start = 1, quote = 0;
    const flush = () => { if (buf.trim()) out.push({ text: buf.trim(), line: start }); buf = ''; start = line; };
    for (const c of src) {
      if (c === '"') quote = quote ? 0 : line;
      if (!quote && (c === '\n' || (c === ';' && !/[#&]#?\w+$/.test(buf)))) { if (c === '\n') line++; flush(); continue; }
      if (c === '\n') line++;
      if (!buf.trim()) start = line;
      buf += c;
    }
    if (quote) throw new FlowError(quote, '따옴표(")가 닫히지 않았어요.');
    flush();
    return out;
  }

  function parse(source) {
    const src = source.replace(/\r\n?/g, '\n').replace(/^\s*---\n[\s\S]*?\n---(?=\n)/, m => m.replace(/[^\n]/g, ''))
      .split('\n').map(l => /^\s*(%%|```)/.test(l) ? '' : l).join('\n');
    const list = statements(src);
    if (!list.length) throw new FlowError(1, '"flowchart LR"로 시작해 주세요.');
    const head = /^(?:flowchart(?:-elk)?|graph)(?:\s+(TB|TD|BT|RL|LR))?(?=\s|$)/.exec(list[0].text);
    if (!head) throw new FlowError(list[0].line, /^(\w+Diagram(-v2)?|gantt|pie|mindmap|timeline|journey|gitGraph|C4\w+|quadrantChart|block-beta|architecture-beta)\b/.test(list[0].text)
      ? '흐름도(flowchart, graph)만 그릴 수 있어요.' : '"flowchart LR"로 시작해 주세요.');
    const dir = (head[1] || 'TB').replace('TD', 'TB');
    const rest = list[0].text.slice(head[0].length).trim();
    if (rest) list[0].text = rest; else list.shift();

    const nodes = new Map(), groups = new Map(), edges = [], stack = [], edgeIds = new Set(), notes = new Set();
    const marks = new Map();
    let auto = 0;

    const touch = id => {
      let n = nodes.get(id);
      if (!n) nodes.set(id, n = { id, lines: null, g: '', start: false });
      if (!n.g && stack.length) n.g = stack.at(-1).id;
      return n;
    };

    function chain(text, line) {
      let i = 0;
      const ws = () => { while (/\s/.test(text[i] || '')) i++; };
      const take = re => { re.lastIndex = i; const m = re.exec(text); if (m) i = re.lastIndex; return m; };
      const near = () => { const s = text.slice(i, i + 16); return s ? `"${s}" 부분을 읽지 못했어요.` : '연결할 노드가 빠졌어요.'; };
      function one() {
        ws();
        const m = take(ID);
        if (!m) throw new FlowError(line, near());
        const n = touch(m[0]);
        if (text.startsWith('@{', i)) {
          const end = text.indexOf('}', i);
          if (end < 0) throw new FlowError(line, '"}"가 닫히지 않았어요.');
          const l = /\blabel\s*:\s*("[^"]*"|[^,}]+)/.exec(text.slice(i, end));
          if (l) n.lines = clean(l[1]);
          i = end + 1;
        } else {
          const s = SHAPES.find(([o]) => text.startsWith(o, i));
          if (s) {
            const from = i + s[0].length;
            let look = from;
            if (/^\s*"/.test(text.slice(from))) look = text.indexOf('"', text.indexOf('"', from) + 1) + 1;
            const ends = s[1].map(c => [text.indexOf(c, look), c]).filter(e => e[0] >= 0).sort((a, b) => a[0] - b[0]);
            if (!ends.length) throw new FlowError(line, `"${s[1][0]}"가 닫히지 않았어요.`);
            n.lines = clean(text.slice(from, ends[0][0]));
            i = ends[0][0] + ends[0][1].length;
          }
        }
        const cls = take(/:::([\w-]+(?:,[\w-]+)*)/y);
        if (cls && cls[1].split(',').includes('start')) n.start = true;
        return n.id;
      }
      function many() {
        const ids = [one()];
        for (ws(); text[i] === '&'; ws()) { i++; ids.push(one()); }
        return ids;
      }
      let from = many();
      for (ws(); i < text.length; ws()) {
        const eid = take(/([\w-]+)@(?=[<xo]?[-=~])/y);
        if (eid) edgeIds.add(eid[1]);
        const m = take(PLAIN) || take(INLINE);
        if (!m) throw new FlowError(line, near());
        let label = m.length === 3 ? '' : m[2] || m[3] || m[4]; // PLAIN의 m[2]는 선 모양입니다
        ws();
        if (text[i] === '|') {
          const quoted = /^\|\s*"[^"]*"/.exec(text.slice(i));
          const end = text.indexOf('|', i + (quoted ? quoted[0].length : 1));
          if (end < 0) throw new FlowError(line, '선 위 글자의 "|"가 닫히지 않았어요.');
          label = text.slice(i + 1, end);
          i = end + 1;
        }
        const to = many(), hidden = m[0].startsWith('~');
        if (!hidden && !/>$/.test(m[0]) && !/[xo]$/.test(m[0])) notes.add('화살표 없는 선은 화살표로 그렸어요.');
        if (!hidden) for (const a of from) for (const b of to) {
          edges.push({ a, b, label: clean(label).join(' '), line });
          if (m[1] === '<') edges.push({ a: b, b: a, label: '', line });
        }
        from = to;
      }
    }

    for (const { text, line } of list) {
      let m;
      if ((m = /^subgraph(?:\s+([\s\S]*))?$/.exec(text))) {
        const t = (m[1] || '').trim(), k = /^([^\s["]+)\s*\[([\s\S]*)\]$/.exec(t);
        let id = k ? k[1] : clean(t).join(' ');
        if (!id) id = `subgraph${++auto}`;
        if (!groups.has(id)) groups.set(id, { id, name: (k ? clean(k[2]).join(' ') : clean(t).join(' ')) || '서버', p: stack.at(-1)?.id || '', zone: '' });
        stack.push({ id, line });
      } else if (text === 'end') {
        if (!stack.pop()) throw new FlowError(line, '짝이 없는 "end"예요.');
      } else if ((m = /^class\s+(\S+(?:\s*,\s*\S+)*)\s+([\w-]+)$/.exec(text))) {
        const zone = /^zone(Gray|Blue|Green|Purple|Orange)?$/.exec(m[2]);
        if (zone) for (const id of m[1].split(',')) marks.set(id.trim(), (zone[1] || 'gray').toLowerCase());
        else if (m[2] === 'server') for (const id of m[1].split(',')) marks.set(id.trim(), '');
        else if (m[2] === 'start') for (const id of m[1].split(',')) touch(id.trim()).start = true;
      } else if (/^(direction\s+(TB|TD|BT|RL|LR)|(style|linkStyle|classDef|click)\s[\s\S]*|acc(Title|Descr)\s*[:{][\s\S]*)$/.test(text)) {
        continue;
      } else if ((m = /^([\w-]+)@\{/.exec(text)) && edgeIds.has(m[1])) {
        continue;
      } else chain(text, line);
    }
    if (stack.length) throw new FlowError(stack.at(-1).line, 'subgraph를 닫는 "end"가 없어요.');

    // 다른 상자를 품은 subgraph는 묶음, 나머지는 서버입니다. class로 직접 정할 수 있고, 서버 바로 안에는 묶음만 들어갑니다.
    for (const g of groups.values()) if (marks.get(g.id)) g.zone = marks.get(g.id);
    for (const g of groups.values()) if (g.p && !marks.has(g.p)) groups.get(g.p).zone ||= 'gray';
    for (const g of groups.values()) if (g.p && !g.zone) groups.get(g.p).zone ||= 'gray';
    // 상자 이름을 선 끝에 쓰면 노드가 아니라 상자를 가리킵니다.
    for (const id of groups.keys()) nodes.delete(id);
    const around = id => { const r = [id]; for (let g = groups.get(nodes.has(id) ? nodes.get(id).g : groups.get(id).p); g; g = groups.get(g.p)) r.push(g.id); return r; };
    const seen = new Map();
    for (const e of edges) {
      if (e.a === e.b) { notes.add('자기 자신으로 돌아오는 선은 그리지 않았어요.'); continue; }
      if (around(e.a).includes(e.b) || around(e.b).includes(e.a)) { notes.add('상자와 그 안을 잇는 선은 그리지 않았어요.'); continue; }
      const key = JSON.stringify([e.a, e.b]), old = seen.get(key);
      if (!old) seen.set(key, e);
      else { notes.add('같은 방향으로 겹친 선은 하나로 합쳤어요.'); if (!old.label) old.label = e.label; }
    }
    return { dir, groups: [...groups.values()], edges: [...seen.values()].map(({ a, b, label }) => ({ a, b, label })), notes: [...notes],
      nodes: [...nodes.values()].map(n => ({ id: n.id, name: n.lines?.[0] || n.id, tech: n.lines?.slice(1).join(' ') || '', g: groups.has(n.g) ? n.g : '', start: n.start })) };
  }

  // doc.nodes[].tech에는 화면에 보이는 기술명을 넣습니다. ids는 Mermaid 이름 → 원래 id입니다.
  function write(doc) {
    const ids = new Map(), names = new Map();
    const RESERVED = /^(end|subgraph|graph|flowchart|direction|style|linkStyle|classDef|class|click|default|start)$/i;
    const name = (id, base) => {
      let s = /^[\p{L}\p{N}_]+$/u.test(id) && !RESERVED.test(id) && !/^[xo]/.test(id) ? id : base + '_' + (id.replace(/[^\p{L}\p{N}_]/gu, '') || '1');
      while (ids.has(s)) s += '_';
      ids.set(s, id); names.set(base + id, s);
      return s;
    };
    const q = s => `"${String(s).replace(/#/g, '#35;').replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;').replace(/`/g, '#96;').replace(/\|/g, '#124;').replace(/\\/g, '#92;').replace(/\s+/g, ' ')}"`;
    for (const n of doc.nodes) name(n.id, 'n');
    for (const g of doc.groups) name(g.id, 'g');
    const one = n => `${names.get('n' + n.id)}[${n.tech ? q(n.name || ' ').slice(0, -1) + '<br/>' + q(n.tech).slice(1) : q(n.name || ' ')}]${n.start ? ':::start' : ''}`;
    const out = [`flowchart ${doc.dir || 'LR'}`], has = new Set(doc.groups.map(g => g.id));
    const inside = (g, pad) => {
      out.push(`${pad}subgraph ${names.get('g' + g.id)}[${q(g.name || ' ')}]`);
      for (const k of doc.groups) if (k.p === g.id) inside(k, pad + '  ');
      for (const n of doc.nodes) if (n.g === g.id) out.push(`${pad}  ${one(n)}`);
      out.push(`${pad}end`);
    };
    for (const g of doc.groups) if (!has.has(g.p)) inside(g, '  ');
    for (const n of doc.nodes) if (!has.has(n.g)) out.push('  ' + one(n));
    const end = id => names.get('n' + id) || names.get('g' + id);
    for (const e of doc.edges) if (end(e.a) && end(e.b)) out.push(`  ${end(e.a)} -->${e.label ? `|${q(e.label)}|` : ''} ${end(e.b)}`);
    for (const g of doc.groups) if (g.zone) out.push(`  class ${names.get('g' + g.id)} zone${g.zone === 'gray' ? '' : g.zone[0].toUpperCase() + g.zone.slice(1)}`);
    for (const g of doc.groups) if (!g.zone && doc.groups.some(k => k.p === g.id)) out.push(`  class ${names.get('g' + g.id)} server`);
    return { text: out.join('\n') + '\n', ids };
  }

  // 층별 배치. items: {id,w,h}, 결과: id → [x,y]와 전체 크기
  function layers(items, edges, dir, gap, side) {
    const next = new Map(items.map(i => [i.id, []])), prev = new Map(items.map(i => [i.id, []])), state = new Map();
    const raw = new Map(items.map(i => [i.id, []]));
    for (const [a, b] of edges) if (a !== b && raw.has(a) && raw.has(b) && !raw.get(a).includes(b)) raw.get(a).push(b);
    const order = [];
    for (const { id: root } of items) { // 되돌아가는 선은 층 계산에서 뺍니다
      if (state.has(root)) continue;
      const stack = [[root, 0]];
      state.set(root, 1);
      while (stack.length) {
        const top = stack.at(-1), to = raw.get(top[0])[top[1]++];
        if (to === undefined) { state.set(top[0], 2); order.unshift(top[0]); stack.pop(); }
        else if (state.get(to) !== 1) { next.get(top[0]).push(to); prev.get(to).push(top[0]); if (!state.has(to)) { state.set(to, 1); stack.push([to, 0]); } }
      }
    }
    const rank = new Map();
    for (const id of order) rank.set(id, Math.max(0, ...prev.get(id).map(p => rank.get(p) + 1)));
    for (const id of order) if (!prev.get(id).length && next.get(id).length) rank.set(id, Math.min(...next.get(id).map(n => rank.get(n))) - 1);
    const rows = [];
    for (const i of items) (rows[rank.get(i.id)] ??= []).push(i);
    const pos = new Map(), index = r => r.forEach((i, k) => pos.set(i.id, (k + 1) / (r.length + 1)));
    const lines = rows.filter(Boolean);
    lines.forEach(index);
    const sort = (r, near) => {
      const key = new Map(r.map(i => { const l = near.get(i.id); return [i.id, l.length ? l.reduce((s, n) => s + pos.get(n), 0) / l.length : pos.get(i.id)]; }));
      r.sort((a, b) => key.get(a.id) - key.get(b.id)); index(r);
    };
    for (let k = 0; k < 4; k++) { lines.slice(1).forEach(r => sort(r, prev)); lines.slice(0, -1).reverse().forEach(r => sort(r, next)); }
    const wide = dir === 'LR' || dir === 'RL', M = wide ? 'w' : 'h', C = wide ? 'h' : 'w';
    const cross = r => r.reduce((s, i) => s + i[C], side * (r.length - 1)), total = Math.max(0, ...lines.map(cross)), at = new Map();
    let main = 0;
    for (const r of lines) {
      const deep = Math.max(...r.map(i => i[M]));
      let c = (total - cross(r)) / 2;
      for (const i of r) { const m = main + (deep - i[M]) / 2; at.set(i.id, wide ? [m, c] : [c, m]); c += i[C] + side; }
      main += deep + gap;
    }
    main = Math.max(0, main - gap);
    if (dir === 'RL' || dir === 'BT') for (const i of items) { const p = at.get(i.id), k = wide ? 0 : 1; p[k] = main - p[k] - i[M]; }
    return { at, w: wide ? main : total, h: wide ? total : main };
  }

  // 안쪽 상자부터 배치하고, 크기가 정해진 상자를 바깥에서 다시 배치합니다.
  function layout({ nodes, groups, edges, dir }, { W, H, PAD, TOP }) {
    const labelled = edges.some(e => e.label), wide = dir === 'LR' || dir === 'RL', gap = wide ? (labelled ? 210 : 130) : 100;
    const byId = new Map(groups.map(g => [g.id, g])), home = new Map(nodes.map(n => [n.id, n.g]));
    // 노드에서 바깥으로 가며 지나는 상자들: ['n:노드', 'g:서버', 'g:묶음']
    const path = new Map(nodes.map(n => { const r = ['n:' + n.id]; for (let g = byId.get(home.get(n.id)); g; g = byId.get(g.p)) r.push('g:' + g.id); return [n.id, r]; }));
    for (const g of groups) { const r = []; for (let k = g; k; k = byId.get(k.p)) r.push('g:' + k.id); path.set(g.id, r); }
    const within = (id, box) => { const r = path.get(id), k = box ? r.indexOf('g:' + box) : r.length; return k > 0 ? r[k - 1] : null; };
    const inner = new Map();
    function arrange(box) {
      const items = groups.filter(g => (g.p || '') === box).map(g => {
        const r = arrange(g.id), some = r.at.size > 0;
        return { id: 'g:' + g.id, w: some ? r.w + 2 * PAD : W + (g.zone ? 6 : 2) * PAD, h: some ? r.h + TOP + PAD : g.zone ? H + 2 * TOP + 2 * PAD : H + TOP + PAD };
      });
      for (const n of nodes) if ((n.g || '') === box) items.push({ id: 'n:' + n.id, w: W, h: H });
      const links = edges.map(e => [within(e.a, box), within(e.b, box)]).filter(([a, b]) => a && b && a !== b);
      const server = box && !byId.get(box).zone, r = layers(items, links, dir, server && !wide ? 80 : gap, server ? 28 : 40);
      inner.set(box, r);
      return r;
    }
    arrange('');
    const g10 = v => Math.round(v / 10) * 10, out = { nodes: new Map(), groups: new Map() };
    (function put(box, x, y) {
      for (const [key, p] of inner.get(box).at) {
        const id = key.slice(2), to = [x + g10(p[0]), y + g10(p[1])];
        if (key[0] === 'n') out.nodes.set(id, to); else { out.groups.set(id, to); put(id, to[0] + PAD, to[1] + TOP); }
      }
    })('', 0, 0);
    return out;
  }

  return { parse, write, layout };
})();
