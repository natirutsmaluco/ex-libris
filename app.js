/* Ex Libris v2 — app */
{
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const STATUS = [
  { k: 'lendo', l: 'Lendo', c: '#2f6fe0' },
  { k: 'quero', l: 'Quero ler', c: '#e09a00' },
  { k: 'lido', l: 'Lido', c: '#2e9e68' },
  { k: 'consulta', l: 'Consulta', c: '#8657e8' },
  { k: 'abandonado', l: 'Abandonado', c: '#8f8a84' }
];
const ST = Object.fromEntries(STATUS.map(s => [s.k, s]));
const FILTERS = [
  { k: 'todos', l: 'Todos', f: () => true },
  ...STATUS.map(s => ({ k: s.k, l: s.l, c: s.c, f: b => b.status === s.k })),
  { k: 'favoritos', l: 'Favoritos', f: b => b.favorito },
  { k: 'emprestados', l: 'Emprestados', f: b => !!b.emprestadoPara },
  { k: 'semcat', l: 'Sem categoria', f: b => !b.categoria },
  { k: 'semcapa', l: 'Sem capa', f: b => !b.capa && !b.capaUrl },
  { k: 'incompletos', l: 'Incompletos', f: b => b.pendente || !b.titulo }
];
const ORDERS = [['estante', 'Arrumação da estante'], ['recentes', 'Adicionados por último'], ['titulo', 'Título (A–Z)'], ['autor', 'Autor (sobrenome)'], ['ano', 'Ano (mais novo)'], ['nota', 'Melhor avaliados']];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const PALETTE = ['#d9412f', '#1f1f22', '#2f6fb3', '#e9c46a', '#7a4fd1', '#3a8f5c', '#e07a2f', '#e8e1d0', '#5aa6a8', '#a12d4b', '#8bbf3f', '#e86aa6', '#264653', '#f4f1ea', '#c0392b', '#f4a261', '#6d597a', '#f2c230', '#3d5a80', '#b23a48'];

let books = [];
let prefs = { ui: { q: '', filtro: 'todos', ordem: 'estante', modo: 'estante', cat: '' }, metas: {}, rapido: false, v2: true };
let draft = null;
let installEvt = null;
let libScroll = 0;
const coll = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

/* ---------- armazenamento ---------- */
const store = {
  db: null,
  async open() {
    this.db = await new Promise((res, rej) => {
      const r = indexedDB.open('exlibris', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('books', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  req(st, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(st, mode);
      const r = fn(t.objectStore(st));
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  },
  all() { return this.req('books', 'readonly', s => s.getAll()); },
  put(b) { return this.req('books', 'readwrite', s => s.put(clean(b))); },
  del(id) { return this.req('books', 'readwrite', s => s.delete(id)); },
  get(k) { return this.req('kv', 'readonly', s => s.get(k)); },
  set(k, v) { return this.req('kv', 'readwrite', s => s.put(v, k)); }
};
const clean = b => { const o = {}; for (const k in b) if (!k.startsWith('_')) o[k] = b[k]; return o; };
const savePrefs = () => store.set('prefs', prefs).catch(() => {});
async function save(b) {
  b.atualizado = Date.now();
  const i = books.findIndex(x => x.id === b.id);
  if (i < 0) books.push(b); else books[i] = b;
  try { await store.put(b); } catch (e) { toast('Não consegui salvar no aparelho: ' + e.message); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

/* ---------- utilidades ---------- */
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isoOf = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const fmtDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const firstAuthor = b => (b.autores || '').split(/\s*;\s*/)[0] || '';
const cleanAuthor = n => String(n || '').replace(/\((org|orgs|coord|ed|eds|trad|dir)\.?\)/gi, '').replace(/\s+/g, ' ').trim();
const stripTags = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
const safeSrc = s => /^(https:|data:image\/)/.test(s || '') ? s : '';
const icon = (id, cls = '') => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
const pct = b => { const t = +b.paginas, a = +b.paginaAtual; return t > 0 && a > 0 ? Math.min(100, Math.round(a / t * 100)) : 0; };
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

/* cabeçalho de autor à moda das fichas: "Assis, Machado de" */
const COMPOSTOS = new Set(['souto maior', 'castelo branco', 'espirito santo', 'monte alegre', 'vila nova', 'villa nova', 'garcia marquez', 'garcia lorca', 'vargas llosa', 'del priore', 'du bois']);
function headingName(n) {
  n = cleanAuthor(n);
  if (!n || n.includes(',')) return n || '';
  const p = n.split(/\s+/);
  if (p.length < 2) return n;
  let cut = p.length - 1;
  if (/^(j[uú]nior|jr\.?|filho|neto|sobrinho)$/i.test(p[cut]) && p.length > 2) cut--;
  else if (p.length > 2 && COMPOSTOS.has(norm(p[cut - 1] + ' ' + p[cut]))) cut--;
  return p.slice(cut).join(' ') + ', ' + p.slice(0, cut).join(' ');
}
const entradaDe = b => b.entrada || (firstAuthor(b) ? headingName(firstAuthor(b)) : '');
const sobrenome = b => entradaDe(b).split(',')[0].trim();
const titleKey = b => norm(b.titulo).replace(/^(o|a|os|as|um|uma|the|an?|el|la|los|las|le|les|il|lo|der|die|das)\s+/, '');
const cmpEstante = (a, b) => (a.categoria ? 0 : 1) - (b.categoria ? 0 : 1) || coll.compare(a.categoria || '', b.categoria || '')
  || coll.compare(norm(entradaDe(a)) || titleKey(a), norm(entradaDe(b)) || titleKey(b))
  || coll.compare(norm(a.serie), norm(b.serie)) || coll.compare(titleKey(a), titleKey(b));
const estanteOrder = () => [...books].sort(cmpEstante);

/* cores das lombadas */
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgb2hex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function shade(h, k) { const [r, g, b] = hex2rgb(h); return k < 0 ? rgb2hex(r * (1 + k), g * (1 + k), b * (1 + k)) : rgb2hex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k); }
function lum(h) { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; }
const textOn = c => lum(c) > .36 ? '#1e1b17' : '#fffaf2';
function tone(h) { // deixa a cor média da capa mais viva, como uma lombada
  let [r, g, b] = hex2rgb(h).map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let l = (mx + mn) / 2, s = 0, hh = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; }
  s = Math.min(1, s * 1.35); l = Math.max(.2, Math.min(.68, l));
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return rgb2hex(f(hh + 1 / 3) * 255, f(hh) * 255, f(hh - 1 / 3) * 255);
}
const spineColor = b => b.cor || (b.corAuto && b.corAuto[0] === '#' ? b.corAuto : PALETTE[hue(b.id + (b.titulo || '')) % PALETTE.length]);

function newBook(data = {}) {
  return {
    id: uid(), isbn: '', titulo: '', subtitulo: '', autores: '', entrada: '', tradutores: '', editora: '', local: '', ano: '',
    edicao: '', paginas: '', idioma: '', serie: '', assuntos: '', cdd: '', cdu: '', sinopse: '', capaUrl: '', capa: '',
    categoria: '', cor: '', corAuto: '',
    formato: 'Físico', estante: '', status: 'quero', paginaAtual: '', inicio: '', fim: '', nota: 0, favorito: false,
    releituras: 0, historico: [], tags: '', comentarios: '', citacoes: [], emprestadoPara: '', emprestadoEm: '',
    aquisicaoData: '', aquisicaoOnde: '', preco: '', fonte: '', fichaTexto: '', pendente: false,
    criado: Date.now(), atualizado: Date.now(), ...data
  };
}

/* categorias */
function catsInUse() {
  const m = new Map();
  books.forEach(b => { if (b.categoria) m.set(b.categoria, (m.get(b.categoria) || 0) + 1); });
  return [...m.entries()].sort((a, b) => coll.compare(a[0], b[0]));
}
function autoCategory(b) {
  if (b.categoria) return;
  const ex = catsInUse().map(c => c[0]);
  const hit = suggestCategory(b, ex).find(x => ex.some(e => norm(e) === norm(x)));
  if (hit) b.categoria = ex.find(e => norm(e) === norm(hit));
}

/* ---------- avisos e diálogos ---------- */
function toast(msg, ms = 2800) {
  $$('.toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.append(t);
  setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, ms);
}
function ask(html, btns) {
  return new Promise(res => {
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true">${html}<div class="btns" style="flex-direction:column">${btns.map(([k, l, c]) => `<button class="btn wide ${c || ''}" data-k="${k}">${l}</button>`).join('')}</div></div>`;
    s.addEventListener('click', e => {
      const btn = e.target.closest('[data-k]');
      const k = btn ? btn.dataset.k : (e.target === s ? 'cancel' : null);
      if (k) { s.remove(); res(k); }
    });
    document.body.append(s);
    s.querySelector('[data-k]').focus();
  });
}
const scripts = {};
function loadScript(src) {
  return scripts[src] || (scripts[src] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res;
    s.onerror = () => { delete scripts[src]; rej(new Error('Sem conexão para baixar o componente.')); };
    document.head.append(s);
  }));
}
function go(h) { if (location.hash === '#' + h) route(); else location.hash = h; }

function cover(b, cls = '') {
  const src = safeSrc(b.capa || b.capaUrl), c = spineColor(b);
  const flags = (b.favorito ? `<span class="flag" title="Favorito">${icon('heart')}</span>` : '') +
    (b.emprestadoPara && !b.favorito ? `<span class="flag" title="Emprestado">${icon('hand')}</span>` : '');
  return `<div class="cover ${cls}" style="--c:${c};--t:${textOn(c)}"><span class="ct">${esc(b.titulo || 'Sem título')}</span><span class="ca">${esc(firstAuthor(b))}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${flags}</div>`;
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cover')) e.target.remove(); }, true);

/* cor da lombada a partir da capa (em segundo plano) */
const colorQ = []; let colorBusy = 0;
function wantColor(b) {
  if (b.cor || b.corAuto || b._cq || !(b.capa || b.capaUrl)) return;
  b._cq = 1; colorQ.push(b); pumpColor();
}
function pumpColor() {
  while (colorBusy < 2 && colorQ.length) {
    const b = colorQ.shift(); colorBusy++;
    Covers.color(b.capa || b.capaUrl).then(async c => {
      colorBusy--; delete b._cq;
      b.corAuto = c ? tone(c) : 'x';
      await store.put(b).catch(() => {});
      if (c) $$(`[data-id="${b.id}"]`).forEach(el => { const k = spineColor(b); el.style.setProperty('--c', k); el.style.setProperty('--c2', shade(k, -.28)); el.style.setProperty('--t', textOn(k)); });
      pumpColor();
    });
  }
}

/* ---------- roteamento ---------- */
function route() {
  stopScanner(); closePeek();
  const h = decodeURIComponent(location.hash.slice(1)) || 'biblioteca';
  let m;
  if ((m = h.match(/^livro-(.+)$/))) viewBook(m[1]);
  else if ((m = h.match(/^editar-(.+)$/))) viewEdit(books.find(b => b.id === m[1]), true);
  else if (h === 'adicionar') viewAdd();
  else if (h === 'escanear') viewScan();
  else if (h === 'ficha') viewOcr();
  else if (h === 'novo') viewEdit(draft, false);
  else if (h === 'painel') viewPanel();
  else viewLibrary();
  const tab = h === 'painel' ? 'painel' : (h === 'biblioteca' || h.startsWith('livro-')) ? 'biblioteca' : '';
  $$('.nav [data-nav]').forEach(a => a.dataset.nav === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const nonav = /^(escanear|novo|ficha|editar-)/.test(h);
  $('.nav').classList.toggle('hide', nonav);
  document.body.classList.toggle('nonav', nonav);
  if (h === 'biblioteca') requestAnimationFrame(() => window.scrollTo(0, libScroll)); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if ($('#results')) libScroll = window.scrollY; route(); });

/* ---------- estante: filtros e ordem ---------- */
function filtered() {
  const ui = prefs.ui;
  const F = FILTERS.find(f => f.k === ui.filtro) || FILTERS[0];
  const terms = norm(ui.q).split(/\s+/).filter(Boolean);
  const list = books.filter(b => {
    if (!F.f(b)) return false;
    if (ui.cat && (b.categoria || '') !== ui.cat) return false;
    if (!terms.length) return true;
    const hay = norm([b.titulo, b.subtitulo, b.autores, b.tradutores, b.editora, b.isbn, b.tags, b.assuntos, b.serie, b.estante, b.categoria, b.emprestadoPara].join(' '));
    return terms.every(t => hay.includes(t));
  });
  const by = {
    estante: cmpEstante,
    recentes: (a, b) => b.criado - a.criado,
    titulo: (a, b) => coll.compare(titleKey(a), titleKey(b)),
    autor: (a, b) => coll.compare(norm(entradaDe(a)) || titleKey(a), norm(entradaDe(b)) || titleKey(b)) || coll.compare(titleKey(a), titleKey(b)),
    ano: (a, b) => (parseInt(b.ano) || 0) - (parseInt(a.ano) || 0),
    nota: (a, b) => (b.nota || 0) - (a.nota || 0) || coll.compare(titleKey(a), titleKey(b))
  };
  return list.sort(by[ui.ordem] || cmpEstante);
}
function statusLine(b, stars) {
  if (b.status === 'lendo' && pct(b)) return `<div class="bar" title="${pct(b)}% lido"><i style="width:${pct(b)}%"></i></div>`;
  const s = ST[b.status] || ST.quero;
  return `<span class="st" style="--c:${s.c}"><i></i>${s.l}</span>${stars && b.nota ? `<div class="stars-s">${'★'.repeat(b.nota)}</div>` : ''}`;
}

/* ---------- ilustrações (vetor) para as prateleiras ---------- */
const DECOR = [
  { w: 46, h: 70, s: '<path d="M23 44C14 30 6 28 4 18c8 2 14 10 19 26z" fill="#3f8f5a"/><path d="M23 44c4-16 10-24 19-28-1 11-9 18-19 28z" fill="#5fae6e"/><path d="M23 46c-2-14 0-28 4-40 5 12 3 26-4 40z" fill="#2f7a4b"/><path d="M9 44h28l-4 26H13z" fill="#c8653f"/><rect x="7" y="42" width="32" height="6" rx="2" fill="#a94f2f"/>' },
  { w: 56, h: 44, s: '<rect x="2" y="6" width="52" height="38" rx="7" fill="#2a2a2e"/><rect x="2" y="6" width="52" height="9" rx="4" fill="#3b3b41"/><circle cx="30" cy="27" r="12" fill="#121214"/><circle cx="30" cy="27" r="8" fill="#3d5a80"/><circle cx="27" cy="24" r="2.4" fill="#fff" opacity=".7"/><rect x="40" y="10" width="9" height="6" rx="1.5" fill="#cfd3da"/><rect x="8" y="2" width="10" height="5" rx="2" fill="#3b3b41"/>' },
  { w: 44, h: 56, s: '<g transform="rotate(-5 22 28)"><rect x="4" y="4" width="36" height="46" rx="2" fill="#fbfaf6" stroke="#ddd6c8"/><rect x="8" y="8" width="28" height="30" fill="#7cc6e8"/><rect x="8" y="27" width="28" height="11" fill="#2f86b8"/><circle cx="28" cy="16" r="4" fill="#ffd166"/><path d="M8 38l10-8 8 8z" fill="#e9c46a"/></g>' },
  { w: 34, h: 84, s: '<ellipse cx="17" cy="81" rx="13" ry="3" fill="#000" opacity=".15"/><path d="M12 4c6 6 2 14 8 20s10 12 6 24-12 14-10 24 6 8 4 8H8c-4 0-2-8 0-14s-6-14-4-26 10-12 6-20S6 6 12 4z" fill="#6b3f22"/><path d="M14 10c3 6 0 12 4 18M10 50c2 6 6 8 6 14" stroke="#a46a3d" stroke-width="2" fill="none" stroke-linecap="round"/>' },
  { w: 40, h: 50, s: '<circle cx="20" cy="20" r="17" fill="#cfe8f5" opacity=".9"/><path d="M10 28l6-9 4 5 3-4 7 8z" fill="#5d7d96"/><circle cx="14" cy="12" r="1.5" fill="#fff"/><circle cx="24" cy="9" r="1.2" fill="#fff"/><circle cx="27" cy="16" r="1.4" fill="#fff"/><path d="M6 34h28l-3 14H9z" fill="#2a2a2e"/><path d="M13 7a14 14 0 0 1 9-2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>' },
  { w: 40, h: 62, s: '<rect x="11" y="6" width="4" height="34" rx="1" fill="#f2b21b" transform="rotate(-8 13 23)"/><rect x="18" y="2" width="4" height="36" rx="1" fill="#2f6fe0"/><rect x="24" y="8" width="4" height="32" rx="1" fill="#e2412f" transform="rotate(9 26 24)"/><rect x="6" y="28" width="28" height="34" rx="5" fill="#f4f1ea" stroke="#d6cfc0"/><rect x="6" y="40" width="28" height="7" fill="#e2412f"/>' },
  { w: 44, h: 52, s: '<circle cx="10" cy="9" r="6" fill="#b98a5e"/><circle cx="34" cy="9" r="6" fill="#b98a5e"/><circle cx="22" cy="18" r="13" fill="#c99b6d"/><ellipse cx="22" cy="23" rx="6" ry="4.5" fill="#e7c9a6"/><circle cx="17" cy="15" r="1.7" fill="#2a1d14"/><circle cx="27" cy="15" r="1.7" fill="#2a1d14"/><circle cx="22" cy="21" r="1.8" fill="#2a1d14"/><path d="M8 52c0-12 6-20 14-20s14 8 14 20z" fill="#1d1c1f"/><circle cx="22" cy="41" r="3" fill="#fff" opacity=".85"/>' },
  { w: 58, h: 30, s: '<rect x="2" y="20" width="54" height="10" rx="1.5" fill="#2f6fb3"/><rect x="6" y="11" width="48" height="9" rx="1.5" fill="#e9c46a"/><rect x="0" y="2" width="52" height="9" rx="1.5" fill="#d9412f"/><path d="M4 6h44M8 15h40M6 25h46" stroke="#fff" stroke-width="1" opacity=".5"/>' }
];
const decorSVG = d => `<svg class="decor" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}" aria-hidden="true">${d.s}</svg>`;

function spineDims(b, H, k) {
  const hs = hue(b.id + (b.titulo || ''));
  const p = +b.paginas;
  const w = Math.round(Math.max(13, Math.min(50, p > 0 ? 9 + p / 11 : 17 + hs % 12)) * k);
  const h = Math.round(H * (.74 + (hs % 26) / 100));
  return { w, h, hs };
}
function spineHTML(b, d) {
  const c = spineColor(b), au = sobrenome(b);
  const fs = Math.max(8.5, Math.min(12.5, d.w * .36)).toFixed(1);
  const cls = ['spine', 's' + (d.hs % 6), d.w < 21 ? 'thin' : d.w >= 34 ? 'wide' : '', b.emprestadoPara ? 'away' : '', b.status === 'abandonado' ? 'faded' : ''].join(' ');
  const inner = b.emprestadoPara
    ? `<span class="t">com ${esc(b.emprestadoPara)}</span>`
    : `<span class="m"></span><span class="t">${esc(b.titulo || 'Sem título')}</span>${au ? `<span class="a">${esc(au)}</span>` : ''}`;
  return `<button class="${cls}" data-id="${b.id}" style="--w:${d.w}px;--h:${d.h}px;--c:${c};--c2:${shade(c, -.28)};--t:${textOn(c)};--fs:${fs}px" aria-label="${esc(b.titulo)}${au ? ', de ' + esc(au) : ''}"><span class="sx">${inner}</span>${b.status === 'lendo' && !b.emprestadoPara ? '<i class="rib"></i>' : ''}${b.favorito ? '<i class="fav"></i>' : ''}</button>`;
}
function renderShelf(list, box) {
  const W = box.clientWidth || 360;
  const k = W < 420 ? .84 : W < 640 ? .93 : 1;
  const H = W < 420 ? 150 : 176;
  const inner = W - 28 - 6;
  const grouped = prefs.ui.ordem === 'estante';
  const rows = [];
  let row = { items: [], w: 0, tags: [] }, last;
  for (const b of list) {
    const d = spineDims(b, H, k);
    const cat = b.categoria || 'Sem categoria';
    const starts = grouped && cat !== last;
    let endW = starts && row.items.length ? 19 : 0;
    if (row.w + endW + d.w + 1 > inner && row.items.length) { rows.push(row); row = { items: [], w: 0, tags: [] }; endW = 0; }
    if (starts) { if (endW) { row.items.push({ end: 1 }); row.w += endW; } row.tags.push({ x: row.w, cat }); last = cat; }
    row.items.push({ b, d }); row.w += d.w + 1;
  }
  if (row.items.length) rows.push(row);
  const html = rows.map((r, i) => {
    const left = inner - r.w;
    let tail = '';
    const fits = DECOR.filter(o => o.w + 10 <= left);
    if (fits.length && left >= 56) tail = decorSVG(fits[hue(i + (r.items.find(x => x.b) || {}).b.id) % fits.length]);
    const items = r.items.map((it, j) => {
      if (it.end) return '<span class="bookend" aria-hidden="true"></span>';
      let s = spineHTML(it.b, it.d);
      if (!tail && left > 26 && j === r.items.length - 1) s = s.replace('class="spine ', 'class="spine lean ');
      return s;
    }).join('');
    const tags = r.tags.map(t => `<span class="tag" style="left:${17 + t.x}px">${esc(t.cat)}</span>`).join('');
    return `<div class="shelf"><div class="row" style="--rh:${H + 14}px">${items}${tail}</div><div class="plank">${tags}</div></div>`;
  }).join('');
  box.innerHTML = `<div class="case">${html}<div class="base"><div class="drawer"></div><div class="drawer"></div></div></div><div class="casefoot"><i></i><i></i></div>`;
  list.forEach(wantColor);
}

/* toque numa lombada: o livro "sai" da prateleira */
function closePeek() { $$('.peek').forEach(p => p.remove()); $$('.spine.up').forEach(s => s.classList.remove('up')); }
function openPeek(el) {
  const b = books.find(x => x.id === el.dataset.id);
  if (!b) return;
  const was = el.classList.contains('up');
  closePeek();
  if (was) { go('livro-' + b.id); return; }
  el.classList.add('up');
  const p = document.createElement('div');
  p.className = 'peek';
  p.innerHTML = `${cover(b)}<div><div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(b.autores.split(/\s*;\s*/).join(', '))}</div>
    ${b.emprestadoPara ? `<span class="st">Emprestado para ${esc(b.emprestadoPara)}</span>` : statusLine(b)}
    <div class="btns" style="margin-top:10px"><a class="btn pri sm" href="#livro-${b.id}">Abrir ficha</a></div></div>
    <button class="iconbtn x" aria-label="Fechar">${icon('x')}</button>`;
  p.querySelector('.x').onclick = closePeek;
  document.body.append(p);
}
document.addEventListener('click', e => { if ($('.peek') && !e.target.closest('.peek,.spine')) closePeek(); });

/* ---------- tela da estante ---------- */
const EMPTY_ART = `<svg viewBox="0 0 320 210" width="300" role="img" aria-label="Estante vazia" style="max-width:100%">
  <rect x="14" y="10" width="10" height="200" rx="2" fill="var(--metal)"/><rect x="296" y="10" width="10" height="200" rx="2" fill="var(--metal)"/>
  <rect x="10" y="96" width="300" height="12" rx="2" fill="var(--wood)"/><rect x="10" y="96" width="300" height="4" fill="var(--wood-top)"/>
  <rect x="10" y="186" width="300" height="12" rx="2" fill="var(--wood)"/><rect x="10" y="186" width="300" height="4" fill="var(--wood-top)"/>
  <rect x="40" y="40" width="18" height="56" rx="2" fill="#e2412f"/><rect x="59" y="50" width="14" height="46" rx="2" fill="#2f6fb3"/><rect x="74" y="34" width="22" height="62" rx="2" fill="#e9c46a"/>
  <rect x="97" y="44" width="12" height="52" rx="2" fill="#1f1f22"/><rect x="104" y="40" width="16" height="56" rx="2" fill="#8bbf3f" transform="rotate(12 120 96)"/>
  <g transform="translate(232 26)">${DECOR[0].s}</g><g transform="translate(140 136)">${DECOR[7].s}</g>
  <rect x="236" y="138" width="20" height="48" rx="2" fill="#7a4fd1"/><rect x="257" y="128" width="16" height="58" rx="2" fill="#e86aa6"/></svg>`;

function viewLibrary() {
  const ui = prefs.ui;
  if (!books.length) {
    app.innerHTML = `<header class="top"><div class="brand"><h1>ex libris<span>.</span></h1></div></header>
      <div class="empty">${EMPTY_ART}<h2 style="margin-top:14px">Sua estante começa aqui</h2>
      <p class="mute">Aponte a câmera para o código de barras e o livro chega com ficha, capa e lugar certo na prateleira.</p>
      <div class="btns" style="justify-content:center;margin-top:18px"><a class="btn pri" href="#escanear">${icon('barcode')}Escanear o primeiro livro</a>
      <button class="btn" id="restoreEmpty">${icon('up')}Restaurar backup</button></div></div>`;
    $('#restoreEmpty').onclick = () => $('#pickBackup').click();
    return;
  }
  const counts = Object.fromEntries(FILTERS.map(f => [f.k, books.filter(f.f).length]));
  const cats = catsInUse();
  app.innerHTML = `<header class="top"><div class="brand"><h1>ex libris<span>.</span></h1><span class="pill">${books.length} ${books.length === 1 ? 'livro' : 'livros'}</span></div>
    <label class="search">${icon('search')}<input id="q" type="search" placeholder="Título, autor, editora, categoria…" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar na estante"></label>
    <div class="chips" role="group" aria-label="Filtrar">${FILTERS.filter(f => f.k === 'todos' || counts[f.k] || ui.filtro === f.k)
      .map(f => `<button class="chip" data-f="${f.k}" aria-pressed="${ui.filtro === f.k}"${f.c ? ` style="--c:${f.c}"` : ''}>${f.c ? '<i></i>' : ''}${f.l} <b>${counts[f.k]}</b></button>`).join('')}</div></header>
    <div class="tools">
      <div class="seg3" role="group" aria-label="Visualização">
        <button data-modo="estante" aria-pressed="${ui.modo === 'estante'}">${icon('shelf')}Estante</button>
        <button data-modo="grade" aria-pressed="${ui.modo === 'grade'}">${icon('grid')}Capas</button>
        <button data-modo="lista" aria-pressed="${ui.modo === 'lista'}">${icon('rows')}Lista</button></div>
      <select class="sel" id="ordem" aria-label="Ordenar">${ORDERS.map(([k, l]) => `<option value="${k}"${ui.ordem === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${cats.length ? `<select class="sel" id="catSel" aria-label="Categoria"><option value="">Todas as categorias</option>${cats.map(([c, n]) => `<option value="${esc(c)}"${ui.cat === c ? ' selected' : ''}>${esc(c)} (${n})</option>`).join('')}</select>` : ''}
    </div>
    <div id="results"></div>`;
  renderResults();
  let t;
  $('#q').addEventListener('input', e => { ui.q = e.target.value; clearTimeout(t); t = setTimeout(() => { renderResults(); savePrefs(); }, 140); });
  $$('.chip').forEach(c => c.onclick = () => { ui.filtro = c.dataset.f; $$('.chip').forEach(x => x.setAttribute('aria-pressed', x === c)); renderResults(); savePrefs(); });
  $('#ordem').onchange = e => { ui.ordem = e.target.value; renderResults(); savePrefs(); };
  if ($('#catSel')) $('#catSel').onchange = e => { ui.cat = e.target.value; renderResults(); savePrefs(); };
  $$('[data-modo]').forEach(bn => bn.onclick = () => { ui.modo = bn.dataset.modo; $$('[data-modo]').forEach(x => x.setAttribute('aria-pressed', x === bn)); renderResults(); savePrefs(); });
  const box = $('#results');
  box.addEventListener('click', e => { const s = e.target.closest('.spine'); if (s) { e.preventDefault(); openPeek(s); } });
  let lastW = box.clientWidth;
  const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); return; } if (prefs.ui.modo === 'estante' && Math.abs(box.clientWidth - lastW) > 8) { lastW = box.clientWidth; renderResults(); } });
  ro.observe(box);
}
function renderResults() {
  const list = filtered(), box = $('#results');
  if (!box) return;
  closePeek();
  if (!list.length) { box.innerHTML = `<p class="mute" style="padding:30px 0;text-align:center">Nenhum livro com esse filtro${prefs.ui.q ? ` para “${esc(prefs.ui.q)}”` : ''}.</p>`; return; }
  const mode = prefs.ui.modo, grouped = prefs.ui.ordem === 'estante';
  if (mode === 'estante') { renderShelf(list, box); return; }
  const groups = [];
  for (const b of list) {
    const c = grouped ? (b.categoria || 'Sem categoria') : '';
    if (!groups.length || groups[groups.length - 1].c !== c) groups.push({ c, items: [] });
    groups[groups.length - 1].items.push(b);
  }
  let n = 0;
  box.innerHTML = groups.map(g => (g.c ? `<h3 class="cathead">${esc(g.c)} <span>${g.items.length}</span></h3>` : '') + (mode === 'lista'
    ? `<div class="list">${g.items.map(b => `<a class="lrow" href="#livro-${b.id}"><span class="n">${grouped ? ++n : ''}</span>${cover(b)}<div><div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(entradaDe(b) || b.autores)}${b.ano ? ' · ' + esc(b.ano) : ''}</div>${statusLine(b)}</div><span class="stars-s">${b.nota ? '★'.repeat(b.nota) : ''}</span></a>`).join('')}</div>`
    : `<div class="grid">${g.items.map(b => `<a class="book" href="#livro-${b.id}">${cover(b)}<div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(firstAuthor(b))}</div>${statusLine(b, true)}</a>`).join('')}</div>`)).join('');
  list.forEach(wantColor);
}

/* ---------- adicionar ---------- */
function viewAdd() {
  app.innerHTML = `<div class="head"><h2>Adicionar livro</h2></div>
    <div class="opts">
      <a class="opt main" href="#escanear"><span class="ic">${icon('barcode')}</span><b>Escanear o código de barras</b><small>Aponte a câmera para o ISBN. Ficha, capa e categoria vêm sozinhas, e dá para fazer vários em sequência.</small></a>
      <button class="opt" id="optFicha"><span class="ic">${icon('card')}</span><b>Fotografar a ficha catalográfica</b><small>Para livros sem código de barras ou que não aparecem nas bases. Fica no verso da folha de rosto.</small></button>
      <button class="opt" id="optManual"><span class="ic">${icon('pen')}</span><b>Preencher à mão</b><small>Ficha em branco para você completar.</small></button>
    </div>
    <form id="isbnForm" autocomplete="off"><label class="f" style="margin-top:22px"><span>Ou digite o ISBN</span>
      <div class="isbnbox"><input class="in" id="isbnIn" inputmode="numeric" placeholder="978…" maxlength="20" aria-label="ISBN"><button class="btn ink">Buscar</button></div></label></form>
    <div id="addOut"></div>`;
  $('#optFicha').onclick = () => { draft = newBook(); go('ficha'); };
  $('#optManual').onclick = () => { draft = newBook(); go('novo'); };
  $('#isbnForm').onsubmit = e => { e.preventDefault(); findIsbn($('#isbnIn').value, $('#addOut')); };
}

async function enrich(isbn, say) {
  say(`Procurando ${isbn} na BrasilAPI, no Google Books e na Open Library…`);
  const offline = navigator.onLine === false;
  const data = offline ? null : await lookup(isbn).catch(() => null);
  if (data && data.sinopse) data.sinopse = stripTags(data.sinopse);
  const b = newBook({ ...(data || {}), isbn });
  if (!offline) {
    say('Procurando a capa da mesma edição…');
    const c = await withTimeout(Covers.best(b).catch(() => null), 14000);
    b.capaUrl = c ? c.url : '';
  }
  autoCategory(b);
  b._found = !!data; b._offline = offline;
  return b;
}
async function findIsbn(raw, out) {
  const say = t => { if (out) out.innerHTML = `<div class="loading"><span class="spin"></span>${esc(t)}</div>`; scanMsg(t); };
  const isbn = ISBN.normalize(raw);
  if (!isbn) { if (out) out.innerHTML = `<div class="note warn">Esse número não parece um ISBN válido. Confira os dígitos: são 10 ou 13, e os de 13 começam com 978 ou 979.</div>`; return false; }
  const dup = books.find(b => b.isbn === isbn);
  if (dup) {
    const k = await ask(`<h3>Esse livro já está na estante</h3><p>${esc(dup.titulo)}${dup.autores ? ' — ' + esc(firstAuthor(dup)) : ''}</p>`,
      [['abrir', 'Abrir a ficha', 'pri'], ['outro', 'Cadastrar outro exemplar'], ['cancel', 'Cancelar', 'ghost']]);
    if (k === 'abrir') { go('livro-' + dup.id); return true; }
    if (k !== 'outro') return false;
  }
  draft = await enrich(isbn, say);
  go('novo');
  return true;
}

/* ---------- scanner ---------- */
const scan = { stream: null, timer: null, reader: null, busy: false, last: '', lastT: 0, lastBad: '' };
function stopScanner() {
  clearTimeout(scan.timer);
  try { scan.reader && scan.reader.reset(); } catch (e) {}
  if (scan.stream) scan.stream.getTracks().forEach(t => t.stop());
  scan.stream = null; scan.reader = null; scan.busy = false;
}
function scanMsg(t) { const m = $('#scanMsg'); if (m) m.textContent = t; }
function scanLog(t) {
  const l = $('#scanLog'); if (!l) return;
  const d = document.createElement('div'); d.textContent = t; l.prepend(d);
  while (l.children.length > 4) l.lastChild.remove();
}
function viewScan() {
  app.innerHTML = `<section class="scan" aria-label="Leitor de código de barras">
    <video id="vid" playsinline muted autoplay></video>
    <div class="shade"><div class="reticle"></div></div>
    <div class="bar1"><button class="iconbtn" id="scanBack" aria-label="Voltar">${icon('back')}</button>
      <div class="msg" id="scanMsg">Abrindo a câmera…</div>
      <button class="iconbtn hide" id="torch" aria-pressed="false" aria-label="Lanterna">${icon('bolt')}</button></div>
    <div class="bar2"><div class="log" id="scanLog"></div>
      <label class="toggle"><input type="checkbox" id="quick"${prefs.rapido ? ' checked' : ''}><span><b>Cadastro rápido</b><br><small>salva direto como “Quero ler” e já lê o próximo</small></span></label>
      <div class="btns"><button class="btn" id="scanPhoto">${icon('cam')}Usar uma foto</button><button class="btn" id="scanType">Digitar ISBN</button></div></div>
  </section>`;
  $('#scanBack').onclick = () => history.length > 1 ? history.back() : go('adicionar');
  $('#scanType').onclick = () => go('adicionar');
  $('#quick').onchange = e => { prefs.rapido = e.target.checked; savePrefs(); };
  $('#scanPhoto').onclick = () => { stopScanner(); $('#pickBarcode').click(); };
  $('#torch').onclick = async e => {
    const tr = scan.stream && scan.stream.getVideoTracks()[0];
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    try { await tr.applyConstraints({ advanced: [{ torch: on }] }); e.currentTarget.setAttribute('aria-pressed', on); } catch (err) {}
  };
  startScanner();
}
async function startScanner() {
  const video = $('#vid');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanMsg('Este navegador não abre a câmera aqui. Use “Usar uma foto”.'); return; }
  try {
    let detector = null;
    if ('BarcodeDetector' in window) {
      const fm = await BarcodeDetector.getSupportedFormats().catch(() => []);
      if (fm.includes('ean_13')) detector = new BarcodeDetector({ formats: ['ean_13', 'upc_a', 'ean_8'] });
    }
    if (detector) {
      scan.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!$('#vid')) { stopScanner(); return; }
      video.srcObject = scan.stream;
      await video.play().catch(() => {});
      const loop = async () => {
        if (!scan.stream) return;
        if (!scan.busy && video.readyState >= 2) {
          try { const codes = await detector.detect(video); for (const c of codes) await onCode(c.rawValue); } catch (e) {}
        }
        scan.timer = setTimeout(loop, 140);
      };
      loop();
    } else {
      scanMsg('Preparando o leitor…');
      await loadScript(ZXING);
      if (!$('#vid')) return;
      const hints = new Map();
      hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.UPC_A]);
      hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
      scan.reader = new ZXing.BrowserMultiFormatReader(hints, 200);
      await scan.reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, res => { if (res && !scan.busy) onCode(res.getText()); });
      scan.stream = video.srcObject;
    }
    scanMsg('Aponte para o código de barras');
    const tr = scan.stream && scan.stream.getVideoTracks()[0];
    const caps = tr && tr.getCapabilities ? tr.getCapabilities() : {};
    if (caps.torch) $('#torch').classList.remove('hide');
  } catch (e) {
    scanMsg(e && e.name === 'NotAllowedError' ? 'Sem permissão para a câmera. Libere nas configurações do site ou use “Usar uma foto”.' : 'Não consegui abrir a câmera. Use “Usar uma foto” ou digite o ISBN.');
  }
}
async function onCode(code) {
  const isbn = ISBN.normalize(code);
  if (!isbn) {
    if (code !== scan.lastBad) { scan.lastBad = code; scanMsg('Esse código não é de livro. O ISBN começa com 978 ou 979.'); }
    return;
  }
  if (scan.busy || (isbn === scan.last && Date.now() - scan.lastT < 5000)) return;
  scan.busy = true; scan.last = isbn; scan.lastT = Date.now();
  if (navigator.vibrate) navigator.vibrate(70);
  if ($('#quick') && $('#quick').checked) {
    await quickAdd(isbn);
    scan.busy = false;
  } else {
    stopScanner();
    const ok = await findIsbn(isbn, null);
    if (!ok && location.hash === '#escanear') viewScan();
  }
}
async function quickAdd(isbn) {
  const dup = books.find(b => b.isbn === isbn);
  if (dup) { scanLog('Já estava na estante: ' + dup.titulo); scanMsg('Aponte para o próximo'); return; }
  const b = await enrich(isbn, scanMsg);
  if (!b._found) { b.titulo = 'ISBN ' + isbn; b.pendente = true; }
  await save(b);
  scanLog(b._found ? `Salvo: ${b.titulo}${b.capaUrl ? '' : ' (sem capa)'}${b.categoria ? ' · ' + b.categoria : ''}` : `ISBN ${isbn} salvo sem dados. Complete depois em “Incompletos”.`);
  scanMsg('Aponte para o próximo');
}
$('#pickBarcode').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) { if (location.hash === '#escanear') startScanner(); return; }
  scanMsg('Lendo a foto…');
  const code = await decodeImage(f);
  if (code && ISBN.normalize(code)) { scan.busy = false; scan.last = ''; await onCode(code); }
  else { toast('Não achei um ISBN na foto. Tente mais perto, com o código reto e nítido.', 4000); if (location.hash === '#escanear') viewScan(); }
});
async function decodeImage(file) {
  if ('BarcodeDetector' in window) {
    try {
      const det = new BarcodeDetector({ formats: ['ean_13', 'upc_a'] });
      const r = await det.detect(await createImageBitmap(file));
      const hit = r.map(c => c.rawValue).find(v => ISBN.normalize(v));
      if (hit) return hit;
    } catch (e) {}
  }
  try {
    await loadScript(ZXING);
    const url = URL.createObjectURL(file);
    try { const res = await new ZXing.BrowserMultiFormatReader().decodeFromImageUrl(url); return res.getText(); }
    finally { URL.revokeObjectURL(url); }
  } catch (e) { return null; }
}

/* ---------- foto da ficha catalográfica ---------- */
function viewOcr() {
  if (!draft) draft = newBook();
  const nf = draft.isbn && !draft._found;
  app.innerHTML = `<div class="head"><a class="iconbtn" href="#adicionar" aria-label="Voltar">${icon('back')}</a><h2>Ler a ficha catalográfica</h2></div>
    ${nf ? `<div class="note warn">O ISBN ${esc(draft.isbn)} não apareceu nas bases públicas. Vamos ler a ficha impressa no próprio livro.</div>` : ''}
    <p class="mute">A ficha costuma ficar no verso da folha de rosto (a página com o título). Fotografe só o quadro da ficha, reto, com boa luz e sem sombra.</p>
    <div class="btns" style="flex-direction:column">
      <label class="btn pri wide filebtn">${icon('cam')}Fotografar a ficha<input type="file" accept="image/*" capture="environment" class="ocrPick"></label>
      <label class="btn wide filebtn">Escolher da galeria<input type="file" accept="image/*" class="ocrPick"></label>
    </div>
    <div id="ocrOut" style="margin-top:16px"></div>`;
  $$('.ocrPick').forEach(i => i.onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) runOcr(f); });
}
async function prepImage(file) {
  const bmp = await createImageBitmap(file);
  const long = Math.max(bmp.width, bmp.height);
  const k = long > 2200 ? 2200 / long : long < 1300 ? 1300 / long : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 140));
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
  return c;
}
async function runOcr(file) {
  const out = $('#ocrOut');
  const url = URL.createObjectURL(file);
  out.innerHTML = `<img class="preview" src="${url}" alt="Foto da ficha"><div id="ocrSt" class="small mute">Preparando a imagem…</div><div class="pbar"><i id="ocrP"></i></div>`;
  const st = t => { const e = $('#ocrSt'); if (e) e.textContent = t; };
  const pb = v => { const e = $('#ocrP'); if (e) e.style.width = Math.round(v * 100) + '%'; };
  try {
    const canvas = await prepImage(file);
    st('Carregando o leitor de texto (só demora na primeira vez)…');
    await loadScript(TESS);
    const { data } = await Tesseract.recognize(canvas, 'por', {
      logger: m => { if (m.status === 'recognizing text') { st('Lendo a ficha…'); pb(m.progress); } else if (/load|initializ/.test(m.status)) { st('Baixando o dicionário de português…'); pb(m.progress || 0); } }
    });
    showOcrText(data.text || '');
  } catch (e) {
    out.innerHTML = `<div class="note warn">Não consegui ler a foto agora (${esc(e.message || 'erro')}). Verifique a internet ou preencha à mão.</div><button class="btn wide" id="ocrManual">${icon('pen')}Preencher à mão</button>`;
    $('#ocrManual').onclick = () => go('novo');
  }
}
function showOcrText(text) {
  const out = $('#ocrOut');
  out.innerHTML = `<div class="note">Confira o texto lido. Se algo saiu trocado, corrija aqui mesmo antes de preencher.</div>
    <label class="f"><span>Texto da ficha</span><textarea class="in" id="ocrText" style="min-height:220px;font-family:'IBM Plex Mono',monospace;font-size:14px"></textarea></label>
    <div class="btns"><button class="btn pri" id="ocrFill" style="flex:1">Preencher a ficha</button></div>`;
  $('#ocrText').value = text.trim();
  $('#ocrFill').onclick = async () => {
    const txt = $('#ocrText').value;
    const p = parseFicha(txt);
    const base = draft || newBook();
    for (const [k, v] of Object.entries(p)) if (v && k !== 'autorPrincipal' && !(k === 'isbn' && base.isbn)) base[k] = v;
    if (p.autorPrincipal && !base.entrada) base.entrada = p.autorPrincipal.replace(/,?\s*\d{4}\s*-\s*(\d{4})?\.?$/, '').trim();
    base.fichaTexto = txt;
    base.fonte = 'Foto da ficha catalográfica';
    base._fromFicha = true;
    const btn = $('#ocrFill'); btn.disabled = true;
    if (navigator.onLine !== false) {
      if (base.isbn && !base._found) {
        btn.textContent = 'Completando com as bases…';
        const extra = await lookup(base.isbn).catch(() => null);
        if (extra) {
          for (const [k, v] of Object.entries(extra)) if (v && !base[k] && k !== 'fonte') base[k] = k === 'sinopse' ? stripTags(v) : v;
          base.fonte += ' + ' + extra.fonte;
        }
      }
      if (!base.capa && !base.capaUrl) {
        btn.textContent = 'Procurando a capa…';
        const c = await withTimeout(Covers.best(base).catch(() => null), 14000);
        if (c) base.capaUrl = c.url;
      }
    }
    autoCategory(base);
    draft = base;
    go('novo');
  };
}

/* ---------- seletor de capa ---------- */
const TIPO = { edicao: 'Mesma edição', editora: 'Mesma editora', outra: 'Outra edição' };
function pickCover(b) {
  return new Promise(res => {
    const s = document.createElement('div');
    s.className = 'sheet';
    const gq = encodeURIComponent([b.titulo, firstAuthor(b), b.editora, b.ano, 'capa livro'].filter(Boolean).join(' '));
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>Escolher a capa</h3>
      <p class="mute small" id="cvSt"><span class="spin" style="display:inline-block;vertical-align:-4px;margin-right:8px"></span>Procurando pelo ISBN, pelo título e pela editora…</p>
      <div class="cvgrid" id="cvGrid"></div>
      <div class="btns" style="flex-direction:column">
        <button class="btn wide" data-k="foto">${icon('cam')}Fotografar a capa</button>
        <form id="cvUrlF" class="isbnbox"><input class="in" id="cvUrl" placeholder="Colar link da imagem (https://…)" inputmode="url" style="font-family:inherit;letter-spacing:0"><button class="btn ink">Usar</button></form>
        <a class="btn wide" href="https://www.google.com/search?tbm=isch&q=${gq}" target="_blank" rel="noopener">${icon('search')}Procurar no Google Imagens</a>
        <p class="small mute" style="margin:0">No Google Imagens, abra a capa da sua edição, toque e segure na imagem, escolha “Copiar endereço da imagem” e cole o link acima.</p>
        <button class="btn ghost wide" data-k="cancel">Cancelar</button></div></div>`;
    document.body.append(s);
    let closed = false;
    const done = v => { if (closed) return; closed = true; s.remove(); res(v); };
    s.addEventListener('click', e => {
      if (e.target === s) return done(null);
      const k = e.target.closest('[data-k]');
      if (k && k.dataset.k === 'cancel') return done(null);
      if (k && k.dataset.k === 'foto') {
        const pick = $('#pickCover');
        pick.onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) done({ data: await shrink(f, 560) }); };
        pick.click();
      }
      const c = e.target.closest('[data-url]');
      if (c) done({ url: c.dataset.url });
    });
    s.querySelector('#cvUrlF').onsubmit = async e => {
      e.preventDefault();
      const u = $('#cvUrl').value.trim(), st = $('#cvSt');
      if (!/^https:\/\//.test(u)) { st.textContent = 'Cole um link que comece com https://'; return; }
      st.textContent = 'Conferindo a imagem…';
      if (await Covers.probe(u)) done({ url: u }); else st.textContent = 'Não consegui abrir essa imagem como capa. Tente outro link.';
    };
    (async () => {
      const ok = await Covers.verify(await Covers.candidates(b).catch(() => []));
      if (closed) return;
      $('#cvSt').textContent = ok.length
        ? `${ok.length} ${ok.length === 1 ? 'capa encontrada' : 'capas encontradas'}. “Mesma edição” vem do próprio ISBN; “mesma editora”, do título com a editora.`
        : 'Nenhuma capa nas bases. Fotografe a sua ou procure no Google Imagens.';
      $('#cvGrid').innerHTML = ok.map(c => `<button data-url="${esc(c.url)}"><img src="${esc(c.url)}" alt="" referrerpolicy="no-referrer"><small><b>${TIPO[c.tipo]}</b><br>${esc(c.src)}</small></button>`).join('');
    })();
  });
}
async function shrink(file, max) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
function applyCover(b, r) { if (!r) return false; b.capa = r.data || ''; b.capaUrl = r.url || ''; b.corAuto = ''; return true; }

/* ---------- edição / conferência ---------- */
const F = (name, label, val, attrs = '') => `<label class="f"><span>${label}</span><input class="in" name="${name}" value="${esc(val)}" ${attrs}></label>`;
const T = (name, label, val, ph = '') => `<label class="f"><span>${label}</span><textarea class="in" name="${name}" placeholder="${ph}">${esc(val)}</textarea></label>`;
const S = (name, label, val, opts) => `<label class="f"><span>${label}</span><select class="in" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(val) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

function viewEdit(src, existing) {
  if (!src) { go('adicionar'); return; }
  const b = JSON.parse(JSON.stringify(src));
  let note = '';
  if (!existing) {
    const cv = b.capaUrl ? ' Capa encontrada.' : ' Não achei capa nas bases: toque em “Buscar capa” para mais opções.';
    if (b._fromFicha) note = `<div class="note ok">Campos preenchidos a partir da foto da ficha. Revise com calma: a leitura automática às vezes troca letras.${cv}</div>`;
    else if (b._found) note = `<div class="note ok">Encontrei este livro em ${esc(b.fonte)}.${cv}${b.categoria ? ` Categoria sugerida: <b>${esc(b.categoria)}</b>.` : ''}</div>`;
    else if (b._offline) note = `<div class="note warn">Você está sem internet, então não deu para consultar as bases. Preencha à mão ou tente de novo depois.</div>`;
    else if (b.isbn) note = `<div class="note warn">Não encontrei o ISBN ${esc(b.isbn)} nas bases públicas.<div class="btns" style="margin-top:10px"><button class="btn sm" type="button" id="toFicha">${icon('card')}Fotografar a ficha</button></div></div>`;
  }
  const back = existing ? '#livro-' + b.id : '#adicionar';
  const sugs = suggestCategory(b, catsInUse().map(c => c[0]));
  const cats = [...new Set([...catsInUse().map(c => c[0]), ...sugs])];
  const autoCor = !b.cor;
  app.innerHTML = `<div class="head"><a class="iconbtn" href="${back}" aria-label="Voltar">${icon('back')}</a><h2>${existing ? 'Editar ficha' : 'Conferir e salvar'}</h2></div>
  ${note}
  <form id="ed" autocomplete="off">
  <section class="card"><h3>Catálogo</h3>
    <div class="coveredit"><div id="cvPrev">${cover(b)}</div><div class="btns" style="flex-direction:column">
      <button type="button" class="btn sm" id="cvFind">${icon('img')}Buscar capa</button>
      <button type="button" class="btn sm" id="cvShot">${icon('cam')}Fotografar</button>
      <button type="button" class="btn sm ghost${b.capa || b.capaUrl ? '' : ' hide'}" id="cvDel">Remover capa</button></div></div>
    ${F('titulo', 'Título *', b.titulo, 'required')}
    ${F('subtitulo', 'Subtítulo', b.subtitulo)}
    ${F('autores', 'Autoria (separe com ;)', b.autores)}
    ${F('tradutores', 'Tradução', b.tradutores)}
    <div class="two">${F('editora', 'Editora', b.editora)}${F('local', 'Local', b.local)}</div>
    <div class="three">${F('ano', 'Ano', b.ano, 'inputmode="numeric"')}${F('edicao', 'Edição', b.edicao)}${F('paginas', 'Páginas', b.paginas, 'inputmode="numeric"')}</div>
    <div class="two">${F('idioma', 'Idioma', b.idioma)}${F('serie', 'Série / coleção', b.serie)}</div>
    ${F('isbn', 'ISBN', b.isbn, 'inputmode="numeric"')}
    ${F('assuntos', 'Assuntos (separe com ;)', b.assuntos)}
    <div class="two">${F('cdd', 'CDD', b.cdd)}${F('cdu', 'CDU', b.cdu)}</div>
    ${T('sinopse', 'Sinopse', b.sinopse)}
  </section>
  <section class="card"><h3>Lugar na estante</h3>
    ${F('categoria', 'Categoria', b.categoria, `list="catList" placeholder="${esc(sugs[0] ? 'Sugestão: ' + sugs[0] : 'Marxismo, Feminismo, Direito do trabalho…')}"`)}
    <datalist id="catList">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    ${F('entrada', 'Autor para ordenar (Sobrenome, Nome)', b.entrada, `placeholder="${esc(firstAuthor(b) ? headingName(firstAuthor(b)) : 'Ex.: Marx, Karl')}"`)}
    <div class="two">${F('estante', 'Onde fica', b.estante, 'placeholder="Sala, módulo 2"')}
      <label class="f"><span>Cor da lombada</span><input class="in" type="color" name="cor" value="${spineColor(b)}"></label></div>
    <label class="toggle" style="background:var(--soft);margin-bottom:14px"><input type="checkbox" name="corAutomatica"${autoCor ? ' checked' : ''}><span>Cor automática, tirada da capa</span></label>
  </section>
  <section class="card"><h3>Leitura</h3>
    <div class="two">${S('status', 'Situação', b.status, STATUS.map(s => [s.k, s.l]))}${F('paginaAtual', 'Página atual', b.paginaAtual, 'inputmode="numeric"')}</div>
    <div class="two">${F('inicio', 'Comecei em', b.inicio, 'type="date"')}${F('fim', 'Terminei em', b.fim, 'type="date"')}</div>
    <div class="two">${S('nota', 'Nota', b.nota, [[0, 'Sem nota'], [1, '★'], [2, '★★'], [3, '★★★'], [4, '★★★★'], [5, '★★★★★']])}${F('releituras', 'Releituras', b.releituras || '', 'inputmode="numeric"')}</div>
    ${F('tags', 'Tags (separe com vírgula)', b.tags, 'placeholder="clube do livro, TCC, presente…"')}
    <label class="toggle" style="background:var(--soft);margin-bottom:14px"><input type="checkbox" name="favorito"${b.favorito ? ' checked' : ''}><span>Favorito</span></label>
    ${T('comentarios', 'Comentários', b.comentarios, 'O que achou, o que ficou, com quem quer conversar sobre ele…')}
  </section>
  <section class="card"><h3>Exemplar</h3>
    <div class="two">${S('formato', 'Formato', b.formato, [['Físico', 'Físico'], ['E-book', 'E-book'], ['Audiolivro', 'Audiolivro']])}${F('preco', 'Preço (R$)', b.preco, 'inputmode="decimal"')}</div>
    <div class="two">${F('aquisicaoData', 'Adquirido em', b.aquisicaoData, 'type="date"')}${F('aquisicaoOnde', 'Onde / como', b.aquisicaoOnde, 'placeholder="Sebo, presente de…"')}</div>
    <div class="two">${F('emprestadoPara', 'Emprestado para', b.emprestadoPara)}${F('emprestadoEm', 'Desde', b.emprestadoEm, 'type="date"')}</div>
  </section>
  <div class="savebar"><a class="btn" href="${back}">Cancelar</a><button class="btn pri">Salvar</button></div>
  </form>`;

  if ($('#toFicha')) $('#toFicha').onclick = () => { draft = b; go('ficha'); };
  const refresh = () => { $('#cvPrev').innerHTML = cover(b); $('#cvDel').classList.toggle('hide', !(b.capa || b.capaUrl)); };
  $('#cvFind').onclick = async () => {
    const fd = new FormData($('#ed'));
    ['titulo', 'autores', 'editora', 'isbn', 'ano'].forEach(k => { b[k] = String(fd.get(k) || '').trim(); });
    if (applyCover(b, await pickCover(b))) refresh();
  };
  $('#cvShot').onclick = () => {
    const pick = $('#pickCover');
    pick.onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; applyCover(b, { data: await shrink(f, 560) }); refresh(); };
    pick.click();
  };
  $('#cvDel').onclick = () => { b.capa = ''; b.capaUrl = ''; b.corAuto = ''; refresh(); };

  $('#ed').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    for (const [k, v] of fd.entries()) b[k] = typeof v === 'string' ? v.trim() : v;
    b.favorito = fd.has('favorito');
    b.cor = fd.has('corAutomatica') ? '' : String(fd.get('cor') || '');
    delete b.corAutomatica;
    b.nota = +b.nota || 0;
    b.releituras = +b.releituras || 0;
    if (b.isbn) {
      const n = ISBN.normalize(b.isbn);
      if (n) b.isbn = n;
      else if ((await ask(`<h3>ISBN com dígito inválido</h3><p>“${esc(b.isbn)}” não confere. Salvar mesmo assim?</p>`, [['ok', 'Salvar assim', 'pri'], ['cancel', 'Corrigir']])) !== 'ok') return;
      const dup = books.find(x => x.isbn === b.isbn && x.id !== b.id);
      if (dup && !existing && (await ask(`<h3>Já existe um livro com esse ISBN</h3><p>${esc(dup.titulo)}</p>`, [['ok', 'Salvar como outro exemplar', 'pri'], ['cancel', 'Cancelar']])) !== 'ok') return;
    }
    if (!b.titulo) { toast('O título é obrigatório.'); return; }
    b.pendente = false;
    for (const k of Object.keys(b)) if (k.startsWith('_')) delete b[k];
    await save(b);
    draft = null;
    toast(existing ? 'Ficha atualizada.' : 'Livro guardado na estante.');
    go('livro-' + b.id);
  };
}

/* ---------- ficha do livro ---------- */
function fichaText(b) {
  const autores = (b.autores || '').split(/\s*;\s*/).filter(Boolean);
  const L = [];
  if (autores[0] || b.entrada) L.push(entradaDe(b));
  let t = '   ' + (b.titulo || 'Sem título') + (b.subtitulo ? ' : ' + b.subtitulo : '');
  if (autores.length) t += ' / ' + autores.join(', ');
  if (b.tradutores) t += ' ; tradução ' + b.tradutores;
  t += '.';
  if (b.edicao) t += ' -- ' + b.edicao.replace(/ª?$/, '') + '. ed.';
  const imp = [b.local, b.editora].filter(Boolean).join(' : ');
  if (imp || b.ano) t += ' -- ' + imp + (b.ano ? (imp ? ', ' : '') + b.ano : '') + '.';
  L.push(t);
  if (b.paginas || b.serie) L.push('   ' + (b.paginas ? b.paginas + ' p.' : '') + (b.serie ? (b.paginas ? ' -- ' : '') + '(' + b.serie + ')' : ''));
  if (b.isbn) L.push('', '   ISBN ' + b.isbn);
  const as = (b.assuntos || '').split(/\s*;\s*/).filter(Boolean);
  L.push('', '   ' + as.map((a, i) => `${i + 1}. ${a}`).join(' ') + (as.length ? ' ' : '') + 'I. Título.');
  return L.join('\n');
}
function whereHTML(b) {
  const same = estanteOrder().filter(x => (x.categoria || '') === (b.categoria || ''));
  const j = same.indexOf(b), prev = same[j - 1], next = same[j + 1];
  const nm = x => `${esc(sobrenome(x) || x.titulo)}${sobrenome(x) ? ' — <i>' + esc(x.titulo) + '</i>' : ''}`;
  const mini = same.slice(Math.max(0, j - 4), j + 5).map(x => `<i class="${x === b ? 'me' : ''}" style="--c:${spineColor(x)};height:${30 + hue(x.id) % 18}px"></i>`).join('');
  const txt = !b.categoria
    ? 'Ainda sem categoria. Escolha uma abaixo para o livro ganhar lugar na arrumação.'
    : `${j + 1}º de ${same.length} em <b>${esc(b.categoria)}</b>${prev ? `, logo depois de ${nm(prev)}` : ', abrindo a categoria'}${next ? ` e antes de ${nm(next)}` : ''}.`;
  return `<div class="where"><div class="mini" aria-hidden="true">${mini}</div><p style="margin:0">${txt}</p></div>`;
}
function viewBook(id) {
  const b = books.find(x => x.id === id);
  if (!b) { go('biblioteca'); return; }
  const meta = [b.editora, b.ano, b.paginas ? b.paginas + ' p.' : '', b.formato !== 'Físico' ? b.formato : ''].filter(Boolean).join(' · ');
  const showProg = b.status === 'lendo' || (+b.paginaAtual > 0 && b.status !== 'lido');
  const quotes = (b.citacoes || []).map((q, i) => `<blockquote class="quote">${esc(q.texto)}<small>${q.pagina ? 'p. ' + esc(q.pagina) : ''} <button data-qdel="${i}">apagar</button></small></blockquote>`).join('');
  const hist = (b.historico || []).filter(h => h.inicio || h.fim).map(h => `${fmtDate(h.inicio) || '?'} a ${fmtDate(h.fim) || '?'}`).join('; ');
  const kv = [['Formato', b.formato], ['Onde fica', b.estante], ['Adquirido', [fmtDate(b.aquisicaoData), b.aquisicaoOnde].filter(Boolean).join(' · ')],
    ['Preço', b.preco ? 'R$ ' + b.preco : ''], ['Tags', b.tags], ['Releituras', b.releituras || ''], ['Leituras anteriores', hist], ['Idioma', b.idioma]].filter(r => r[1]);
  const inUse = catsInUse(), sugs = suggestCategory(b, inUse.map(c => c[0])).filter(s => !inUse.some(([c]) => norm(c) === norm(s)));

  app.innerHTML = `<div class="head"><a class="iconbtn" href="#biblioteca" aria-label="Voltar à estante">${icon('back')}</a><span style="flex:1"></span>
    <button class="iconbtn heart" id="fav" aria-pressed="${!!b.favorito}" aria-label="Favorito">${icon('heart')}</button>
    <a class="iconbtn" href="#editar-${b.id}" aria-label="Editar ficha">${icon('pen')}</a>
    <button class="iconbtn" id="del" aria-label="Excluir">${icon('trash')}</button></div>
  <div class="hero" style="--c:${spineColor(b)}">${cover(b)}<button class="iconbtn cvbtn" id="cvBtn" aria-label="Trocar capa">${icon('img')}</button>
    <div><h1>${esc(b.titulo || 'Sem título')}</h1>${b.subtitulo ? `<div class="sub">${esc(b.subtitulo)}</div>` : ''}
    ${b.autores ? `<div class="by">${esc(b.autores.split(/\s*;\s*/).join(', '))}</div>` : ''}<div class="meta">${esc(meta)}</div></div></div>
  ${b.pendente ? `<div class="note warn">Ficha incompleta. <a href="#editar-${b.id}">Completar agora</a> ou <a href="#ficha" id="pendFicha">fotografar a ficha catalográfica</a>.</div>` : ''}
  ${!b.capa && !b.capaUrl ? `<div class="note">Sem capa ainda. <a href="#" id="cvLink">Buscar a capa desta edição</a>.</div>` : ''}
  <div class="seg" role="group" aria-label="Situação da leitura">${STATUS.map(x => `<button data-st="${x.k}" style="--c:${x.c}" aria-pressed="${b.status === x.k}"><i></i>${x.l}</button>`).join('')}</div>
  <section class="panel">
    ${showProg ? `<div class="prog" style="margin-bottom:14px"><label for="pg">Estou na página</label><input class="in" id="pg" inputmode="numeric" value="${esc(b.paginaAtual)}">
      <span class="mute">${b.paginas ? 'de ' + esc(b.paginas) + ` · <b id="pgPct">${pct(b)}%</b>` : ''}</span><div class="bar"><i id="pgBar" style="width:${pct(b)}%"></i></div></div>` : ''}
    <div class="two"><label class="f"><span>Comecei em</span><input class="in" type="date" id="dIni" value="${esc(b.inicio)}"></label>
      <label class="f"><span>Terminei em</span><input class="in" type="date" id="dFim" value="${esc(b.fim)}"></label></div>
    <div class="stars" role="group" aria-label="Nota">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" class="${b.nota >= n ? 'on' : ''}" aria-label="${n} de 5">${icon('star')}</button>`).join('')}</div>
  </section>
  <section class="panel"><h3>Na estante</h3>${whereHTML(b)}
    <div class="catchips" style="margin-top:14px">${inUse.map(([c]) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${b.categoria === c}">${esc(c)}</button>`).join('')}
      ${sugs.map(s => `<button class="chip sug" data-cat="${esc(s)}">+ ${esc(s)}</button>`).join('')}</div>
    <form class="newcat" id="newCat"><input class="in" id="newCatIn" placeholder="Nova categoria" style="min-height:44px"><button class="btn sm ink">Criar</button></form>
  </section>
  <section class="panel"><h3>Comentários</h3>
    <textarea class="in" id="com" placeholder="O que achou, o que ficou, com quem quer conversar sobre ele…">${esc(b.comentarios)}</textarea>
    <small class="mute" id="comSt">&nbsp;</small></section>
  <section class="panel"><h3>Citações</h3>${quotes || '<p class="mute small">Guarde aqui os trechos que marcaram.</p>'}
    <form id="qf"><textarea class="in" id="qText" placeholder="Copie um trecho" style="min-height:80px"></textarea>
    <div class="btns" style="margin-top:8px"><input class="in" id="qPage" inputmode="numeric" placeholder="Página" style="width:110px"><button class="btn" style="flex:1">Guardar citação</button></div></form></section>
  <section class="panel"><h3>Exemplar</h3>
    ${kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
    <div style="margin-top:14px">${b.emprestadoPara
      ? `<div class="note warn" style="margin:0">Emprestado para <b>${esc(b.emprestadoPara)}</b>${b.emprestadoEm ? ' desde ' + fmtDate(b.emprestadoEm) : ''}.<div class="btns" style="margin-top:10px"><button class="btn sm" id="devolvido">Foi devolvido</button></div></div>`
      : `<form id="lend" class="btns"><input class="in" id="lendTo" placeholder="Emprestar para…" style="flex:1;min-height:46px"><button class="btn sm">${icon('hand')}Registrar</button></form>`}</div>
  </section>
  <h3 style="margin:26px 0 12px">Ficha catalográfica</h3>
  <div class="ficha">${esc(fichaText(b))}${b.cdd || b.cdu ? `<span class="cdd">${b.cdd ? 'CDD-' + esc(b.cdd) : ''}${b.cdd && b.cdu ? '   ' : ''}${b.cdu ? 'CDU-' + esc(b.cdu) : ''}</span>` : ''}</div>
  <p class="small mute">Montada a partir dos dados cadastrados${b.fonte ? '. Fonte: ' + esc(b.fonte) : ''}.</p>
  ${b.sinopse ? `<details class="panel"><summary>Sinopse</summary><p style="white-space:pre-line">${esc(b.sinopse)}</p></details>` : ''}
  ${b.fichaTexto ? `<details class="panel"><summary>Texto lido da foto da ficha</summary><pre style="white-space:pre-wrap;font-size:13px">${esc(b.fichaTexto)}</pre></details>` : ''}`;

  const upd = async msg => { await save(b); if (msg) toast(msg); };
  const changeCover = async e => { if (e) e.preventDefault(); if (applyCover(b, await pickCover(b))) { await upd('Capa atualizada.'); viewBook(b.id); } };
  $('#cvBtn').onclick = changeCover;
  if ($('#cvLink')) $('#cvLink').onclick = changeCover;
  $('#fav').onclick = e => { b.favorito = !b.favorito; e.currentTarget.setAttribute('aria-pressed', b.favorito); upd(b.favorito ? 'Marcado como favorito.' : ''); };
  $('#del').onclick = async () => {
    if ((await ask(`<h3>Excluir “${esc(b.titulo)}”?</h3><p>A ficha, os comentários e as citações saem da estante. Não dá para desfazer.</p>`, [['del', 'Excluir', 'pri'], ['cancel', 'Cancelar']])) !== 'del') return;
    books = books.filter(x => x.id !== b.id); await store.del(b.id); toast('Livro excluído.'); go('biblioteca');
  };
  if ($('#pendFicha')) $('#pendFicha').onclick = e => { e.preventDefault(); draft = JSON.parse(JSON.stringify(b)); draft._found = false; go('ficha'); };
  $$('[data-st]').forEach(bt => bt.onclick = async () => {
    const k = bt.dataset.st, prev = b.status;
    if (k === prev) return;
    let msg = 'Situação: ' + ST[k].l + '.';
    if (k === 'lendo' && prev === 'lido') {
      b.historico = [...(b.historico || []), { inicio: b.inicio, fim: b.fim }];
      b.releituras = (+b.releituras || 0) + 1; b.inicio = today(); b.fim = ''; b.paginaAtual = '';
      msg = 'Releitura começada. A leitura anterior ficou no histórico.';
    }
    if (k === 'lendo' && !b.inicio) b.inicio = today();
    if (k === 'lido') { if (!b.fim) b.fim = today(); if (b.paginas) b.paginaAtual = b.paginas; }
    b.status = k;
    await upd(msg); viewBook(b.id);
  });
  $$('[data-cat]').forEach(bt => bt.onclick = async () => {
    const c = bt.dataset.cat;
    b.categoria = b.categoria === c ? '' : c;
    await upd(b.categoria ? `Categoria: ${b.categoria}.` : 'Categoria removida.'); viewBook(b.id);
  });
  $('#newCat').onsubmit = async e => { e.preventDefault(); const c = $('#newCatIn').value.trim(); if (!c) return; b.categoria = c; await upd(`Categoria: ${c}.`); viewBook(b.id); };
  if ($('#pg')) $('#pg').onchange = async e => {
    b.paginaAtual = e.target.value.replace(/\D/g, '');
    $('#pgBar').style.width = pct(b) + '%'; if ($('#pgPct')) $('#pgPct').textContent = pct(b) + '%';
    if (b.status === 'quero') b.status = 'lendo';
    if (!b.inicio) b.inicio = today();
    await upd();
    if (+b.paginas && +b.paginaAtual >= +b.paginas && b.status !== 'lido' &&
      (await ask(`<h3>Chegou à última página!</h3><p>Marcar “${esc(b.titulo)}” como lido hoje?</p>`, [['ok', 'Marcar como lido', 'pri'], ['cancel', 'Ainda não']])) === 'ok') {
      b.status = 'lido'; if (!b.fim) b.fim = today(); await upd('Mais um para a conta.'); viewBook(b.id);
    }
  };
  $('#dIni').onchange = e => { b.inicio = e.target.value; upd(); };
  $('#dFim').onchange = e => { b.fim = e.target.value; upd(); };
  $$('.stars button').forEach(bt => bt.onclick = () => {
    const n = +bt.dataset.n; b.nota = b.nota === n ? 0 : n;
    $$('.stars button').forEach(x => x.classList.toggle('on', b.nota >= +x.dataset.n)); upd();
  });
  let ct;
  $('#com').oninput = e => { $('#comSt').textContent = 'Escrevendo…'; clearTimeout(ct); ct = setTimeout(async () => { b.comentarios = e.target.value; await upd(); $('#comSt').textContent = 'Salvo'; }, 600); };
  $('#qf').onsubmit = async e => {
    e.preventDefault();
    const texto = $('#qText').value.trim(); if (!texto) return;
    b.citacoes = [...(b.citacoes || []), { texto, pagina: $('#qPage').value.trim(), em: today() }];
    await upd('Citação guardada.'); viewBook(b.id);
  };
  $$('[data-qdel]').forEach(bt => bt.onclick = async () => {
    if ((await ask('<h3>Apagar esta citação?</h3>', [['ok', 'Apagar', 'pri'], ['cancel', 'Cancelar']])) !== 'ok') return;
    b.citacoes.splice(+bt.dataset.qdel, 1); await upd(); viewBook(b.id);
  });
  if ($('#lend')) $('#lend').onsubmit = async e => { e.preventDefault(); const n = $('#lendTo').value.trim(); if (!n) return; b.emprestadoPara = n; b.emprestadoEm = today(); await upd('Empréstimo registrado.'); viewBook(b.id); };
  if ($('#devolvido')) $('#devolvido').onclick = async () => { b.emprestadoPara = ''; b.emprestadoEm = ''; await upd('Devolução registrada.'); viewBook(b.id); };
  wantColor(b);
}

/* ---------- painel ---------- */
function topN(list, n = 5) {
  const m = new Map();
  for (const v of list) { const k = String(v || '').trim(); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
function viewPanel() {
  const y = new Date().getFullYear();
  const goal = +prefs.metas[y] || 12;
  const lidosAno = books.filter(b => b.status === 'lido' && String(b.fim || '').startsWith(String(y)));
  const paginasAno = lidosAno.reduce((a, b) => a + (+b.paginas || 0), 0);
  const lendo = books.filter(b => b.status === 'lendo');
  const emp = books.filter(b => b.emprestadoPara);
  const porMes = Array(12).fill(0); lidosAno.forEach(b => porMes[+b.fim.slice(5, 7) - 1]++);
  const maxM = Math.max(1, ...porMes);
  const total = books.length || 1;
  const semCapa = books.filter(b => !b.capa && !b.capaUrl).length;
  const semCat = books.filter(b => !b.categoria).length;
  const cats = catsInUse();
  const rank = (title, arr) => arr.length ? `<section class="panel"><h3>${title}</h3><ul class="rank">${arr.map(([k, v]) => `<li><span>${esc(k)}</span><b>${v}</b></li>`).join('')}</ul></section>` : '';

  app.innerHTML = `<header class="top"><div class="brand"><h1>leituras<span>.</span></h1><span class="pill">${y}</span></div></header>
  <section class="goal"><div class="big">${lidosAno.length}<small>/${goal}</small></div>
    <div><b>livros lidos em ${y}</b><div class="bar"><i style="width:${Math.min(100, lidosAno.length / goal * 100)}%"></i></div>
    <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:10px">Meta do ano <input id="goal" inputmode="numeric" value="${goal}" aria-label="Meta de livros no ano"></label></div></section>
  <div class="stats">
    <div class="stat"><b>${books.length}</b><span>livros na estante</span></div>
    <div class="stat"><b>${lendo.length}</b><span>lendo agora</span></div>
    <div class="stat"><b>${books.filter(b => b.status === 'lido').length}</b><span>lidos no total</span></div>
    <div class="stat"><b>${paginasAno.toLocaleString('pt-BR')}</b><span>páginas lidas em ${y}</span></div>
  </div>
  <section class="panel"><h3>Arrumação</h3>
    <p class="small mute" style="margin-top:0">Na estante, os livros ficam agrupados por categoria e, dentro de cada uma, em ordem alfabética pelo sobrenome do autor.</p>
    ${cats.length ? `<div class="catchips" style="margin-bottom:12px">${cats.map(([c, n]) => `<button class="chip" data-gocat="${esc(c)}">${esc(c)} <b>${n}</b></button>`).join('')}</div>` : ''}
    ${semCat ? `<p style="margin:0 0 10px"><b>${semCat}</b> ${semCat === 1 ? 'livro está' : 'livros estão'} sem categoria.</p>
      <div class="btns" style="margin-bottom:12px"><button class="btn sm ink" id="autoCat">Sugerir categorias automaticamente</button><button class="btn sm" id="seeSemCat">Ver quais são</button></div>` : '<p class="small" style="margin:0 0 12px">Todos os livros têm categoria.</p>'}
  </section>
  <section class="panel"><h3>Capas</h3>
    ${semCapa ? `<p style="margin:0 0 10px"><b>${semCapa}</b> ${semCapa === 1 ? 'livro está' : 'livros estão'} sem capa.</p>
      <button class="btn sm ink" id="findCovers">${icon('img')}Buscar as capas que faltam</button><p class="small mute" id="covSt" style="margin:10px 0 0"></p>`
      : '<p class="small" style="margin:0 0 6px">Todos os livros têm capa.</p>'}
  </section>
  <section class="panel"><h3>Lidos por mês em ${y}</h3><div class="months">${porMes.map((n, i) => `<div>${n ? `<em>${n}</em>` : ''}<i style="height:${n / maxM * 80}%"></i>${MESES[i]}</div>`).join('')}</div></section>
  ${books.length ? `<section class="panel"><h3>A estante por situação</h3><div class="stack">${STATUS.map(s => { const n = books.filter(b => b.status === s.k).length; return n ? `<i style="--c:${s.c};width:${n / total * 100}%" title="${s.l}: ${n}"></i>` : ''; }).join('')}</div>
    <div class="legend">${STATUS.filter(s => books.some(b => b.status === s.k)).map(s => `<span style="--c:${s.c}"><i></i>${s.l} ${books.filter(b => b.status === s.k).length}</span>`).join('')}</div></section>` : ''}
  ${lendo.length ? `<section class="panel"><h3>Lendo agora</h3><div class="list">${lendo.map(b => `<a class="lrow" href="#livro-${b.id}"><span class="n"></span>${cover(b)}<div><div class="bt">${esc(b.titulo)}</div><div class="ba">${pct(b) ? pct(b) + '% · ' : ''}desde ${fmtDate(b.inicio) || '—'}</div><div class="bar"><i style="width:${pct(b)}%"></i></div></div><span></span></a>`).join('')}</div></section>` : ''}
  ${emp.length ? `<section class="panel"><h3>Emprestados</h3><ul class="rank">${emp.map(b => `<li><a href="#livro-${b.id}">${esc(b.titulo)}</a><span class="mute">${esc(b.emprestadoPara)}${b.emprestadoEm ? ', ' + fmtDate(b.emprestadoEm) : ''}</span></li>`).join('')}</ul></section>` : ''}
  ${rank('Autores mais presentes', topN(books.map(b => entradaDe(b))))}
  <section class="panel"><h3>Seus dados</h3>
    <p class="small mute" style="margin-top:0">Os livros ficam guardados neste aparelho. Exporte a planilha quando quiser e faça um backup de vez em quando: ele restaura tudo, inclusive comentários, citações e fotos de capa.</p>
    <div class="btns" style="flex-direction:column">
      <button class="btn pri wide" id="xls"${books.length ? '' : ' disabled'}>${icon('down')}Exportar planilha (.xlsx)</button>
      <button class="btn wide" id="bak"${books.length ? '' : ' disabled'}>${icon('down')}Fazer backup (.json)</button>
      <button class="btn wide" id="res">${icon('up')}Restaurar backup</button>
      ${installEvt ? `<button class="btn ink wide" id="inst">Instalar o app na tela inicial</button>` : ''}
    </div><p class="small mute" id="persist"></p></section>`;

  $('#goal').onchange = e => { const v = parseInt(e.target.value); if (v > 0) { prefs.metas[y] = v; savePrefs(); viewPanel(); } };
  $('#xls').onclick = exportXlsx;
  $('#bak').onclick = exportBackup;
  $('#res').onclick = () => $('#pickBackup').click();
  $$('[data-gocat]').forEach(bt => bt.onclick = () => { Object.assign(prefs.ui, { cat: bt.dataset.gocat, filtro: 'todos', modo: 'estante', ordem: 'estante', q: '' }); savePrefs(); libScroll = 0; go('biblioteca'); });
  if ($('#seeSemCat')) $('#seeSemCat').onclick = () => { Object.assign(prefs.ui, { cat: '', filtro: 'semcat', modo: 'lista', q: '' }); savePrefs(); libScroll = 0; go('biblioteca'); };
  if ($('#autoCat')) $('#autoCat').onclick = autoCatAll;
  if ($('#findCovers')) $('#findCovers').onclick = batchCovers;
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; viewPanel(); };
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { const e = $('#persist'); if (e) e.textContent = p ? 'Armazenamento protegido: o navegador não apaga estes dados sozinho.' : 'Dica: instale o app para que o navegador proteja os dados guardados.'; });
}
async function autoCatAll() {
  const ex = catsInUse().map(c => c[0]);
  const plan = books.filter(b => !b.categoria).map(b => {
    const s = suggestCategory(b, ex);
    const hit = s.find(x => ex.some(e => norm(e) === norm(x)));
    return { b, c: hit ? ex.find(e => norm(e) === norm(hit)) : s[0] };
  }).filter(p => p.c);
  const semSug = books.filter(b => !b.categoria).length - plan.length;
  if (!plan.length) { toast('Não achei pistas (assuntos, CDD ou CDU) para sugerir categorias. Escolha na ficha de cada livro.', 4500); return; }
  const groups = topN(plan.map(p => p.c), 8);
  const k = await ask(`<h3>Aplicar categorias a ${plan.length} ${plan.length === 1 ? 'livro' : 'livros'}?</h3>
    <p class="mute">Usei as categorias que você já tem, os assuntos e a classificação CDD/CDU de cada livro.</p>
    <ul class="rank" style="margin-bottom:16px">${groups.map(([c, n]) => `<li><span>${esc(c)}</span><b>${n}</b></li>`).join('')}</ul>
    ${semSug ? `<p class="small mute">${semSug} sem pista nenhuma continuam sem categoria.</p>` : ''}<p class="small mute">Dá para trocar qualquer uma depois, na ficha do livro.</p>`,
    [['ok', 'Aplicar', 'pri'], ['cancel', 'Agora não', 'ghost']]);
  if (k !== 'ok') return;
  for (const p of plan) { p.b.categoria = p.c; await save(p.b); }
  toast(`${plan.length} livros organizados por categoria.`);
  viewPanel();
}
async function batchCovers() {
  const btn = $('#findCovers'), st = $('#covSt');
  btn.disabled = true;
  const todo = books.filter(b => !b.capa && !b.capaUrl && (b.isbn || b.titulo));
  let n = 0, found = 0;
  for (const b of todo) {
    n++;
    if (st) st.textContent = `Procurando ${n} de ${todo.length}: ${b.titulo}`;
    const c = await withTimeout(Covers.best(b).catch(() => null), 16000);
    if (c) { b.capaUrl = c.url; b.corAuto = ''; await save(b); found++; }
  }
  const msg = `Encontrei ${found} de ${todo.length}.` + (todo.length - found ? ' Para as outras, abra o livro e toque em “Trocar capa”: dá para fotografar ou colar um link do Google Imagens.' : '');
  if (location.hash === '#painel') { viewPanel(); const e = $('#covSt'); if (e) e.textContent = msg; }
  toast(`${found} ${found === 1 ? 'capa encontrada' : 'capas encontradas'}.`);
}

/* ---------- exportação ---------- */
const COLS = [
  ['Posição na estante', 10, 'n', (b, i) => i + 1], ['Categoria', 20, 's', b => b.categoria], ['Entrada (autor)', 24, 's', b => entradaDe(b)],
  ['Título', 34, 'wrap', b => b.titulo], ['Subtítulo', 28, 'wrap', b => b.subtitulo], ['Autoria', 26, 'wrap', b => b.autores],
  ['Tradução', 20, 's', b => b.tradutores], ['Editora', 20, 's', b => b.editora], ['Local', 14, 's', b => b.local], ['Ano', 8, 'n', b => b.ano],
  ['Edição', 8, 's', b => b.edicao], ['Páginas', 9, 'n', b => b.paginas], ['ISBN', 16, 's', b => b.isbn], ['Idioma', 11, 's', b => b.idioma],
  ['Série / coleção', 18, 's', b => b.serie], ['Assuntos', 28, 'wrap', b => b.assuntos], ['CDD', 10, 's', b => b.cdd], ['CDU', 12, 's', b => b.cdu],
  ['Formato', 11, 's', b => b.formato], ['Onde fica', 16, 's', b => b.estante], ['Situação', 12, 's', b => (ST[b.status] || ST.quero).l],
  ['Página atual', 11, 'n', b => b.paginaAtual], ['Progresso (%)', 12, 'n', b => pct(b) || ''], ['Comecei em', 13, 'd', b => b.inicio],
  ['Terminei em', 13, 'd', b => b.fim], ['Nota (0–5)', 10, 'n', b => b.nota || ''], ['Favorito', 9, 's', b => b.favorito ? 'Sim' : ''],
  ['Releituras', 10, 'n', b => b.releituras || ''], ['Leituras anteriores', 24, 'wrap', b => (b.historico || []).map(h => `${fmtDate(h.inicio) || '?'} a ${fmtDate(h.fim) || '?'}`).join('; ')],
  ['Tags', 20, 's', b => b.tags], ['Comentários', 44, 'wrap', b => (b.comentarios || '').slice(0, 32000)],
  ['Citações', 44, 'wrap', b => (b.citacoes || []).map(q => q.texto + (q.pagina ? ` (p. ${q.pagina})` : '')).join('\n\n').slice(0, 32000)],
  ['Emprestado para', 18, 's', b => b.emprestadoPara], ['Emprestado em', 13, 'd', b => b.emprestadoEm],
  ['Adquirido em', 13, 'd', b => b.aquisicaoData], ['Onde / como conseguiu', 20, 's', b => b.aquisicaoOnde], ['Preço', 11, 'money', b => b.preco],
  ['Sinopse', 50, 'wrap', b => (b.sinopse || '').slice(0, 32000)], ['Capa (link)', 30, 's', b => /^https:/.test(b.capaUrl) ? b.capaUrl : ''],
  ['Fonte dos dados', 24, 's', b => b.fonte], ['Cadastrado em', 13, 'd', b => isoOf(b.criado)]
];
async function deliver(blob, name, what) {
  const file = new File([blob], name, { type: blob.type });
  let k = 'baixar';
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    k = await ask(`<h3>${what} pronta</h3><p class="mute">${esc(name)}</p>`, [['baixar', 'Salvar no aparelho', 'pri'], ['enviar', 'Enviar para Drive, e-mail, WhatsApp…'], ['cancel', 'Cancelar', 'ghost']]);
  }
  if (k === 'enviar') { try { await navigator.share({ files: [file], title: name }); } catch (e) {} }
  else if (k === 'baixar') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
    toast('Arquivo salvo na pasta Downloads.');
  }
}
function exportXlsx() {
  const list = estanteOrder();
  const quotes = list.flatMap(b => (b.citacoes || []).map(q => [b.titulo, entradaDe(b), q.texto, q.pagina, q.em]));
  const blob = XlsxWriter.build([
    { name: 'Biblioteca', cols: COLS.map(([h, w, t]) => ({ h, w, t })), rows: list.map((b, i) => COLS.map(c => { const v = c[3](b, i); return v === undefined || v === null ? '' : v; })) },
    { name: 'Citações', cols: [{ h: 'Livro', w: 34, t: 'wrap' }, { h: 'Autor', w: 24 }, { h: 'Citação', w: 70, t: 'wrap' }, { h: 'Página', w: 9, t: 'n' }, { h: 'Guardada em', w: 13, t: 'd' }], rows: quotes }
  ]);
  deliver(blob, `ex-libris-biblioteca-${today()}.xlsx`, 'Planilha');
}
function exportBackup() {
  const data = { app: 'ex-libris', versao: 2, exportadoEm: new Date().toISOString(), prefs, books: books.map(clean) };
  deliver(new Blob([JSON.stringify(data)], { type: 'application/json' }), `ex-libris-backup-${today()}.json`, 'Cópia de segurança');
}
$('#pickBackup').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let data;
  try { data = JSON.parse(await f.text()); } catch (err) { toast('Esse arquivo não é um backup do Ex Libris.'); return; }
  if (!data || !Array.isArray(data.books)) { toast('Esse arquivo não é um backup do Ex Libris.'); return; }
  const k = books.length ? await ask(`<h3>Restaurar ${data.books.length} livros?</h3><p>Juntar com a estante atual mantém a versão mais recente de cada livro.</p>`,
    [['merge', 'Juntar com a estante atual', 'pri'], ['replace', 'Substituir tudo pelo backup'], ['cancel', 'Cancelar', 'ghost']]) : 'replace';
  if (k === 'cancel') return;
  if (k === 'replace') { for (const b of books) await store.del(b.id); books = []; }
  let n = 0;
  for (const raw of data.books) {
    if (!raw || typeof raw !== 'object' || !raw.id) continue;
    const b = newBook(raw);
    const cur = books.find(x => x.id === b.id);
    if (cur && cur.atualizado >= b.atualizado) continue;
    const i = books.findIndex(x => x.id === b.id);
    if (i < 0) books.push(b); else books[i] = b;
    await store.put(b); n++;
  }
  if (data.prefs && data.prefs.metas) { prefs.metas = { ...data.prefs.metas, ...prefs.metas }; savePrefs(); }
  toast(`${n} ${n === 1 ? 'livro restaurado' : 'livros restaurados'}.`);
  route();
});

/* ---------- início ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
(async () => {
  try {
    await store.open();
    books = ((await store.all()) || []).map(b => newBook(b));
    const p = await store.get('prefs');
    if (p) {
      prefs = { ...prefs, ...p, ui: { ...prefs.ui, ...(p.ui || {}) }, metas: p.metas || {} };
      if (!p.v2) { prefs.ui.modo = 'estante'; prefs.ui.ordem = 'estante'; prefs.v2 = true; savePrefs(); }
    }
  } catch (e) {
    app.innerHTML = `<div class="note warn" style="margin-top:40px">Este navegador não permitiu guardar dados (${esc(e.message)}). Abra o app no Chrome, fora da janela anônima.</div>`;
    return;
  }
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}
