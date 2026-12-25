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
  { k: 'semcat', l: 'Sem categoria', c: '#9aa5ad', f: b => !b.categoria },
  ...STATUS.map(s => ({ k: s.k, l: s.l, c: s.c, f: b => b.status === s.k })),
  { k: 'favoritos', l: 'Favoritos', f: b => b.favorito },
  { k: 'emprestados', l: 'Emprestados', f: b => !!b.emprestadoPara },
  { k: 'semcapa', l: 'Sem capa', f: b => !b.capa && !b.capaUrl },
  { k: 'incompletos', l: 'Incompletos', f: b => b.pendente || semTitulo(b) }
];
const ORDERS = [['estante', 'Arrumação da estante'], ['recentes', 'Adicionados por último'], ['titulo', 'Título (A–Z)'], ['autor', 'Autor (sobrenome)'], ['ano', 'Ano (mais novo)'], ['nota', 'Melhor avaliados']];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const PALETTE = ['#e8604c', '#f2b134', '#4aa3a8', '#2f3b42', '#f4ecdc', '#ef8f6b', '#2f6b7a', '#d8c3a0', '#86bfae', '#c4453a', '#f6d58e', '#5b6c7a', '#e9a8a0', '#8c5a45', '#6e8f4e', '#3d5a80', '#a3546b', '#8a6fb0', '#e48aa8', '#9fb8c9'];
const LOGO = `<svg class="logo" viewBox="0 0 343.7 100" role="img" aria-label="Ex Libris"><svg width="100" height="100" viewBox="0 0 100 100"><defs><clipPath id="mk"><rect width="100" height="100" rx="24"/></clipPath></defs><g clip-path="url(#mk)"><rect width="100" height="100" rx="24" fill="#1f2a30"/><g transform="translate(0 0) scale(1.0)"><polygon points="34,30 76,72 64,72 34,42" fill="#161f24"/><polygon points="45,38 79,72 70,72 45,47" fill="#161f24"/><polygon points="59,26 105,72 93,72 59,38" fill="#161f24"/><polygon points="73.6,37.2 100,63.6 100,72 82,72 74,64" fill="#161f24"/><polygon points="16,77 84,77 107,100 39,100" fill="#161f24"/><rect x="16" y="72" width="68" height="5" rx="1" fill="#f4ecdc"/><rect x="22" y="30" width="12" height="42" fill="#e8604c"/><rect x="36" y="38" width="9" height="34" fill="#f2b134"/><rect x="47" y="26" width="12" height="46" fill="#f4ecdc"/><rect x="47" y="33" width="12" height="3" fill="#e8604c"/><rect x="47" y="62" width="12" height="2" fill="#4aa3a8"/><rect x="22" y="36" width="12" height="2.5" fill="#f4ecdc" opacity=".9"/><g transform="rotate(20 61 72)"><rect x="61" y="35" width="11" height="37" fill="#4aa3a8"/><rect x="61" y="40" width="11" height="2.5" fill="#f4ecdc"/></g></g></g></svg><g transform="translate(122 72) scale(0.068 -0.068)" fill="currentColor"><path transform="translate(0 0)" d="M285.1373291015625 -12Q208.55133056640625 -12 149.82733154296875 20.189666748046875Q91.10333251953125 52.37933349609375 58.051666259765625 109.94833374023438Q25 167.517333984375 25 243.03466796875Q25 320.7933349609375 57.551666259765625 380.3450012207031Q90.10333251953125 439.89666748046875 148.7066650390625 473.9483337402344Q207.30999755859375 508 285.27532958984375 508Q359.51666259765625 508 416.1716613769531 475.8103332519531Q472.82666015625 443.62066650390625 504.8609924316406 388.3276672363281Q536.8953247070312 333.03466796875 536.8953247070312 262.3453369140625Q536.8953247070312 252.3453369140625 536.5849914550781 239.91433715820312Q536.274658203125 227.48333740234375 534.6539916992188 214.10400390625H123.37799072265625V297.7239990234375H396.79400634765625Q393.79400634765625 343.8973388671875 362.7763366699219 371.4150085449219Q331.7586669921875 398.93267822265625 285.75799560546875 398.93267822265625Q251.44732666015625 398.93267822265625 222.82632446289062 383.65667724609375Q194.205322265625 368.38067626953125 177.60165405273438 337.2080078125Q160.99798583984375 306.03533935546875 160.99798583984375 257.96600341796875V228.72467041015625Q160.99798583984375 189.6893310546875 176.54998779296875 160.79232788085938Q192.10198974609375 131.89532470703125 220.2919921875 116.05032348632812Q248.48199462890625 100.205322265625 283.89599609375 100.205322265625Q319.7586669921875 100.205322265625 344.20733642578125 116.13665771484375Q368.656005859375 132.0679931640625 381.55267333984375 157.9306640625H522.274658203125Q508.0333251953125 110.06866455078125 474.6196594238281 71.58599853515625Q441.20599365234375 33.10333251953125 392.98199462890625 10.551666259765625Q344.75799560546875 -12 285.1373291015625 -12Z"/><path transform="translate(529 0)" d="M5 0 187.55133056640625 248 5 496H153.72198486328125L273.9639892578125 327.34332275390625H277.9639892578125L397.96466064453125 496H546.3073120117188L363.7559814453125 248L546.3073120117188 0H397.96466064453125L277.9639892578125 169.0360107421875H273.9639892578125L153.72198486328125 0Z"/><path transform="translate(1224 0)" d="M45 0V700H182.99798583984375V0Z"/><path transform="translate(1424 0)" d="M40 0V496H177.99798583984375V0Z"/><path transform="translate(1614 0)" d="M354.274658203125 -12Q313.0333251953125 -12 278.7056579589844 0.0Q244.37799072265625 12 217.79165649414062 33.948333740234375Q191.205322265625 55.89666748046875 172.30865478515625 86.93133544921875H168.30865478515625L160.9293212890625 0H45V700H182.99798583984375V432.6199951171875Q207.61865234375 464.27532958984375 250.25665283203125 486.1376647949219Q292.8946533203125 508 350.10198974609375 508Q422.89532470703125 508 475.8436584472656 474.4309997558594Q528.7919921875 440.86199951171875 557.6023254394531 382.3076908842046Q586.4126586914062 323.7533822566905 586.4126586914062 247.82612534110427Q586.4126586914062 172.517333984375 557.6023254394531 113.82766723632812Q528.7919921875 55.13800048828125 476.6668329131737 21.569000244140625Q424.54167363884744 -12 354.274658203125 -12ZM313.79266357421875 101.34332275390625Q353.90861352089723 101.34332275390625 383.815198465359 120.32468252471Q413.7217834098207 139.30604229551375 430.2578948787385 172.16061540083453Q446.79400634765625 205.0151885061553 446.79400634765625 248.9215957179214Q446.79400634765625 292.20733642578125 430.2578948787385 325.2697387695313Q413.7217834098207 358.33214111328124 383.815198465359 377.1150756835938Q353.90861352089723 395.89801025390625 313.79266357421875 395.89801025390625Q274.20599365234375 395.89801025390625 243.774658203125 377.0530090332031Q213.34332275390625 358.2080078125 196.68798828125 325.29572015806684Q180.03265380859375 292.38343250363374 180.03265380859375 248.39838129087937Q180.03265380859375 205.03399658203125 196.68798828125 172.03366088867188Q213.34332275390625 139.0333251953125 243.774658203125 120.18832397460938Q274.20599365234375 101.34332275390625 313.79266357421875 101.34332275390625Z"/><path transform="translate(2197 0)" d="M40 0V496H157.4466552734375L169.170654296875 387.37933349609375H173.170654296875Q195.06732177734375 439.517333984375 221.23965454101562 465.3276672363281Q247.4119873046875 491.13800048828125 281.0843200683594 499.5690002441406Q314.75665283203125 508 356.79132080078125 508V362.27801513671875H319.274658203125Q285.4813232421875 362.27801513671875 258.82598876953125 354.5710144042969Q232.170654296875 346.864013671875 214.34298706054688 330.5880126953125Q196.51531982421875 314.31201171875 187.25665283203125 287.8463439941406Q177.99798583984375 261.38067626953125 177.99798583984375 223.4840087890625V0Z"/><path transform="translate(2531 0)" d="M40 0V496H177.99798583984375V0Z"/><path transform="translate(2721 0)" d="M249.378662109375 -12Q182.9306640625 -12 131.89633178710938 10.051666259765625Q80.86199951171875 32.10333251953125 50.5 70.53433227539062Q20.13800048828125 108.96533203125 15 158.10333251953125H152.51531982421875Q157.27398681640625 140.55133056640625 168.98098754882812 125.1199951171875Q180.68798828125 109.68865966796875 200.42965698242188 100.274658203125Q220.17132568359375 90.86065673828125 247.27532958984375 90.86065673828125Q273.96533203125 90.86065673828125 290.7586669921875 98.25732421875Q307.552001953125 105.65399169921875 315.6383361816406 117.5679931640625Q323.72467041015625 129.48199462890625 323.72467041015625 142.413330078125Q323.72467041015625 160.96533203125 311.5176696777344 171.37933349609375Q299.3106689453125 181.7933349609375 276.0863342285156 189.5693359375Q252.86199951171875 197.3453369140625 221.30999755859375 205.8626708984375Q188.82733154296875 214.8626708984375 155.03433227539062 225.05233764648438Q121.2413330078125 235.24200439453125 93.2586669921875 250.55233764648438Q65.2760009765625 265.8626708984375 48.224334716796875 290.48333740234375Q31.17266845703125 315.10400390625 31.17266845703125 352.3453369140625Q31.17266845703125 395.44866943359375 55.345001220703125 430.8623352050781Q79.517333984375 466.2760009765625 125.29299926757812 487.13800048828125Q171.06866455078125 508 235.378662109375 508Q325.5506591796875 508 379.15399169921875 466.8276672363281Q432.75732421875 425.65533447265625 441.9986572265625 353.517333984375H312.44866943359375Q307.20733642578125 378.138671875 287.15533447265625 391.32867431640625Q267.10333251953125 404.5186767578125 234.99932861328125 404.5186767578125Q200.7919921875 404.5186767578125 182.4986572265625 391.6563415527344Q164.205322265625 378.79400634765625 164.205322265625 360.586669921875Q164.205322265625 346.7933349609375 176.51565551757812 337.2070007324219Q188.82598876953125 327.62066650390625 211.91232299804688 320.60333251953125Q234.9986572265625 313.58599853515625 267.309326171875 304.30999755859375Q321.37799072265625 290.30999755859375 365.0503234863281 274.55133056640625Q408.72265625 258.79266357421875 434.9123229980469 231.29266357421875Q461.10198974609375 203.79266357421875 461.10198974609375 153.06866455078125Q462.10198974609375 105.82733154296875 436.11932373046875 68.46533203125Q410.13665771484375 31.10333251953125 362.67132568359375 9.551666259765625Q315.20599365234375 -12 249.378662109375 -12Z"/><rect x="1464" y="575" width="137.99798583984375" height="185" fill="#e8604c"/><rect x="2571" y="575" width="137.99798583984375" height="170" fill="#f2b134" transform="rotate(-16 2708.9979858398438 575)"/></g></svg>`;

let books = [];
const CFG0 = { tema: 'auto', texto: 'normal', calmo: false, vibrar: true, decor: true, corLombada: 'paleta', abrirEm: 'ultima',
  statusPadrao: 'quero', formatoPadrao: 'Físico', capaAuto: true, exigirCapa: true, lembrarBackup: true, lembreteEmprestimo: 30 };
const FIS0 = { ativo: false, modulos: 3, prateleiras: 5, largura: 80, novaPorCategoria: true, ignorarDigitais: true };
const FX0 = { editora: '', autor: '', tag: '', serie: '', formato: '', notaMin: '0', anoDe: '', anoAte: '' };
let prefs = { ui: { q: '', filtro: 'todos', ordem: 'estante', modo: 'estante', cat: '', fx: { ...FX0 } }, metas: {}, rapido: false, v2: true, cfg: { ...CFG0 }, lastBackup: 0,
  fisica: { ...FIS0 }, drive: { clientId: '', fileId: '', last: 0, auto: true } };
const cfg = () => prefs.cfg || CFG0;
let batch = null; // leva do cadastro em massa: { categoria, status, n }
let backupNag = true;
function applyCfg() {
  const r = document.documentElement, c = cfg();
  if (c.tema === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = c.tema;
  r.dataset.texto = c.texto;
  r.classList.toggle('calm', !!c.calmo || matchMedia('(prefers-reduced-motion: reduce)').matches);
}
const buzz = ms => { if (cfg().vibrar && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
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
  clear() { return this.req('books', 'readwrite', s => s.clear()); },
  putMany(list) { return this.req('books', 'readwrite', s => { let r; for (const b of list) r = s.put(clean(b)); return r; }); },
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
  driveDirty = true;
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
/* título ausente ou que só repete o código: "ISBN 978…", "9788535…" */
const semTitulo = b => { const t = String(b.titulo || '').trim(); return !t || /^(isbn[\s:.-]*)?[\dxX\s.-]{9,}$/i.test(t) || (!!b.isbn && t.replace(/[^\dxX]/gi, '') === b.isbn); };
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
  || coll.compare(norm(a.serie), norm(b.serie)) || (volNum(a.volume) - volNum(b.volume)) || coll.compare(titleKey(a), titleKey(b));
const estanteOrder = () => [...books].sort(cmpEstante);

/* ---------- séries e coleções ---------- */
function roman(s) { const m = { i: 1, v: 5, x: 10, l: 50, c: 100 }; s = s.toLowerCase(); let t = 0; for (let i = 0; i < s.length; i++) { const a = m[s[i]], b = m[s[i + 1]] || 0; t += a < b ? -a : a; } return t; }
function volNum(v) { v = String(v || '').trim(); if (!v) return 0; if (/^\d+$/.test(v)) return +v; if (/^[ivxlc]+$/i.test(v)) return roman(v); return parseInt(v) || 0; }
const VOLKW = '(?:livro|volume|vol\\.?|v\\.|tomo|parte|book)';
function volumeFromTitle(b) {
  let m;
  const sub = String(b.subtitulo || ''), t = String(b.titulo || '');
  if ((m = sub.match(new RegExp('^\\s*' + VOLKW + '\\s*([ivxlc]+|\\d{1,3})\\b', 'i')))) return { base: t, vol: m[1] };
  if ((m = t.match(new RegExp('^(.{3,}?)[\\s,:.\\-–—(]+' + VOLKW + '\\s*([ivxlc]+|\\d{1,3})\\)?(?:\\s*[:\\-–—].*)?$', 'i')))) return { base: m[1], vol: m[2] };
  return null;
}
/* preenche série e número quando o título (ou a ficha / a base) indica; nunca sobrescreve o que você escreveu */
function autoSeries(b) {
  if (b.serie) return false;
  const v = volumeFromTitle(b);
  if (!v) return false;
  const base = v.base.replace(/[\s,:.\-–—(]+$/, '').trim(), curta = base.split(/\s*:\s+/)[0].trim();
  b.serie = curta.length >= 3 ? curta : base;
  if (!b.volume) b.volume = String(volNum(v.vol) || v.vol);
  return true;
}
const serieTxt = b => b.serie ? b.serie + (b.volume ? `, v. ${b.volume}` : '') : '';

/* corrige caixa alta e termos em inglês de um livro já cadastrado (não mexe no que já está em caixa normal) */
function fixTexto(b) {
  const T = window.Texto;
  if (!T) return false;
  const campos = ['titulo', 'subtitulo', 'autores', 'tradutores', 'editora', 'local', 'assuntos', 'categoria', 'serie'];
  const antes = JSON.stringify(campos.map(k => b[k]));
  const ex = [b.autores, b.tradutores];
  for (const k of ['autores', 'tradutores']) if (T.emCaixaAlta(b[k])) b[k] = T.nomes(b[k]);
  if (T.emCaixaAlta(b.titulo)) b.titulo = T.titulo(b.titulo, [b.autores, b.tradutores]);
  if (T.emCaixaAlta(b.subtitulo)) b.subtitulo = T.titulo(b.subtitulo, ex).replace(/^./, c => c.toLocaleLowerCase('pt-BR'));
  if (T.emCaixaAlta(b.serie)) b.serie = T.titulo(b.serie, ex);
  if (T.emCaixaAlta(b.editora)) b.editora = T.editora(b.editora);
  if (T.emCaixaAlta(b.local)) b.local = T.nome(b.local);
  if (b.assuntos) b.assuntos = T.assuntos(b.assuntos);
  if (b.categoria && T.ehIngles(b.categoria)) { const c = T.categoria(b.categoria); if (c) b.categoria = c; }
  return JSON.stringify(campos.map(k => b[k])) !== antes;
}

/* ---------- filtros combinados ---------- */
const tagsOf = b => String(b.tags || '').split(/\s*,\s*/).filter(Boolean);
const uniq = arr => [...new Map(arr.filter(Boolean).map(x => [norm(x), x])).values()].sort((a, b) => coll.compare(a, b));
const fx = () => ({ ...FX0, ...(prefs.ui.fx || {}) });
const fxOn = () => Object.entries(fx()).filter(([k, v]) => v && v !== '0');
function fxPass(b) {
  const f = fx();
  if (f.editora && norm(b.editora) !== norm(f.editora)) return false;
  if (f.autor && !String(b.autores || '').split(/\s*;\s*/).some(a => norm(a) === norm(f.autor))) return false;
  if (f.tag && !tagsOf(b).some(t => norm(t) === norm(f.tag))) return false;
  if (f.serie && norm(b.serie) !== norm(f.serie)) return false;
  if (f.formato && b.formato !== f.formato) return false;
  if (+f.notaMin && (b.nota || 0) < +f.notaMin) return false;
  const y = parseInt(b.ano) || 0;
  if (f.anoDe && (!y || y < +f.anoDe)) return false;
  if (f.anoAte && (!y || y > +f.anoAte)) return false;
  return true;
}
const FXL = { editora: 'Editora', autor: 'Autor', tag: 'Tag', serie: 'Série', formato: 'Formato', notaMin: 'Nota mínima', anoDe: 'A partir de', anoAte: 'Até' };

/* ---------- estante física: módulos e prateleiras ---------- */
const fis = () => ({ ...FIS0, ...(prefs.fisica || {}) });
const espessura = b => { const p = +b.paginas; return p > 0 ? Math.max(.7, p * .0055 + .35) : 2.2; }; // cm, aproximado
let locCache = null, locKey = '';
function locations() {
  const f = fis();
  if (!f.ativo) return null;
  const key = books.length + ':' + books.reduce((a, b) => a + (b.atualizado || 0), 0) + JSON.stringify(f);
  if (locCache && key === locKey) return locCache;
  const loc = new Map(), total = f.modulos * f.prateleiras;
  let s = 0, used = 0, pos = 0, last;
  for (const b of estanteOrder()) {
    if (f.ignorarDigitais && b.formato && b.formato !== 'Físico') continue;
    const w = espessura(b), cat = b.categoria || '';
    if (pos && ((f.novaPorCategoria && cat !== last) || used + w > f.largura)) { s++; used = 0; pos = 0; }
    last = cat;
    if (s >= total) { loc.set(b.id, null); continue; }
    pos++; used += w;
    loc.set(b.id, { mod: Math.floor(s / f.prateleiras) + 1, prat: s % f.prateleiras + 1, pos, shelf: s });
  }
  locCache = loc; locKey = key;
  return loc;
}
function locOf(b) { const l = locations(); return l ? l.get(b.id) : undefined; }
const locText = (l, curto) => l === undefined ? '' : !l ? 'Sem espaço na estante física' : curto ? `M${l.mod} · P${l.prat} · ${l.pos}º` : `Módulo ${l.mod} · prateleira ${l.prat} · ${l.pos}º livro`;

/* ---------- empréstimos ---------- */
const diasDesde = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? Math.floor((Date.now() - new Date(+m[1], +m[2] - 1, +m[3])) / 864e5) : 0; };
const atrasados = () => { const n = +cfg().lembreteEmprestimo; return n ? books.filter(b => b.emprestadoPara && b.emprestadoEm && diasDesde(b.emprestadoEm) >= n) : []; };
function waLink(b) {
  const nome = String(b.emprestadoPara || '').trim().split(/\s+/)[0];
  const msg = `Oi, ${nome}! Tudo bem? Lembrei do livro “${b.titulo}”, que te emprestei${b.emprestadoEm ? ' em ' + fmtDate(b.emprestadoEm) : ''}. Quando puder, me devolve? Obrigado!`;
  let fone = String(b.emprestadoFone || '').replace(/\D/g, '');
  if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
  return `https://wa.me/${fone}?text=${encodeURIComponent(msg)}`;
}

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
function snap(h) { // aproxima a cor da capa da paleta chapada da estante
  const [r, g, b] = hex2rgb(h);
  let best = PALETTE[0], bd = 1e9;
  for (const c of PALETTE) { const [R, G, B] = hex2rgb(c), rm = (r + R) / 2; const d = (2 + rm / 256) * (r - R) ** 2 + 4 * (g - G) ** 2 + (2 + (255 - rm) / 256) * (b - B) ** 2; if (d < bd) { bd = d; best = c; } }
  return best;
}
const spineColor = b => b.cor || (b.corAuto && b.corAuto[0] === '#' ? (cfg().corLombada === 'capa' ? b.corAuto : snap(b.corAuto)) : PALETTE[hue(b.id + (b.titulo || '')) % PALETTE.length]);

function newBook(data = {}) {
  return {
    id: uid(), isbn: '', titulo: '', subtitulo: '', autores: '', entrada: '', tradutores: '', editora: '', local: '', ano: '',
    edicao: '', paginas: '', idioma: '', serie: '', volume: '', assuntos: '', cdd: '', cdu: '', sinopse: '', capaUrl: '', capa: '',
    categoria: '', cor: '', corAuto: '',
    formato: cfg().formatoPadrao || 'Físico', estante: '', status: cfg().statusPadrao || 'quero', paginaAtual: '', inicio: '', fim: '', nota: 0, favorito: false,
    releituras: 0, historico: [], tags: '', comentarios: '', citacoes: [], emprestadoPara: '', emprestadoEm: '', emprestadoFone: '',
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
      b.corAuto = c ? tone(c) : 'x';  // a cor final é aproximada da paleta em spineColor
      await store.put(b).catch(() => {});
      if (c) $$(`[data-id="${b.id}"]`).forEach(el => { const k = spineColor(b); el.style.setProperty('--c', k); el.style.setProperty('--c2', shade(k, -.28)); el.style.setProperty('--t', textOn(k)); });
      pumpColor();
    });
  }
}

/* ---------- roteamento ---------- */
function route() {
  stopScanner(); closePeek(); closeCamera(); removeAZ();
  if (selMode) { selMode = false; sel.clear(); $$('.selbar').forEach(x => x.remove()); }
  const h = decodeURIComponent(location.hash.slice(1)) || 'biblioteca';
  if (h !== 'escanear') batch = null;
  if (h !== 'pendencias') pend = null;
  let m;
  if ((m = h.match(/^livro-(.+)$/))) viewBook(m[1]);
  else if ((m = h.match(/^editar-(.+)$/))) viewEdit(books.find(b => b.id === m[1]), true);
  else if (h === 'adicionar') viewAdd();
  else if (h === 'escanear') viewScan();
  else if (h === 'ficha') viewOcr();
  else if (h === 'novo') viewEdit(draft, false);
  else if (h === 'painel') viewPanel();
  else if (h === 'ajustes') viewSettings();
  else if (h === 'conferir') viewScan('conferir');
  else if (h === 'mapa') viewMap();
  else if (h === 'pendencias') viewPend();
  else viewLibrary();
  const tab = h === 'painel' || h === 'ajustes' || h === 'mapa' ? 'painel' : (h === 'biblioteca' || h.startsWith('livro-')) ? 'biblioteca' : '';
  $$('.nav [data-nav]').forEach(a => a.dataset.nav === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const nonav = /^(escanear|conferir|novo|ficha|editar-|pendencias)/.test(h);
  $('.nav').classList.toggle('hide', nonav);
  document.body.classList.toggle('nonav', nonav);
  if (h === 'biblioteca') requestAnimationFrame(() => window.scrollTo(0, libScroll)); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if ($('#results')) libScroll = window.scrollY; route(); });

/* ---------- busca nas anotações ---------- */
const notasDe = b => [...(b.citacoes || []).map(q => ['Citação' + (q.pagina ? ', p. ' + q.pagina : ''), q.texto]), ['Comentário', b.comentarios], ['Sinopse', b.sinopse]].filter(x => x[1]);
const notasCache = new Map(); // texto já normalizado, refeito só quando o livro muda
function notasNorm(b) {
  const c = notasCache.get(b.id);
  if (c && c.em === b.atualizado) return c.t;
  const t = norm(notasDe(b).map(x => x[1]).join(' '));
  notasCache.set(b.id, { em: b.atualizado, t });
  return t;
}
const catalogoNorm = b => norm([b.titulo, b.subtitulo, b.autores, entradaDe(b), b.tradutores, b.editora, b.isbn, b.tags, b.assuntos, b.serie, b.estante, b.categoria, b.emprestadoPara].join(' '));
const termosBusca = () => norm(prefs.ui.q).split(/\s+/).filter(Boolean);
/* quando o termo só aparece nas anotações, mostra o pedaço do texto em que ele está */
function achadoHTML(b, terms) {
  if (!terms.length) return '';
  const cat = catalogoNorm(b), t = terms.find(x => !cat.includes(x));
  if (!t) return '';
  for (const [onde, texto] of notasDe(b)) {
    const cs = [...String(texto).normalize('NFC').replace(/\s+/g, ' ')];
    const i = cs.map(c => c.normalize('NFD').charAt(0).toLowerCase()).join('').indexOf(t);
    if (i < 0) continue;
    const de = Math.max(0, i - 40), ate = Math.min(cs.length, i + t.length + 60), p = (x, y) => esc(cs.slice(x, y).join(''));
    return `<div class="ba achado" style="white-space:normal"><b>${esc(onde)}:</b> ${de ? '…' : ''}${p(de, i)}<mark>${p(i, i + t.length)}</mark>${p(i + t.length, ate)}${ate < cs.length ? '…' : ''}</div>`;
  }
  return '';
}

/* ---------- estante: filtros e ordem ---------- */
function filtered() {
  const ui = prefs.ui;
  const F = FILTERS.find(f => f.k === ui.filtro) || FILTERS[0];
  const terms = termosBusca();
  const list = books.filter(b => {
    if (!F.f(b)) return false;
    if (ui.cat === '__sem' ? !!b.categoria : ui.cat && (b.categoria || '') !== ui.cat) return false;
    if (!fxPass(b)) return false;
    if (!terms.length) return true;
    const hay = catalogoNorm(b) + ' ' + notasNorm(b);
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
  if (b.emprestadoPara) return `<span class="st" style="--c:var(--red)"><i></i>Com ${esc(b.emprestadoPara)}</span>`;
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
  const c = spineColor(b), au = (b.autores || '').split(/\s*;\s*/).join(', ');
  const cls = ['spine', 's' + (d.hs % 6), b.emprestadoPara ? 'away' : '', b.status === 'abandonado' ? 'faded' : ''].join(' ');
  return `<button class="${cls}" data-id="${b.id}" style="--w:${d.w}px;--h:${d.h}px;--c:${c};--c2:${shade(c, -.22)};--l:${lum(c) > .36 ? shade(c, -.3) : shade(c, .55)}" aria-label="${esc(b.titulo)}${au ? ', de ' + esc(au) : ''}">${b.status === 'lendo' && !b.emprestadoPara ? '<i class="rib"></i>' : ''}${b.favorito ? '<i class="fav"></i>' : ''}</button>`;
}
/* balãozinho com título e autor ao passar o dedo (ou o mouse) pelas lombadas */
const tip = (() => {
  let el = null, timer;
  return {
    show(s) {
      clearTimeout(timer);
      const b = books.find(x => x.id === s.dataset.id);
      if (!b) return;
      if (!el) { el = document.createElement('div'); el.className = 'tip'; el.setAttribute('role', 'tooltip'); document.body.append(el); }
      el.innerHTML = `<b>${esc(b.titulo || 'Sem título')}</b>${b.autores ? `<span>${esc(b.autores.split(/\s*;\s*/).join(', '))}</span>` : ''}${b.emprestadoPara ? `<span>Emprestado para ${esc(b.emprestadoPara)}</span>` : ''}${locOf(b) !== undefined ? `<span>${esc(locText(locOf(b), true))}</span>` : ''}`;
      $$('.spine.hot').forEach(x => x !== s && x.classList.remove('hot'));
      s.classList.add('hot');
      const r = s.getBoundingClientRect(), w = el.offsetWidth, x = r.left + r.width / 2;
      const cx = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, x));
      const below = r.top < el.offsetHeight + 30;
      el.classList.toggle('below', below);
      el.style.left = cx + 'px';
      el.style.top = (below ? r.bottom + 14 : r.top - 22) + 'px';
      el.style.setProperty('--ax', (x - cx) + 'px');
    },
    hide(ms = 0) {
      clearTimeout(timer);
      timer = setTimeout(() => { if (el) el.remove(); el = null; $$('.spine.hot').forEach(x => x.classList.remove('hot')); }, ms);
    }
  };
})();
window.addEventListener('scroll', () => tip.hide(), { passive: true });
function bindShelfTouch(box) {
  let last = null;
  box.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const s = e.target.closest('.spine'); if (s) tip.show(s); } });
  box.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.spine'))) tip.hide(); });
  box.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const s = e.target.closest('.spine'); last = s; if (s) tip.show(s); });
  box.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') return;
    const el = document.elementFromPoint(e.clientX, e.clientY), s = el && el.closest('.spine');
    if (s && s !== last) { last = s; tip.show(s); buzz(4); }
  });
  ['pointerup', 'pointercancel'].forEach(t => box.addEventListener(t, e => { if (e.pointerType !== 'mouse') { last = null; tip.hide(1400); } }));
}
function renderShelf(list, box) {
  const W = box.clientWidth || 360;
  const k = W < 420 ? .84 : W < 640 ? .93 : 1;
  const H = W < 420 ? 150 : 176;
  const inner = W - 32 - 6;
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
    if (cfg().decor && fits.length && left >= 56) tail = decorSVG(fits[hue(i + (r.items.find(x => x.b) || {}).b.id) % fits.length]);
    const items = r.items.map((it, j) => {
      if (it.end) return '<span class="bookend" aria-hidden="true"></span>';
      let s = spineHTML(it.b, it.d);
      if (!tail && left > 26 && j === r.items.length - 1) s = s.replace('class="spine ', 'class="spine lean ');
      return s;
    }).join('');
    const tags = r.tags.map(t => `<span class="tag" style="left:${9 + t.x}px">${esc(t.cat)}</span>`).join('');
    return `<div class="shelf"><div class="row" style="--rh:${H + 14}px">${items}${tail}</div><div class="plank">${tags}</div></div>`;
  }).join('');
  box.innerHTML = `<div class="case">${html}</div>`;
  list.forEach(wantColor);
}

/* toque numa lombada: o livro "sai" da prateleira */
function closePeek() { tip.hide(); $$('.peek').forEach(p => p.remove()); $$('.spine.up').forEach(s => s.classList.remove('up')); }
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
    ${locOf(b) !== undefined ? `<div class="ba loc">${icon('pin')}${esc(locText(locOf(b), true))}</div>` : ''}
    <div class="btns" style="margin-top:10px"><a class="btn pri sm" href="#livro-${b.id}">Abrir ficha</a></div></div>
    <button class="iconbtn x" aria-label="Fechar">${icon('x')}</button>`;
  p.querySelector('.x').onclick = closePeek;
  document.body.append(p);
}
document.addEventListener('click', e => { if ($('.peek') && !e.target.closest('.peek,.spine')) closePeek(); });

/* ---------- tela da estante ---------- */
const EMPTY_ART = `<svg viewBox="0 0 320 200" width="300" role="img" aria-label="Estante vazia" style="max-width:100%;border-radius:28px">
  <rect width="320" height="200" fill="var(--mint)"/>
  <polygon points="40,150 280,150 330,200 90,200" fill="var(--mint-sh)"/>
  <polygon points="86,62 174,150 120,150 86,116" fill="var(--mint-sh)"/><polygon points="132,70 212,150 164,150 132,118" fill="var(--mint-sh)"/>
  <rect x="62" y="56" width="24" height="94" fill="#e8604c"/><rect x="62" y="66" width="24" height="3" fill="#f4ecdc"/>
  <rect x="88" y="74" width="18" height="76" fill="#f2b134"/><rect x="108" y="62" width="24" height="88" fill="#f4ecdc"/><rect x="108" y="72" width="24" height="5" fill="#e8604c"/>
  <rect x="134" y="80" width="16" height="70" fill="#2f3b42"/><g transform="rotate(16 152 150)"><rect x="152" y="70" width="20" height="80" fill="#4aa3a8"/></g>
  <g transform="translate(222 80)">${DECOR[0].s}</g>
  <rect x="40" y="150" width="240" height="8" rx="1" fill="var(--shelf)"/></svg>`;

function viewLibrary() {
  const ui = prefs.ui;
  const hdr = `<header class="top"><div class="brand"><h1 class="vh">Ex Libris</h1>${LOGO}<span style="display:flex;gap:8px;align-items:center">
    <a class="iconbtn" href="#conferir" aria-label="Já tenho este livro?" title="Já tenho este livro?">${icon('check')}</a>
    <a class="iconbtn" href="#ajustes" aria-label="Ajustes">${icon('gear')}</a></span></div>`;
  if (!books.length) {
    app.innerHTML = `${hdr}</header>
      <div class="empty">${EMPTY_ART}<h2 style="margin-top:14px">Sua estante começa aqui</h2>
      <p class="mute">Aponte a câmera para o código de barras e o livro chega com ficha, capa e lugar certo na prateleira.</p>
      <div class="btns" style="justify-content:center;margin-top:18px"><a class="btn pri" href="#escanear">${icon('barcode')}Escanear o primeiro livro</a>
      <button class="btn" id="restoreEmpty">${icon('up')}Restaurar backup</button></div></div>`;
    $('#restoreEmpty').onclick = () => $('#pickBackup').click();
    return;
  }
  const counts = Object.fromEntries(FILTERS.map(f => [f.k, books.filter(f.f).length]));
  const cats = catsInUse(), on = fxOn();
  app.innerHTML = `${hdr}
    <label class="search">${icon('search')}<input id="q" type="search" placeholder="Buscar em ${books.length.toLocaleString('pt-BR')} ${books.length === 1 ? 'livro' : 'livros'}…" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar na estante"></label>
    <div class="chips" role="group" aria-label="Filtrar">${FILTERS.filter(f => f.k === 'todos' || counts[f.k] || ui.filtro === f.k)
      .map(f => `<button class="chip" data-f="${f.k}" aria-pressed="${ui.filtro === f.k}"${f.c ? ` style="--c:${f.c}"` : ''}>${f.c ? '<i></i>' : ''}${f.l} <b>${counts[f.k]}</b></button>`).join('')}</div></header>
    <div class="tools">
      <div class="seg3" role="group" aria-label="Visualização">
        <button data-modo="estante" aria-pressed="${ui.modo === 'estante'}">${icon('shelf')}Estante</button>
        <button data-modo="grade" aria-pressed="${ui.modo === 'grade'}">${icon('grid')}Capas</button>
        <button data-modo="lista" aria-pressed="${ui.modo === 'lista'}">${icon('rows')}Lista</button></div>
      <select class="sel" id="ordem" aria-label="Ordenar">${ORDERS.map(([k, l]) => `<option value="${k}"${ui.ordem === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      ${cats.length ? `<select class="sel" id="catSel" aria-label="Categoria"><option value="">Todas as categorias</option>${counts.semcat ? `<option value="__sem"${ui.cat === '__sem' ? ' selected' : ''}>Sem categoria (${counts.semcat})</option>` : ''}${cats.map(([c, n]) => `<option value="${esc(c)}"${ui.cat === c ? ' selected' : ''}>${esc(c)} (${n})</option>`).join('')}</select>` : ''}
      <button class="btn sm${on.length ? ' ink' : ''}" id="fxBtn">${icon('filter')}Filtros${on.length ? ' · ' + on.length : ''}</button>
      <button class="btn sm" id="selBtn">${icon('select')}Selecionar</button>
    </div>
    ${on.length ? `<div class="fxpills">${on.map(([k, v]) => `<button class="chip on" data-fxoff="${k}">${FXL[k]}: ${esc(k === 'notaMin' ? v + '★' : v)} ${icon('x')}</button>`).join('')}<button class="chip" data-fxoff="*">Limpar filtros</button></div>` : ''}
    ${loanNagHTML()}${nagHTML()}${driveNagHTML()}<div id="results"></div>`;
  renderResults();
  if ($('#nagBak')) { $('#nagBak').onclick = exportBackup; $('#nagLater').onclick = () => { backupNag = false; $('#nag').remove(); }; }
  if ($('#loanSee')) { $('#loanSee').onclick = () => { ui.filtro = 'emprestados'; ui.modo = 'lista'; savePrefs(); viewLibrary(); }; $('#loanLater').onclick = () => { loanNag = false; $('#loanNag').remove(); }; }
  if ($('#drvSync')) $('#drvSync').onclick = () => driveBackup(true).then(() => { toast('Backup salvo no Google Drive.'); const n = $('#drvNag'); if (n) n.remove(); }).catch(e => toast('Drive: ' + e.message, 4000));
  let t;
  $('#q').addEventListener('input', e => { ui.q = e.target.value; clearTimeout(t); t = setTimeout(() => { renderResults(); savePrefs(); }, 160); });
  $$('.chips .chip').forEach(c => c.onclick = () => { ui.filtro = c.dataset.f; $$('.chips .chip').forEach(x => x.setAttribute('aria-pressed', x === c)); renderResults(); savePrefs(); });
  $('#ordem').onchange = e => { ui.ordem = e.target.value; renderResults(); savePrefs(); };
  if ($('#catSel')) $('#catSel').onchange = e => { ui.cat = e.target.value; renderResults(); savePrefs(); };
  $$('[data-modo]').forEach(bn => bn.onclick = () => { ui.modo = bn.dataset.modo; $$('[data-modo]').forEach(x => x.setAttribute('aria-pressed', x === bn)); renderResults(); savePrefs(); });
  $('#fxBtn').onclick = async () => { const r = await filterSheet(); if (r) { ui.fx = r; savePrefs(); viewLibrary(); } };
  $$('[data-fxoff]').forEach(c => c.onclick = () => { const k = c.dataset.fxoff; ui.fx = k === '*' ? { ...FX0 } : { ...fx(), [k]: k === 'notaMin' ? '0' : '' }; savePrefs(); viewLibrary(); });
  $('#selBtn').onclick = () => startSelect();
  const box = $('#results');
  box.addEventListener('click', e => {
    const s = e.target.closest('.spine');
    if (s) { e.preventDefault(); openPeek(s); return; }
    const it = e.target.closest('[data-pick]');
    if (it && (selMode || suppressClick)) { e.preventDefault(); if (!suppressClick) togglePick(it.dataset.pick); suppressClick = false; }
  });
  box.addEventListener('contextmenu', e => { if (e.target.closest('[data-pick]')) e.preventDefault(); });
  let lp = null;
  box.addEventListener('pointerdown', e => {
    const it = e.target.closest('[data-pick]');
    if (!it || selMode) return;
    clearTimeout(lp);
    lp = setTimeout(() => { suppressClick = true; buzz(25); startSelect(it.dataset.pick); }, 480);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach(ev => box.addEventListener(ev, e => { if (ev !== 'pointermove' || Math.abs(e.movementY) > 3 || Math.abs(e.movementX) > 3) clearTimeout(lp); }));
  bindShelfTouch(box);
  let lastW = box.clientWidth;
  const ro = new ResizeObserver(() => { if (!box.isConnected) { ro.disconnect(); return; } if (prefs.ui.modo === 'estante' && Math.abs(box.clientWidth - lastW) > 8) { lastW = box.clientWidth; renderResults(); } });
  ro.observe(box);
  if (selMode) showSelBar();
}
function renderResults() {
  const list = filtered(), box = $('#results');
  if (!box) return;
  closePeek(); removeAZ();
  if (!list.length) { box.innerHTML = `<p class="mute" style="padding:30px 0;text-align:center">Nenhum livro com esse filtro${prefs.ui.q ? ` para “${esc(prefs.ui.q)}”` : ''}.</p>`; return; }
  const mode = selMode && prefs.ui.modo === 'estante' ? 'lista' : prefs.ui.modo, grouped = prefs.ui.ordem === 'estante';
  if (mode === 'estante') {
    if (fis().ativo && grouped) renderPhysical(box, list); else renderShelf(list, box);
    return;
  }
  const groups = [];
  for (const b of list) {
    const c = grouped ? (b.categoria || 'Sem categoria') : '';
    if (!groups.length || groups[groups.length - 1].c !== c) groups.push({ c, items: [] });
    groups[groups.length - 1].items.push(b);
  }
  const az = prefs.ui.ordem === 'titulo' || prefs.ui.ordem === 'autor';
  const letterOf = b => { const k = (prefs.ui.ordem === 'titulo' ? titleKey(b) : norm(entradaDe(b)) || titleKey(b)).charAt(0).toUpperCase(); return /[A-Z]/.test(k) ? k : '#'; };
  const seen = new Set();
  const azAttr = b => { if (!az) return ''; const l = letterOf(b); if (seen.has(l)) return ''; seen.add(l); return ` data-az="${l}"`; };
  const loc = locations(), terms = termosBusca();
  let n = 0;
  box.innerHTML = groups.map(g => (g.c ? `<h3 class="cathead">${esc(g.c)} <span>${g.items.length}</span></h3>` : '') + (mode === 'lista'
    ? `<div class="list">${g.items.map(b => `<a class="lrow${sel.has(b.id) ? ' picked' : ''}" href="#livro-${b.id}" data-pick="${b.id}"${azAttr(b)}><span class="n">${grouped ? ++n : ''}</span>${cover(b)}<div><div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(entradaDe(b) || b.autores)}${b.ano ? ' · ' + esc(b.ano) : ''}${serieTxt(b) ? ' · ' + esc(serieTxt(b)) : ''}</div>${loc && loc.has(b.id) ? `<div class="ba loc">${icon('pin')}${esc(locText(loc.get(b.id), true))}</div>` : ''}${achadoHTML(b, terms)}${statusLine(b)}</div><span class="stars-s">${b.nota ? '★'.repeat(b.nota) : ''}</span></a>`).join('')}</div>`
    : `<div class="grid">${g.items.map(b => `<a class="book${sel.has(b.id) ? ' picked' : ''}" href="#livro-${b.id}" data-pick="${b.id}"${azAttr(b)}>${cover(b)}<div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(firstAuthor(b))}</div>${statusLine(b, true)}</a>`).join('')}</div>`)).join('');
  if (az && seen.size > 3) buildAZ([...seen]);
  list.slice(0, 400).forEach(wantColor);
}

/* rola até um elemento e corrige depois que a página termina de desenhar o que estava fora da tela */
function scrollToEl(el, off = 150) {
  const y = () => el.getBoundingClientRect().top + window.scrollY - off;
  window.scrollTo(0, y());
  requestAnimationFrame(() => { window.scrollTo(0, y()); setTimeout(() => window.scrollTo(0, y()), 80); setTimeout(() => window.scrollTo(0, y()), 220); });
}
/* ---------- índice A–Z ---------- */
function removeAZ() { $$('.az').forEach(x => x.remove()); }
function buildAZ(letters) {
  const nav = document.createElement('nav');
  nav.className = 'az'; nav.setAttribute('aria-label', 'Índice alfabético');
  nav.innerHTML = letters.map(l => `<b data-l="${l}">${l}</b>`).join('');
  document.body.append(nav);
  const jump = (x, y) => {
    const el = document.elementFromPoint(x, y), l = el && el.dataset && el.dataset.l;
    if (!l) return;
    const t = $(`[data-az="${l}"]`);
    if (t) { scrollToEl(t); $$('.az b').forEach(b => b.classList.toggle('on', b === el)); }
  };
  nav.addEventListener('pointerdown', e => { nav.setPointerCapture(e.pointerId); jump(e.clientX, e.clientY); });
  nav.addEventListener('pointermove', e => { if (e.buttons || e.pointerType !== 'mouse') jump(e.clientX, e.clientY); });
}

/* ---------- estante física desenhada ---------- */
function renderPhysical(box, list) {
  const f = fis(), loc = locations();
  const filtering = list.length !== books.length;
  const hits = new Set(list.map(b => b.id));
  const W = box.clientWidth || 360, inner = W - 38, sc = inner / f.largura, H = W < 420 ? 128 : 156;
  const shelves = Array.from({ length: f.modulos * f.prateleiras }, () => []), fora = [];
  for (const b of estanteOrder()) { if (!loc.has(b.id)) continue; const l = loc.get(b.id); if (l) shelves[l.shelf].push(b); else fora.push(b); }
  let html = '';
  if (filtering) {
    const found = list.filter(b => loc.get(b.id)).slice(0, 6);
    html += `<div class="note"><b>${list.length} ${list.length === 1 ? 'livro encontrado' : 'livros encontrados'}</b>, destacados na estante.${found.length ? `<ul class="rank" style="margin-top:8px">${found.map(b => `<li><a href="#" data-goto="${b.id}">${esc(b.titulo)}</a><span class="mute small">${esc(locText(loc.get(b.id), true))}</span></li>`).join('')}</ul>` : ''}</div>`;
  }
  for (let m = 0; m < f.modulos; m++) {
    html += `<h3 class="modhead">Módulo ${m + 1}</h3><div class="case">`;
    for (let p = 0; p < f.prateleiras; p++) {
      const sh = shelves[m * f.prateleiras + p];
      const items = sh.map(b => {
        const d = spineDims(b, H, 1); d.w = Math.max(3, Math.round(espessura(b) * sc));
        const s = spineHTML(b, d);
        return filtering ? s.replace('class="spine ', `class="spine ${hits.has(b.id) ? 'hit' : 'dim'} `) : s;
      }).join('');
      html += `<div class="shelf"><div class="row" style="--rh:${H + 14}px">${items}</div><div class="plank"><span class="tag" style="left:9px">Prateleira ${p + 1}${sh.length ? ' · ' + sh.length : ''}</span></div></div>`;
    }
    html += '</div>';
  }
  if (fora.length) html += `<div class="note warn" style="margin-top:14px">${fora.length} ${fora.length === 1 ? 'livro não coube' : 'livros não couberam'} nas prateleiras configuradas. Aumente os módulos ou as prateleiras em Ajustes.</div>`;
  box.innerHTML = html;
  $$('[data-goto]', box).forEach(a => a.onclick = e => { e.preventDefault(); const sp = $(`.spine[data-id="${a.dataset.goto}"]`, box); if (sp) { scrollToEl(sp, innerHeight / 2 - 60); setTimeout(() => openPeek(sp), 450); } });
  if (filtering && prefs.ui.q) { const first = $('.spine.hit', box); if (first) setTimeout(() => scrollToEl(first, innerHeight / 2 - 60), 80); }
  list.slice(0, 400).forEach(wantColor);
}

/* ---------- filtros ---------- */
function filterSheet() {
  return new Promise(res => {
    const f = fx();
    const opt = (k, vals, label) => `<label class="f"><span>${label}</span><select class="in" name="${k}"><option value="">Qualquer</option>${vals.map(v => `<option value="${esc(v)}"${norm(v) === norm(f[k]) ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`;
    const autores = uniq(books.flatMap(b => String(b.autores || '').split(/\s*;\s*/)));
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>Filtros</h3><p class="small mute">Valem junto com a busca, a situação e a categoria.</p><form>
      ${opt('autor', autores, 'Autor')}${opt('editora', uniq(books.map(b => b.editora)), 'Editora')}
      ${opt('serie', uniq(books.map(b => b.serie)), 'Série / coleção')}${opt('tag', uniq(books.flatMap(tagsOf)), 'Tag')}
      <div class="two">${opt('formato', ['Físico', 'E-book', 'Audiolivro'], 'Formato')}
        <label class="f"><span>Nota mínima</span><select class="in" name="notaMin">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}"${+f.notaMin === n ? ' selected' : ''}>${n ? '★'.repeat(n) + ' ou mais' : 'Qualquer'}</option>`).join('')}</select></label></div>
      <div class="two"><label class="f"><span>Ano a partir de</span><input class="in" name="anoDe" inputmode="numeric" value="${esc(f.anoDe)}" placeholder="1990"></label>
        <label class="f"><span>Ano até</span><input class="in" name="anoAte" inputmode="numeric" value="${esc(f.anoAte)}" placeholder="2026"></label></div>
      <div class="btns" style="flex-direction:column"><button class="btn pri wide">Aplicar</button><button type="button" class="btn wide" data-k="clear">Limpar filtros</button><button type="button" class="btn ghost wide" data-k="cancel">Cancelar</button></div></form></div>`;
    document.body.append(s);
    $('form', s).onsubmit = e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); s.remove(); res({ ...FX0, ...v }); };
    s.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { s.remove(); res(k.dataset.k === 'clear' ? { ...FX0 } : null); } else if (e.target === s) { s.remove(); res(null); } });
  });
}

/* ---------- avisos na estante ---------- */
let loanNag = true;
function loanNagHTML() {
  const late = loanNag ? atrasados() : [];
  if (!late.length) return '';
  const b = late[0];
  const txt = late.length === 1 ? `${esc(b.emprestadoPara)} está com “${esc(b.titulo)}” há ${diasDesde(b.emprestadoEm)} dias.` : `${late.length} empréstimos passaram de ${cfg().lembreteEmprestimo} dias.`;
  return `<div class="note warn" id="loanNag">${icon('hand')} ${txt}<div class="btns" style="margin-top:10px">${late.length === 1 ? `<a class="btn sm ink" href="${esc(waLink(b))}" target="_blank" rel="noopener">${icon('chat')}Lembrar pelo WhatsApp</a>` : ''}<button class="btn sm${late.length === 1 ? '' : ' ink'}" id="loanSee">Ver empréstimos</button><button class="btn sm ghost" id="loanLater">Depois</button></div></div>`;
}

/* ---------- seleção e edição em lote ---------- */
const sel = new Set();
let selMode = false, suppressClick = false;
function startSelect(id) {
  selMode = true;
  if (id) sel.add(id);
  if (prefs.ui.modo === 'estante') toast('Na seleção, a estante aparece em lista.', 2200);
  renderResults(); showSelBar();
}
function endSelect() { selMode = false; sel.clear(); $$('.selbar').forEach(x => x.remove()); $('.nav').classList.remove('hide'); renderResults(); }
function togglePick(id) {
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  $$(`[data-pick="${id}"]`).forEach(el => el.classList.toggle('picked', sel.has(id)));
  showSelBar();
}
function showSelBar() {
  let bar = $('.selbar');
  if (!bar) { bar = document.createElement('div'); bar.className = 'selbar'; document.body.append(bar); }
  $('.nav').classList.add('hide');
  const n = sel.size;
  bar.innerHTML = `<div class="selhead"><button class="iconbtn" id="selX" aria-label="Sair da seleção">${icon('x')}</button><b>${n} ${n === 1 ? 'selecionado' : 'selecionados'}</b><button class="btn sm ghost" id="selAll">Selecionar todos (${filtered().length})</button></div>
    <div class="selacts"><button class="btn sm" data-a="cat"${n ? '' : ' disabled'}>Categoria</button><button class="btn sm" data-a="st"${n ? '' : ' disabled'}>Situação</button><button class="btn sm" data-a="serie"${n ? '' : ' disabled'}>Série</button><button class="btn sm" data-a="mais"${n ? '' : ' disabled'}>Mais…</button></div>`;
  $('#selX').onclick = endSelect;
  $('#selAll').onclick = () => { filtered().forEach(b => sel.add(b.id)); renderResults(); showSelBar(); };
  $$('[data-a]', bar).forEach(bt => bt.onclick = () => bulk(bt.dataset.a));
}
async function bulk(a) {
  const list = books.filter(b => sel.has(b.id));
  const n = list.length;
  if (!n) return;
  const apply = async (fn, msg) => { for (const b of list) { fn(b); await save(b); } toast(msg.replace('#', n), 2600); endSelect(); };
  if (a === 'cat') {
    const r = await catPick(`Categoria para ${n} ${n === 1 ? 'livro' : 'livros'}`);
    if (r !== null) await apply(b => { b.categoria = r; }, r ? `Categoria “${r}” aplicada a # livros.` : 'Categoria removida de # livros.');
  } else if (a === 'st') {
    const k = await ask(`<h3>Situação de ${n} ${n === 1 ? 'livro' : 'livros'}</h3>`, [...STATUS.map(x => [x.k, x.l]), ['cancel', 'Cancelar', 'ghost']]);
    if (ST[k]) await apply(b => { b.status = k; if (k === 'lido' && !b.fim) b.fim = today(); }, `# livros marcados como “${ST[k].l}”.`);
  } else if (a === 'serie') {
    const r = await formSheet({ titulo: 'Série ou coleção', texto: `Para os ${n} livros selecionados. Deixe o número em branco para numerar na ordem de título.`, campos: [{ name: 'serie', label: 'Nome da série / coleção', value: list[0].serie, req: true }, { name: 'num', label: 'Numerar automaticamente (1, 2, 3…)?', value: 'sim', ph: 'sim ou não' }], ok: 'Aplicar' });
    if (r && !r._acao) {
      const ordered = [...list].sort((x, y) => volNum(x.volume) - volNum(y.volume) || coll.compare(titleKey(x), titleKey(y)));
      const numerar = /^s/i.test(r.num || '');
      for (const [i, b] of ordered.entries()) { b.serie = r.serie.trim(); if (numerar) b.volume = String(i + 1); await save(b); }
      toast(`Série “${r.serie}” aplicada a ${n} livros.`); endSelect();
    }
  } else if (a === 'mais') {
    const k = await ask(`<h3>${n} ${n === 1 ? 'livro' : 'livros'}</h3>`, [['tag', icon('pen') + 'Adicionar tag'], ['onde', icon('pin') + 'Definir “Onde fica”'], ['fmt', 'Mudar formato'], ['fav', icon('heart') + 'Marcar como favoritos'], ['unfav', 'Tirar dos favoritos'], ['del', icon('trash') + 'Excluir', 'danger'], ['cancel', 'Cancelar', 'ghost']]);
    if (k === 'tag') { const r = await formSheet({ titulo: 'Adicionar tag', campos: [{ name: 't', label: 'Tag', req: true, ph: 'clube do livro, TCC…' }], ok: 'Adicionar' }); if (r && r.t) await apply(b => { const ts = tagsOf(b); if (!ts.some(x => norm(x) === norm(r.t))) ts.push(r.t.trim()); b.tags = ts.join(', '); }, `Tag “${r.t}” adicionada a # livros.`); }
    if (k === 'onde') { const r = await formSheet({ titulo: 'Onde fica', campos: [{ name: 'o', label: 'Lugar', req: true, ph: 'Sala, módulo 2' }], ok: 'Aplicar' }); if (r && r.o) await apply(b => { b.estante = r.o.trim(); }, 'Lugar definido para # livros.'); }
    if (k === 'fmt') { const f = await ask('<h3>Formato</h3>', [['Físico', 'Físico'], ['E-book', 'E-book'], ['Audiolivro', 'Audiolivro'], ['cancel', 'Cancelar', 'ghost']]); if (f !== 'cancel') await apply(b => { b.formato = f; }, `# livros agora em ${f}.`); }
    if (k === 'fav') await apply(b => { b.favorito = true; }, '# livros nos favoritos.');
    if (k === 'unfav') await apply(b => { b.favorito = false; }, '# livros fora dos favoritos.');
    if (k === 'del' && (await ask(`<h3>Excluir ${n} ${n === 1 ? 'livro' : 'livros'}?</h3><p>Fichas, comentários e citações saem da estante. Não dá para desfazer.</p>`, [['ok', 'Excluir', 'danger'], ['cancel', 'Cancelar', 'ghost']])) === 'ok') {
      for (const b of list) await store.del(b.id);
      books = books.filter(b => !sel.has(b.id));
      toast(`${n} livros excluídos.`); endSelect();
    }
  }
}
/* escolher categoria (existente, sugerida ou nova) */
function catPick(titulo, b) {
  return new Promise(res => {
    const ex = catsInUse().map(c => c[0]);
    const sugs = b ? suggestCategory(b, ex).filter(x => !ex.some(e => norm(e) === norm(x))) : [];
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>${esc(titulo)}</h3>
      <div class="catchips" style="margin:12px 0">${ex.map(c => `<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('')}${sugs.map(c => `<button class="chip sug" data-c="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>
      <form class="newcat"><input class="in" placeholder="Nova categoria" style="min-height:46px"><button class="btn sm ink">Usar</button></form>
      <div class="btns" style="flex-direction:column;margin-top:12px"><button class="btn wide" data-k="none">Sem categoria</button><button class="btn ghost wide" data-k="cancel">Cancelar</button></div></div>`;
    document.body.append(s);
    $('form', s).onsubmit = e => { e.preventDefault(); const v = $('input', s).value.trim(); if (v) { s.remove(); res(v); } };
    s.addEventListener('click', e => {
      const c = e.target.closest('[data-c]'); if (c) { s.remove(); res(c.dataset.c); return; }
      const k = e.target.closest('[data-k]'); if (k) { s.remove(); res(k.dataset.k === 'none' ? '' : null); return; }
      if (e.target === s) { s.remove(); res(null); }
    });
  });
}

/* ---------- adicionar ---------- */
function viewAdd() {
  app.innerHTML = `<div class="head"><h2>Adicionar livro</h2></div>
    <div class="opts">
      <a class="opt main" href="#escanear"><span class="ic">${icon('barcode')}</span><b>Escanear o código de barras</b><small>Aponte a câmera para o ISBN. Ficha, capa e categoria vêm sozinhas, e dá para fazer vários em sequência.</small></a>
      <button class="opt" id="optBatch"><span class="ic">${icon('stack')}</span><b>Cadastro em massa</b><small>Defina antes a categoria e a situação da leva e vá passando os livros pelo leitor, um atrás do outro.</small></button>
      <a class="opt" href="#conferir"><span class="ic">${icon('check')}</span><b>Já tenho este livro?</b><small>Para livraria e sebo: aponte para o código e o app diz se o livro já está na sua estante. Nada é cadastrado.</small></a>
      <button class="opt" id="optFicha"><span class="ic">${icon('card')}</span><b>Fotografar a ficha catalográfica</b><small>Para livros sem código de barras ou que não aparecem nas bases. Fica no verso da folha de rosto.</small></button>
      <button class="opt" id="optManual"><span class="ic">${icon('pen')}</span><b>Preencher à mão</b><small>Ficha em branco para você completar.</small></button>
    </div>
    <form id="isbnForm" autocomplete="off"><label class="f" style="margin-top:22px"><span>Ou digite o ISBN</span>
      <div class="isbnbox"><input class="in" id="isbnIn" inputmode="numeric" placeholder="978…" maxlength="20" aria-label="ISBN"><button class="btn ink">Buscar</button></div></label></form>
    <div id="addOut"></div>`;
  $('#optFicha').onclick = () => { draft = newBook(); go('ficha'); };
  $('#optBatch').onclick = async () => { const r = await batchSheet(); if (r) { batch = { ...r, n: 0 }; prefs.rapido = true; savePrefs(); go('escanear'); } };
  $('#optManual').onclick = () => { draft = newBook(); go('novo'); };
  $('#isbnForm').onsubmit = e => { e.preventDefault(); findIsbn($('#isbnIn').value, $('#addOut')); };
}

async function enrich(isbn, say) {
  if (!cfg().capaAuto) say = say || (() => {});
  say(`Procurando ${isbn} na BrasilAPI, no Google Books e na Open Library…`);
  const offline = navigator.onLine === false;
  const data = offline ? null : await lookup(isbn).catch(() => null);
  if (data && data.sinopse) data.sinopse = stripTags(data.sinopse);
  if (data && semTitulo({ titulo: data.titulo, isbn })) data.titulo = '';
  const b = newBook({ ...(data || {}), isbn });
  autoSeries(b);
  if (!offline && cfg().capaAuto) {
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
const scan = { stream: null, timer: null, reader: null, busy: false, last: '', lastT: 0, lastBad: '', logs: [] };
function stopScanner() {
  clearTimeout(scan.timer);
  try { scan.reader && scan.reader.reset(); } catch (e) {}
  if (scan.stream) scan.stream.getTracks().forEach(t => t.stop());
  scan.stream = null; scan.reader = null; scan.busy = false;
}
function scanMsg(t) { const m = $('#scanMsg'); if (m) m.textContent = t; }
function scanLog(t) {
  scan.logs.unshift(t); scan.logs.length = Math.min(scan.logs.length, 4);
  const l = $('#scanLog'); if (!l) return;
  const d = document.createElement('div'); d.textContent = t; l.prepend(d);
  while (l.children.length > 4) l.lastChild.remove();
}
/* janelinha de texto sobre o leitor, sem sair da leva */
function formSheet({ titulo, texto = '', campos, ok, extra = [] }) {
  return new Promise(res => {
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>${titulo}</h3>${texto ? `<p>${texto}</p>` : ''}
      <form autocomplete="off">${campos.map(c => `<label class="f"><span>${c.label}</span><input class="in" name="${c.name}" value="${esc(c.value || '')}" placeholder="${esc(c.ph || '')}"${c.num ? ' inputmode="numeric"' : ''}${c.req ? ' required' : ''} style="${c.mono ? "font-family:'IBM Plex Mono',monospace;letter-spacing:.04em" : ''}"></label>`).join('')}
      <p class="small" id="fsErr" style="color:var(--red);margin:-4px 0 10px;min-height:1em"></p>
      <div class="btns" style="flex-direction:column"><button class="btn pri wide">${ok}</button>${extra.map(([k, l]) => `<button type="button" class="btn ghost wide" data-k="${k}">${l}</button>`).join('')}
      <button type="button" class="btn ghost wide" data-k="cancel">Cancelar</button></div></form></div>`;
    document.body.append(s);
    const f = $('form', s);
    const close = v => { s.remove(); res(v); };
    f.onsubmit = e => { e.preventDefault(); close(Object.fromEntries(new FormData(f))); };
    s.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) close(k.dataset.k === 'cancel' ? null : { _acao: k.dataset.k }); else if (e.target === s) close(null); });
    s.fail = t => { $('#fsErr', s).textContent = t; };
    setTimeout(() => $('input', s).focus(), 60);
    res.sheet = s;
  });
}
async function typeIsbnInScanner() {
  scan.busy = true;
  let v = '';
  for (;;) {
    const r = await formSheet({ titulo: 'Digitar o ISBN', texto: batch ? `O livro entra na leva <b>${esc(batch.categoria || 'com categoria sugerida')}</b>, como os outros.` : 'Para quando o código de barras não é reconhecido.',
      campos: [{ name: 'isbn', label: 'ISBN (10 ou 13 dígitos)', value: v, ph: '978…', num: true, req: true, mono: true }], ok: 'Cadastrar' });
    if (!r) { scan.busy = false; return; }
    v = r.isbn;
    if (ISBN.normalize(v)) break;
    toast('Esse número não confere como ISBN. Veja se faltou ou sobrou algum dígito.', 3500);
  }
  scan.busy = false; scan.last = ''; scan.lastT = 0;
  await onCode(v);
}
/* quando as bases não trazem o título, pede na hora */
async function askTitle(b) {
  const r = await formSheet({ titulo: 'Qual é o título deste livro?', texto: `As bases não trouxeram o título do ISBN ${esc(b.isbn)}${b.editora ? ' (' + esc(b.editora) + ')' : ''}. Digite como está na capa para não bagunçar a estante.`,
    campos: [{ name: 'titulo', label: 'Título *', value: '', ph: 'Título do livro', req: true }, { name: 'autores', label: 'Autoria', value: b.autores, ph: 'Nome do autor ou autora' }],
    ok: 'Salvar título', extra: [['pular', 'Pular este livro']] });
  if (!r || r._acao) return null;
  const t = String(r.titulo || '').trim();
  if (!t || semTitulo({ titulo: t, isbn: b.isbn })) { toast('O título não pode ser o código. Digite o nome do livro.', 3500); return askTitle(b); }
  return { titulo: t, autores: String(r.autores || '').trim() };
}
function batchSheet() {
  return new Promise(res => {
    const cats = catsInUse().map(c => c[0]);
    let sel = batch ? batch.categoria : '';
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>Cadastro em massa</h3>
      <p>Quer definir a categoria dos livros que você vai cadastrar agora?</p>
      ${cats.length ? `<div class="catchips" id="bcats">${cats.map(c => `<button class="chip${c === sel ? ' on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div class="newcat"><input class="in" id="bnew" placeholder="${cats.length ? 'Ou crie uma nova categoria' : 'Nome da categoria'}" style="min-height:46px"></div>
      <label class="f" style="margin-top:14px"><span>Situação desses livros</span><select class="in" id="bst">${STATUS.map(x => `<option value="${x.k}"${x.k === ((batch && batch.status) || cfg().statusPadrao) ? ' selected' : ''}>${x.l}</option>`).join('')}</select></label>
      <div class="btns" style="flex-direction:column">
        <button class="btn pri wide" data-k="ok" id="bok">Escolha uma categoria</button>
        <button class="btn wide" data-k="auto">Não definir: sugerir para cada livro</button>
        <button class="btn ghost wide" data-k="cancel">Cancelar</button></div></div>`;
    document.body.append(s);
    const ok = $('#bok', s), inp = $('#bnew', s);
    const upd = () => { const c = inp.value.trim() || sel; ok.disabled = !c; ok.textContent = c ? `Começar com “${c}”` : 'Escolha uma categoria'; };
    upd();
    inp.oninput = () => { if (inp.value.trim()) { sel = ''; $$('#bcats .chip', s).forEach(x => x.classList.remove('on')); } upd(); };
    s.addEventListener('click', e => {
      const ch = e.target.closest('[data-c]');
      if (ch) { sel = ch.dataset.c; inp.value = ''; $$('#bcats .chip', s).forEach(x => x.classList.toggle('on', x === ch)); upd(); return; }
      const k = e.target.closest('[data-k]');
      const key = k ? k.dataset.k : e.target === s ? 'cancel' : null;
      if (!key) return;
      const status = $('#bst', s).value;
      s.remove();
      if (key === 'ok') res({ categoria: inp.value.trim() || sel, status });
      else if (key === 'auto') res({ categoria: '', status });
      else res(null);
    });
  });
}
function viewScan(mode) {
  scan.mode = mode || 'cadastro';
  if (scan.mode === 'conferir') {
    app.innerHTML = `<section class="scan" aria-label="Já tenho este livro?">
    <video id="vid" playsinline muted autoplay></video>
    <div class="shade"><div class="reticle"></div></div>
    <div class="bar1"><button class="iconbtn" id="scanBack" aria-label="Voltar">${icon('back')}</button>
      <div class="msg" id="scanMsg">Abrindo a câmera…</div>
      <button class="iconbtn hide" id="torch" aria-pressed="false" aria-label="Lanterna">${icon('bolt')}</button></div>
    <div class="bar2"><div class="batchbar"><span><b>Já tenho?</b><br><small>Aponte para o código de qualquer livro. Nada é cadastrado.</small></span></div>
      <div class="log" id="scanLog">${scan.logs.map(t => `<div>${esc(t)}</div>`).join('')}</div>
      <div class="btns"><button class="btn" id="scanType">Digitar ISBN</button></div></div>
  </section>`;
    $('#scanBack').onclick = () => history.length > 1 ? history.back() : go('biblioteca');
    $('#scanType').onclick = typeIsbnInScanner;
    $('#torch').onclick = async e => {
      const tr = scan.stream && scan.stream.getVideoTracks()[0];
      const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      try { await tr.applyConstraints({ advanced: [{ torch: on }] }); e.currentTarget.setAttribute('aria-pressed', on); } catch (err) {}
    };
    startScanner();
    return;
  }
  app.innerHTML = `<section class="scan" aria-label="Leitor de código de barras">
    <video id="vid" playsinline muted autoplay></video>
    <div class="shade"><div class="reticle"></div></div>
    <div class="bar1"><button class="iconbtn" id="scanBack" aria-label="Voltar">${icon('back')}</button>
      <div class="msg" id="scanMsg">Abrindo a câmera…</div>
      <button class="iconbtn hide" id="torch" aria-pressed="false" aria-label="Lanterna">${icon('bolt')}</button></div>
    <div class="bar2"><div class="log" id="scanLog">${scan.logs.map(t => `<div>${esc(t)}</div>`).join('')}</div>
      ${batch ? `<div class="batchbar"><span>Leva: <b>${esc(batch.categoria || 'categoria sugerida')}</b> · ${ST[batch.status].l}<br><small>${batch.n} ${batch.n === 1 ? 'livro' : 'livros'} nesta leva</small></span><button id="batchEdit">Trocar</button></div>` : ''}
      <label class="toggle"><input type="checkbox" id="quick"${prefs.rapido ? ' checked' : ''}><span><b>Cadastro em massa</b><br><small>salva direto e já lê o próximo livro</small></span></label>
      <div class="btns"><button class="btn" id="scanPhoto">${icon('img')}Foto da galeria</button><button class="btn" id="scanType">Digitar ISBN</button></div></div>
  </section>`;
  $('#scanBack').onclick = () => history.length > 1 ? history.back() : go('adicionar');
  $('#scanType').onclick = typeIsbnInScanner;
  $('#quick').onchange = async e => {
    prefs.rapido = e.target.checked; savePrefs();
    if (prefs.rapido && !batch) { scan.busy = true; const r = await batchSheet(); scan.busy = false; if (r) { batch = { ...r, n: 0 }; viewScan(); } else { prefs.rapido = false; e.target.checked = false; savePrefs(); } }
    if (!prefs.rapido && batch) { batch = null; viewScan(); }
  };
  if ($('#batchEdit')) $('#batchEdit').onclick = async () => { scan.busy = true; const r = await batchSheet(); scan.busy = false; if (r) { batch = { ...r, n: batch ? batch.n : 0 }; viewScan(); } };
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
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanMsg('Este navegador não abre a câmera aqui. Use “Foto da galeria”.'); return; }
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
    scanMsg(e && e.name === 'NotAllowedError' ? 'Sem permissão para a câmera. Libere nas configurações do site ou use “Foto da galeria”.' : 'Não consegui abrir a câmera. Use “Foto da galeria” ou digite o ISBN.');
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
  if (scan.mode === 'conferir') { await checkOwn(isbn); return; }
  buzz(70);
  if ($('#quick') && $('#quick').checked) {
    await quickAdd(isbn);
    scan.busy = false;
  } else {
    stopScanner();
    const ok = await findIsbn(isbn, null);
    if (!ok && location.hash === '#escanear') viewScan();
  }
}
/* "Já tenho este livro?" */
async function checkOwn(isbn) {
  const have = books.filter(b => b.isbn === isbn);
  let info = null, other = [];
  if (!have.length) {
    scanMsg('Procurando o título…');
    info = navigator.onLine === false ? null : await withTimeout(lookup(isbn).catch(() => null), 9000);
    if (info && info.titulo && !semTitulo({ titulo: info.titulo, isbn })) {
      const k = x => norm(x).replace(/^(o|a|os|as|um|uma|the|el|la)\s+/, '').replace(/[^a-z0-9]/g, '').slice(0, 22);
      const tk = k(info.titulo), au = norm(String(info.autores || '').split(';')[0]).split(/\s+/).pop();
      other = books.filter(b => k(b.titulo) === tk && (!au || norm(b.autores).includes(au)));
    }
  }
  const b0 = have[0];
  buzz(have.length ? [70, 50, 70] : other.length ? [40, 40, 40] : 30);
  const where = b => [b.categoria, locText(locOf(b))].filter(Boolean).join(' · ');
  let html, btns;
  if (b0) {
    html = `<div class="own yes"><div class="ownc">${cover(b0)}</div><div><span class="pill" style="background:var(--green)">Você já tem</span><h3 style="margin:8px 0 4px">${esc(b0.titulo)}</h3>
      <p class="small" style="margin:0">${esc(b0.autores.split(/\s*;\s*/).join(', '))}</p><p class="small mute" style="margin:6px 0 0">${esc(where(b0))}${have.length > 1 ? ` · ${have.length} exemplares` : ''}</p>
      <p class="small" style="margin:6px 0 0">${b0.emprestadoPara ? 'Emprestado para ' + esc(b0.emprestadoPara) : (ST[b0.status] || ST.quero).l}</p></div></div>`;
    btns = [['seguir', 'Conferir outro', 'pri'], ['abrir', 'Abrir a ficha']];
    scanLog('Tem: ' + b0.titulo);
  } else if (other.length) {
    html = `<div class="own maybe"><span class="pill" style="background:var(--yellow);color:#1f2a30">Outra edição</span><h3 style="margin:8px 0 4px">${esc(info.titulo)}</h3>
      <p class="small">Você não tem esta edição${info.editora ? ' (' + esc(info.editora) + ')' : ''}, mas tem:</p><ul class="rank">${other.slice(0, 3).map(b => `<li><span>${esc(b.titulo)}</span><span class="mute small">${esc([b.editora, b.ano].filter(Boolean).join(', '))}</span></li>`).join('')}</ul></div>`;
    btns = [['seguir', 'Conferir outro', 'pri'], ['abrir2', 'Abrir a que eu tenho'], ['cad', 'Cadastrar esta edição também']];
    scanLog('Outra edição: ' + info.titulo);
  } else {
    html = `<div class="own no"><span class="pill" style="background:var(--red)">Não tem</span><h3 style="margin:8px 0 4px">${info && info.titulo ? esc(info.titulo) : 'ISBN ' + isbn}</h3>
      <p class="small mute" style="margin:0">${info ? esc([String(info.autores || '').split(';').join(', '), info.editora, info.ano].filter(Boolean).join(' · ')) : 'As bases não reconhecem este código, e ele não está na sua estante.'}</p></div>`;
    btns = [['seguir', 'Conferir outro', 'pri'], ['cad', 'Cadastrar agora']];
    scanLog('Não tem: ' + (info && info.titulo || isbn));
  }
  const k = await ask(html, btns);
  if (k === 'abrir') { go('livro-' + b0.id); return; }
  if (k === 'abrir2') { go('livro-' + other[0].id); return; }
  if (k === 'cad') { stopScanner(); scan.mode = 'cadastro'; await findIsbn(isbn, null); return; }
  scan.busy = false; scan.lastT = Date.now();
  scanMsg('Aponte para o próximo');
}
async function quickAdd(isbn) {
  const dup = books.find(b => b.isbn === isbn);
  if (dup) { scanLog('Já estava na estante: ' + dup.titulo); scanMsg('Aponte para o próximo'); return; }
  const b = await enrich(isbn, scanMsg);
  if (!b._found) b.pendente = true;
  if (semTitulo(b)) {
    scan.busy = true; buzz([40, 60, 40]);
    scanMsg('Falta o título deste livro');
    const t = await askTitle(b);
    if (!t) { scanLog(`Pulado: ISBN ${isbn}`); scanMsg('Aponte para o próximo'); return; }
    b.titulo = t.titulo; if (t.autores) b.autores = t.autores;
  }
  if (batch) { if (batch.categoria) b.categoria = batch.categoria; b.status = batch.status; }
  if (cfg().exigirCapa && !b.capa && !b.capaUrl) {
    // sem capa nas bases: a leva pausa até a foto
    stopScanner();
    let r = null;
    for (;;) {
      r = await photoCover(b);
      if (r) break;
      const k = await ask(`<h3>Sem a capa, “${esc(b.titulo)}” não entra</h3><p>Tire a foto da capa para seguir com a leva.</p>`, [['foto', 'Fotografar a capa', 'pri'], ['gal', 'Escolher da galeria'], ['pular', 'Pular este livro', 'ghost']]);
      if (k === 'gal') { const f = await pickGallery(); if (f) { r = { data: await shrink(f, 620) }; break; } }
      if (k === 'pular') break;
    }
    if (!r) { scanLog('Pulado: ' + b.titulo); if (location.hash === '#escanear') viewScan(); return; }
    applyCover(b, r);
  }
  for (const k of Object.keys(b)) if (k.startsWith('_') && k !== '_found') delete b[k];
  await save(b);
  if (batch) batch.n++;
  scanLog(b._found ? `Salvo: ${b.titulo}${b.categoria ? ' · ' + b.categoria : ''}` : `Salvo: ${b.titulo}. Os outros dados ficam em “Incompletos”.`);
  if (location.hash === '#escanear' && !scan.stream) { viewScan(); return; }
  if (batch && $('.batchbar small')) $('.batchbar small').textContent = `${batch.n} ${batch.n === 1 ? 'livro' : 'livros'} nesta leva`;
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
      const r = await det.detect(await fileToCanvas(file, 1600));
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
      <button class="btn pri wide" id="ocrCam">${icon('cam')}Fotografar a ficha</button>
      <label class="btn wide filebtn">Escolher da galeria<input type="file" accept="image/*" class="ocrPick"></label>
    </div>
    <div id="ocrOut" style="margin-top:16px"></div>`;
  $$('.ocrPick').forEach(i => i.onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) runOcr(f); });
  $('#ocrCam').onclick = async () => { const c = await cameraCapture({ titulo: 'Foto da ficha', dica: 'Enquadre só o quadro da ficha catalográfica, reto e sem sombra.', modo: 'ficha' }); if (c) runOcr(c); };
}
async function prepImage(src) {
  const bmp = src instanceof HTMLCanvasElement ? src : await fileToCanvas(src, 2200);
  const long = Math.max(bmp.width, bmp.height);
  const k = long < 1300 ? 1300 / long : 1;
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
  const url = file instanceof HTMLCanvasElement ? file.toDataURL('image/jpeg', .7) : URL.createObjectURL(file);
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
    autoSeries(base);
    draft = base;
    go('novo');
  };
}

/* ---------- seletor de capa ---------- */
const TIPO = { edicao: 'Mesma edição', editora: 'Mesma editora', outra: 'Outra edição' };
function pickCover(b, semFoto) {
  return new Promise(res => {
    const s = document.createElement('div');
    s.className = 'sheet';
    const gq = encodeURIComponent([b.titulo, firstAuthor(b), b.editora, b.ano, 'capa livro'].filter(Boolean).join(' '));
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>Escolher a capa</h3>
      <p class="mute small" id="cvSt"><span class="spin" style="display:inline-block;vertical-align:-4px;margin-right:8px"></span>Procurando pelo ISBN, pelo título e pela editora…</p>
      <div class="cvgrid" id="cvGrid"></div>
      <div class="btns" style="flex-direction:column">
        <button class="btn wide" data-k="foto">${icon('cam')}Fotografar a capa</button>
        <button class="btn wide" data-k="gal">${icon('img')}Escolher da galeria</button>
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
      if (k && k.dataset.k === 'foto') { s.style.display = 'none'; photoCover(b).then(r => { if (r) done(r); else s.style.display = ''; }); }
      if (k && k.dataset.k === 'gal') pickGallery().then(async f => { if (f) done({ data: await shrink(f, 620) }); });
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
/* Fotos: o navegador decodifica a imagem já reduzida (resizeWidth), em vez de abrir os 12–50 megapixels inteiros na memória. */
async function fileToCanvas(file, max) {
  let bmp;
  try { bmp = await createImageBitmap(file, { resizeWidth: max, resizeQuality: 'high' }); }
  catch (e) { bmp = await createImageBitmap(file); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}
async function shrink(file, max) { return (await fileToCanvas(file, max)).toDataURL('image/jpeg', 0.82); }
const toCoverData = c => { const k = Math.min(1, 620 / Math.max(c.width, c.height)); if (k === 1) return c.toDataURL('image/jpeg', .82); const d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); return d.toDataURL('image/jpeg', .82); };
function pickGallery() {
  return new Promise(res => {
    const i = $('#pickGallery');
    i.value = '';
    i.onchange = () => { const f = i.files[0]; i.value = ''; res(f || null); };
    i.click();
  });
}
/* Câmera dentro do app: não abre o app de câmera do Android, então o Chrome não é fechado por falta de memória. */
let cam = null;
function closeCamera() { if (cam) cam.done(null); }
function cameraCapture({ titulo, dica, modo = 'capa' }) {
  closeCamera(); stopScanner();
  return new Promise(resolve => {
    const el = document.createElement('section');
    el.className = 'scan cam';
    el.setAttribute('aria-label', 'Câmera');
    el.innerHTML = `<video playsinline muted autoplay></video><div class="shade"><div class="frame ${modo}"></div></div>
      <div class="bar1"><button class="iconbtn" data-k="x" aria-label="Fechar">${icon('back')}</button><div class="msg">${esc(titulo)}</div>
        <button class="iconbtn hide" data-k="torch" aria-pressed="false" aria-label="Lanterna">${icon('bolt')}</button></div>
      <div class="bar2"><p class="camhint">${esc(dica)}</p>
        <div class="shutterrow"><label class="iconbtn gal" aria-label="Escolher da galeria">${icon('img')}<input type="file" accept="image/*"></label>
        <button class="shutter" data-k="shot" aria-label="Tirar foto"></button><span style="width:46px"></span></div></div>`;
    document.body.append(el);
    const video = el.querySelector('video'), msg = el.querySelector('.msg');
    const done = v => {
      if (!cam) return;
      if (cam.stream) cam.stream.getTracks().forEach(t => t.stop());
      video.srcObject = null; el.remove(); cam = null; resolve(v);
    };
    cam = { done, stream: null };
    const max = modo === 'ficha' ? 2200 : 900;
    el.querySelector('[data-k=x]').onclick = () => done(null);
    el.querySelector('.gal input').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) { msg.textContent = 'Preparando a foto…'; done(await fileToCanvas(f, max)); } };
    el.querySelector('[data-k=torch]').onclick = async e => {
      const tr = cam && cam.stream && cam.stream.getVideoTracks()[0], b = e.currentTarget, on = b.getAttribute('aria-pressed') !== 'true';
      try { await tr.applyConstraints({ advanced: [{ torch: on }] }); b.setAttribute('aria-pressed', on); } catch (err) {}
    };
    el.querySelector('[data-k=shot]').onclick = () => {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!vw) return;
      const W = el.clientWidth, H = el.clientHeight, sc = Math.max(W / vw, H / vh);
      const ox = (W - vw * sc) / 2, oy = (H - vh * sc) / 2;
      const fr = el.querySelector('.frame').getBoundingClientRect(), er = el.getBoundingClientRect();
      let sx = (fr.left - er.left - ox) / sc, sy = (fr.top - er.top - oy) / sc, sw = fr.width / sc, sh = fr.height / sc;
      sx = Math.max(0, sx); sy = Math.max(0, sy); sw = Math.min(vw - sx, sw); sh = Math.min(vh - sy, sh);
      const k = Math.min(1, max / Math.max(sw, sh));
      const c = document.createElement('canvas');
      c.width = Math.round(sw * k); c.height = Math.round(sh * k);
      c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
      const f = document.createElement('div'); f.className = 'flash'; el.append(f);
      buzz(30);
      setTimeout(() => done(c), 120);
    };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = 'Sem acesso à câmera aqui. Use a galeria.'; return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: modo === 'ficha' ? 1920 : 1280 }, height: { ideal: modo === 'ficha' ? 1080 : 720 } }, audio: false })
      .then(async st => {
        if (!cam) { st.getTracks().forEach(t => t.stop()); return; }
        cam.stream = st; video.srcObject = st; await video.play().catch(() => {});
        const tr = st.getVideoTracks()[0], caps = tr.getCapabilities ? tr.getCapabilities() : {};
        if (caps.torch) el.querySelector('[data-k=torch]').classList.remove('hide');
      })
      .catch(e => { msg.textContent = e && e.name === 'NotAllowedError' ? 'Sem permissão para a câmera. Libere nas configurações do site ou use a galeria.' : 'Não consegui abrir a câmera. Use a galeria.'; });
  });
}
async function photoCover(b) {
  const c = await cameraCapture({ titulo: 'Foto da capa', dica: `Enquadre a capa${b && b.titulo ? ' de “' + b.titulo + '”' : ''} dentro do retângulo, reta e com boa luz.`, modo: 'capa' });
  return c ? { data: toCoverData(c) } : null;
}
/* capa obrigatória quando as bases não têm */
async function requireCover(b) {
  for (;;) {
    const k = await ask(`<h3>Falta a capa</h3><p>Não encontrei a capa de “${esc(b.titulo || 'este livro')}” nas bases. Tire uma foto para seguir.</p><p class="small mute">Dá para desligar essa exigência em Ajustes.</p>`,
      [['foto', icon('cam') + 'Fotografar a capa', 'pri'], ['gal', icon('img') + 'Escolher da galeria'], ['busca', icon('search') + 'Procurar de novo nas bases'], ['cancel', 'Voltar', 'ghost']]);
    if (k === 'cancel') return null;
    let r = null;
    if (k === 'foto') r = await photoCover(b);
    else if (k === 'gal') { const f = await pickGallery(); if (f) r = { data: await shrink(f, 620) }; }
    else if (k === 'busca') r = await pickCover(b, true);
    if (r) return r;
  }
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
  const tituloRuim = semTitulo(b);
  if (tituloRuim) {
    note += `<div class="note warn" id="tNote"><b>Confira o título.</b> ${b.titulo ? `“${esc(b.titulo)}” é só o código do livro.` : 'As bases não trouxeram o título.'} Digite o nome como está na capa antes de salvar.</div>`;
    b.titulo = '';
  }
  const back = existing ? '#livro-' + b.id : '#adicionar';
  const sugs = suggestCategory(b, catsInUse().map(c => c[0]));
  const inUse = catsInUse().map(c => c[0]);
  const catSugs = sugs.filter(x => !inUse.some(e => norm(e) === norm(x)));
  const series = topN(books.map(x => x.serie), 8).map(x => x[0]);
  const autoCor = !b.cor;
  app.innerHTML = `<div class="head"><a class="iconbtn" href="${back}" aria-label="Voltar">${icon('back')}</a><h2>${existing ? 'Editar ficha' : 'Conferir e salvar'}</h2></div>
  ${note}
  <form id="ed" autocomplete="off">
  <section class="card"><h3>Catálogo</h3>
    <div class="coveredit"><div id="cvPrev">${cover(b)}</div><div class="btns" style="flex-direction:column">
      <button type="button" class="btn sm" id="cvFind">${icon('img')}Buscar capa</button>
      <button type="button" class="btn sm" id="cvShot">${icon('cam')}Fotografar</button>
      <button type="button" class="btn sm ghost${b.capa || b.capaUrl ? '' : ' hide'}" id="cvDel">Remover capa</button></div></div>
    ${F('titulo', 'Título *', b.titulo, `required placeholder="Título como está na capa"${tituloRuim ? ' style="border-color:var(--yellow);background:var(--paper)"' : ''}`)}
    ${F('subtitulo', 'Subtítulo', b.subtitulo)}
    ${F('autores', 'Autoria (separe com ;)', b.autores)}
    ${F('tradutores', 'Tradução', b.tradutores)}
    <div class="two">${F('editora', 'Editora', b.editora)}${F('local', 'Local', b.local)}</div>
    <div class="three">${F('ano', 'Ano', b.ano, 'inputmode="numeric"')}${F('edicao', 'Edição', b.edicao)}${F('paginas', 'Páginas', b.paginas, 'inputmode="numeric"')}</div>
    ${F('idioma', 'Idioma', b.idioma)}
    <div class="two">${F('serie', 'Série / coleção', b.serie)}${F('volume', 'Nº na série', b.volume, 'inputmode="numeric" placeholder="1, 2, III…"')}</div>
    ${series.length ? `<div class="catchips pickrow" data-for="serie" style="margin:-4px 0 14px">${series.map(c => `<button type="button" class="chip${c === b.serie ? ' on' : ''}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
    ${F('isbn', 'ISBN', b.isbn, 'inputmode="numeric"')}
    ${F('assuntos', 'Assuntos (separe com ;)', b.assuntos)}
    <div class="two">${F('cdd', 'CDD', b.cdd)}${F('cdu', 'CDU', b.cdu)}</div>
    ${T('sinopse', 'Sinopse', b.sinopse)}
  </section>
  <section class="card"><h3>Lugar na estante</h3>
    ${F('categoria', 'Categoria', b.categoria, `placeholder="Toque numa opção abaixo ou digite uma nova"`)}
    ${inUse.length || catSugs.length ? `<div class="catchips pickrow" data-for="categoria" style="margin:-4px 0 16px">${inUse.map(c => `<button type="button" class="chip${c === b.categoria ? ' on' : ''}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}${catSugs.map(c => `<button type="button" class="chip sug${c === b.categoria ? ' on' : ''}" data-v="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>` : ''}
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
    ${F('emprestadoFone', 'WhatsApp de quem pegou (opcional)', b.emprestadoFone, 'inputmode="tel" placeholder="(11) 9…"')}
  </section>
  <div class="savebar"><a class="btn" href="${back}">Cancelar</a><button class="btn pri">Salvar</button></div>
  </form>`;

  if ($('#toFicha')) $('#toFicha').onclick = () => { draft = b; go('ficha'); };
  // escolha por toque (no lugar da lista do navegador, que no Android quase nunca abre)
  $$('.pickrow').forEach(row => {
    const inp = $(`[name="${row.dataset.for}"]`);
    const sync = () => $$('.chip', row).forEach(c => c.classList.toggle('on', norm(c.dataset.v) === norm(inp.value)));
    row.addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; inp.value = norm(inp.value) === norm(c.dataset.v) ? '' : c.dataset.v; sync(); });
    inp.addEventListener('input', sync);
  });
  if (tituloRuim) setTimeout(() => { const t = $('[name=titulo]'); if (t) t.focus(); }, 300);
  const refresh = () => { $('#cvPrev').innerHTML = cover(b); $('#cvDel').classList.toggle('hide', !(b.capa || b.capaUrl)); };
  $('#cvFind').onclick = async () => {
    const fd = new FormData($('#ed'));
    ['titulo', 'autores', 'editora', 'isbn', 'ano'].forEach(k => { b[k] = String(fd.get(k) || '').trim(); });
    if (applyCover(b, await pickCover(b))) refresh();
  };
  $('#cvShot').onclick = () => {
    photoCover(b).then(r => { if (applyCover(b, r)) refresh(); });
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
    if (!b.titulo || semTitulo(b)) { toast('Digite o título do livro: ele não pode ser o código ISBN.', 3500); const t = $('[name=titulo]'); t.focus(); t.scrollIntoView({ block: 'center' }); return; }
    if (!existing && cfg().exigirCapa && !b.capa && !b.capaUrl) {
      const r = await requireCover(b);
      if (!r) { toast('Para salvar, falta a foto da capa.'); return; }
      applyCover(b, r); refresh();
    }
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
  const l = locOf(b);
  return `<div class="where"><div class="mini" aria-hidden="true">${mini}</div><p style="margin:0">${txt}</p></div>${l !== undefined ? `<p class="locbig">${icon('pin')}<span><b>${esc(locText(l))}</b>${l ? `<br><a href="#mapa">Ver no mapa da estante</a>` : ''}</span></p>` : ''}`;
}
function viewBook(id) {
  const b = books.find(x => x.id === id);
  if (!b) { go('biblioteca'); return; }
  const meta = [b.editora, b.ano, b.paginas ? b.paginas + ' p.' : '', b.formato !== 'Físico' ? b.formato : '', serieTxt(b) ? 'Série ' + serieTxt(b) : ''].filter(Boolean).join(' · ');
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
      ? `<div class="note warn" style="margin:0">Emprestado para <b>${esc(b.emprestadoPara)}</b>${b.emprestadoEm ? ` desde ${fmtDate(b.emprestadoEm)} <b${atrasados().includes(b) ? ' style="color:var(--red)"' : ''}>(há ${diasDesde(b.emprestadoEm)} ${diasDesde(b.emprestadoEm) === 1 ? 'dia' : 'dias'})</b>` : ''}.
          <div class="btns" style="margin-top:10px"><a class="btn sm ink" href="${esc(waLink(b))}" target="_blank" rel="noopener">${icon('chat')}Lembrar pelo WhatsApp</a><button class="btn sm" id="devolvido">Foi devolvido</button></div></div>`
      : `<form id="lend"><div class="two"><input class="in" id="lendTo" placeholder="Emprestar para…" style="min-height:46px"><input class="in" id="lendFone" inputmode="tel" placeholder="WhatsApp (opcional)" style="min-height:46px"></div><button class="btn sm wide" style="margin-top:8px">${icon('hand')}Registrar empréstimo</button></form>`}</div>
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
  if ($('#lend')) $('#lend').onsubmit = async e => { e.preventDefault(); const n = $('#lendTo').value.trim(); if (!n) { $('#lendTo').focus(); return; } b.emprestadoPara = n; b.emprestadoFone = $('#lendFone').value.trim(); b.emprestadoEm = today(); await upd(`Empréstimo registrado. Aviso em ${cfg().lembreteEmprestimo || 30} dias.`); viewBook(b.id); };
  if ($('#devolvido')) $('#devolvido').onclick = async () => { b.historicoEmprestimos = [...(b.historicoEmprestimos || []), { para: b.emprestadoPara, de: b.emprestadoEm, ate: today() }]; b.emprestadoPara = ''; b.emprestadoEm = ''; b.emprestadoFone = ''; await upd('Devolução registrada.'); viewBook(b.id); };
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
  const pd = pendencias(), pt = pd.filter(x => x.t).length, pc = pd.filter(x => x.c).length, pk = pd.filter(x => x.k).length;
  const late = atrasados();
  const rank = (title, arr) => arr.length ? `<section class="panel"><h3>${title}</h3><ul class="rank">${arr.map(([k, v]) => `<li><span>${esc(k)}</span><b>${v}</b></li>`).join('')}</ul></section>` : '';

  app.innerHTML = `<header class="top"><div class="brand"><h1>leituras<span>.</span></h1><span style="display:flex;gap:8px;align-items:center"><span class="pill">${y}</span><a class="iconbtn" href="#ajustes" aria-label="Ajustes">${icon('gear')}</a></span></div></header>
  <section class="goal"><div class="big">${lidosAno.length}<small>/${goal}</small></div>
    <div><b>livros lidos em ${y}</b><div class="bar"><i style="width:${Math.min(100, lidosAno.length / goal * 100)}%"></i></div>
    <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:10px">Meta do ano <input id="goal" inputmode="numeric" value="${goal}" aria-label="Meta de livros no ano"></label></div></section>
  ${pd.length ? `<section class="panel pendcard"><h3>Pendências</h3>
    <p style="margin:0 0 12px">${[pt && `<b>${pt}</b> sem título`, pc && `<b>${pc}</b> sem categoria`, pk && `<b>${pk}</b> sem capa`].filter(Boolean).join(' · ')}</p>
    <a class="btn pri wide" href="#pendencias">Resolver agora, um por um</a></section>` : ''}
  <div class="stats">
    <div class="stat"><b>${books.length}</b><span>livros na estante</span></div>
    <div class="stat"><b>${lendo.length}</b><span>lendo agora</span></div>
    <div class="stat"><b>${books.filter(b => b.status === 'lido').length}</b><span>lidos no total</span></div>
    <div class="stat"><b>${paginasAno.toLocaleString('pt-BR')}</b><span>páginas lidas em ${y}</span></div>
  </div>
  <section class="panel"><h3>Arrumação</h3>
    <p class="small mute" style="margin-top:0">Na estante, os livros ficam agrupados por categoria e, dentro de cada uma, em ordem alfabética pelo sobrenome do autor.</p>
    <div class="btns" style="margin-bottom:12px">${fis().ativo ? `<a class="btn sm ink" href="#mapa">${icon('map')}Mapa da estante física</a>` : `<a class="btn sm" href="#ajustes-fisica" id="setFis">${icon('map')}Configurar a estante física</a>`}</div>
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
  ${emp.length ? `<section class="panel"><h3>Emprestados</h3><ul class="rank">${emp.map(b => `<li><span><a href="#livro-${b.id}">${esc(b.titulo)}</a><br><span class="small ${late.includes(b) ? '' : 'mute'}"${late.includes(b) ? ' style="color:var(--red)"' : ''}>${esc(b.emprestadoPara)}${b.emprestadoEm ? ` · há ${diasDesde(b.emprestadoEm)} dias` : ''}</span></span><a class="iconbtn" href="${esc(waLink(b))}" target="_blank" rel="noopener" aria-label="Lembrar pelo WhatsApp">${icon('chat')}</a></li>`).join('')}</ul></section>` : ''}
  ${rank('Autores mais presentes', topN(books.map(b => entradaDe(b))))}
  <section class="panel"><h3>Seus dados</h3>
    <div class="btns" style="flex-direction:column">
      <button class="btn pri wide" id="xls"${books.length ? '' : ' disabled'}>${icon('down')}Exportar planilha (.xlsx)</button>
      <a class="btn wide" href="#ajustes">${icon('gear')}Backup, apagar e outros ajustes</a>
    </div></section>`;

  $('#goal').onchange = e => { const v = parseInt(e.target.value); if (v > 0) { prefs.metas[y] = v; savePrefs(); viewPanel(); } };
  $('#xls').onclick = exportXlsx;
  $$('[data-gocat]').forEach(bt => bt.onclick = () => { Object.assign(prefs.ui, { cat: bt.dataset.gocat, filtro: 'todos', modo: 'estante', ordem: 'estante', q: '' }); savePrefs(); libScroll = 0; go('biblioteca'); });
  if ($('#seeSemCat')) $('#seeSemCat').onclick = () => { Object.assign(prefs.ui, { cat: '', filtro: 'semcat', modo: 'lista', q: '' }); savePrefs(); libScroll = 0; go('biblioteca'); };
  if ($('#autoCat')) $('#autoCat').onclick = autoCatAll;
  if ($('#findCovers')) $('#findCovers').onclick = batchCovers;
  if ($('#setFis')) $('#setFis').onclick = e => { e.preventDefault(); go('ajustes'); setTimeout(() => { const c = $('#fisCard'); if (c) c.scrollIntoView({ block: 'start' }); }, 120); };
}

/* ---------- mapa da estante física ---------- */
function viewMap() {
  const f = fis(), loc = locations();
  if (!loc) {
    app.innerHTML = `<div class="head"><a class="iconbtn" href="#painel" aria-label="Voltar">${icon('back')}</a><h2>Mapa da estante</h2></div>
      <div class="note">Diga ao app quantos módulos e prateleiras a sua estante tem. Ele distribui os livros na ordem da arrumação e passa a dizer onde cada um fica.</div>
      <a class="btn pri wide" href="#ajustes" id="goFis">${icon('gear')}Configurar a estante física</a>`;
    $('#goFis').onclick = e => { e.preventDefault(); go('ajustes'); setTimeout(() => { const c = $('#fisCard'); if (c) c.scrollIntoView({ block: 'start' }); }, 120); };
    return;
  }
  const shelves = Array.from({ length: f.modulos * f.prateleiras }, () => []), fora = [];
  for (const b of estanteOrder()) { if (!loc.has(b.id)) continue; const l = loc.get(b.id); if (l) shelves[l.shelf].push(b); else fora.push(b); }
  const nm = b => sobrenome(b) || b.titulo;
  let html = '';
  for (let m = 0; m < f.modulos; m++) {
    html += `<section class="card"><h3>Módulo ${m + 1}</h3>`;
    for (let p = 0; p < f.prateleiras; p++) {
      const sh = shelves[m * f.prateleiras + p], used = sh.reduce((a, b) => a + espessura(b), 0), pc = Math.min(100, Math.round(used / f.largura * 100));
      const cats = [...new Set(sh.map(b => b.categoria || 'Sem categoria'))];
      html += `<details class="shelfmap"><summary><span><b>Prateleira ${p + 1}</b> · ${sh.length} ${sh.length === 1 ? 'livro' : 'livros'}${sh.length ? `<br><small class="mute">${esc(nm(sh[0]))} → ${esc(nm(sh[sh.length - 1]))} · ${esc(cats.join(', '))}</small>` : '<br><small class="mute">vazia</small>'}</span>
        <span class="fill"><i style="width:${pc}%"></i></span></summary>
        <ol>${sh.map(b => `<li><a href="#livro-${b.id}">${esc(b.titulo)}</a> <span class="mute small">${esc(entradaDe(b))}</span></li>`).join('')}</ol></details>`;
    }
    html += '</section>';
  }
  app.innerHTML = `<div class="head"><a class="iconbtn" href="#painel" aria-label="Voltar">${icon('back')}</a><h2>Mapa da estante</h2></div>
    <p class="mute small" style="margin-top:0">${f.modulos} módulos × ${f.prateleiras} prateleiras de ${f.largura} cm. Prateleiras contadas de cima para baixo, módulos da esquerda para a direita. A espessura de cada livro é estimada pelo número de páginas.</p>
    ${fora.length ? `<div class="note warn">${fora.length} ${fora.length === 1 ? 'livro não coube' : 'livros não couberam'}. Aumente os módulos ou as prateleiras em Ajustes.</div>` : ''}
    ${html}
    <div class="btns" style="flex-direction:column"><button class="btn pri wide" id="mapXls">${icon('down')}Exportar o mapa (.xlsx)</button><a class="btn wide" href="#ajustes">${icon('gear')}Mudar a estante física</a></div>`;
  $('#mapXls').onclick = exportXlsx;
}

/* ---------- pendências, uma por uma ---------- */
let pend = null;
function pendencias() { return estanteOrder().map(b => ({ b, t: semTitulo(b), c: !b.categoria, k: !b.capa && !b.capaUrl })).filter(x => x.t || x.c || x.k).sort((x, y) => (y.t - x.t) || (y.c - x.c)); }
function viewPend() {
  if (!pend) pend = { ids: pendencias().map(x => x.b.id), i: 0, feitos: 0 };
  let b;
  while (pend.i < pend.ids.length) { b = books.find(x => x.id === pend.ids[pend.i]); if (b && (semTitulo(b) || !b.categoria || (!b.capa && !b.capaUrl))) break; pend.i++; }
  if (pend.i >= pend.ids.length) {
    app.innerHTML = `<div class="head"><a class="iconbtn" href="#painel" aria-label="Voltar">${icon('back')}</a><h2>Pendências</h2></div>
      <div class="empty"><h2>Tudo em dia</h2><p class="mute">${pend.feitos ? `Você resolveu ${pend.feitos} ${pend.feitos === 1 ? 'livro' : 'livros'} nesta rodada.` : 'Não há livros com título, categoria ou capa faltando.'}</p>
      <a class="btn pri" href="#biblioteca">Ver a estante</a></div>`;
    pend = null;
    return;
  }
  const need = { t: semTitulo(b), c: !b.categoria, k: !b.capa && !b.capaUrl };
  const total = pend.ids.length, ex = catsInUse().map(c => c[0]);
  const sugs = suggestCategory(b, ex).filter(x => !ex.some(e => norm(e) === norm(x)));
  let catSel = '';
  app.innerHTML = `<div class="head"><a class="iconbtn" href="#painel" aria-label="Parar">${icon('x')}</a><h2>Pendências</h2><span class="pill">${pend.i + 1} de ${total}</span></div>
    <div class="bar" style="height:7px;margin:-4px 0 16px"><i style="width:${(pend.i / total) * 100}%"></i></div>
    <section class="card pend"><div class="coveredit"><div id="pCv">${cover(b)}</div><div>
      <div class="bt" style="margin:0">${esc(semTitulo(b) ? 'Sem título' : b.titulo)}</div><div class="ba">${esc([b.autores, b.editora, b.ano].filter(Boolean).join(' · ') || 'Sem mais dados')}</div>
      ${b.isbn ? `<div class="ba" style="font-family:'IBM Plex Mono',monospace">ISBN ${esc(b.isbn)}</div>` : ''}</div></div>
      ${need.t ? `<label class="f"><span>Título *</span><input class="in" id="pT" placeholder="Como está na capa" style="border-color:var(--yellow)"></label>
        ${!b.autores ? `<label class="f"><span>Autoria</span><input class="in" id="pA" placeholder="Nome do autor ou autora"></label>` : ''}` : ''}
      ${need.c ? `<p style="margin:4px 0 8px"><b>Categoria</b></p><div class="catchips" id="pCats">${ex.map(c => `<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('')}${sugs.map(c => `<button class="chip sug" data-c="${esc(c)}">+ ${esc(c)}</button>`).join('')}</div>
        <div class="newcat" style="margin-bottom:12px"><input class="in" id="pNew" placeholder="Ou uma nova categoria" style="min-height:46px"></div>` : ''}
      ${need.k ? `<p style="margin:4px 0 8px"><b>Capa</b></p><div class="btns" style="margin-bottom:14px"><button class="btn sm" id="pFind">${icon('img')}Buscar</button><button class="btn sm" id="pShot">${icon('cam')}Fotografar</button><button class="btn sm" id="pGal">Galeria</button></div>` : ''}
    </section>
    <div class="savebar"><button class="btn" id="pSkip">Pular</button><button class="btn pri" id="pOk">Salvar e próximo</button></div>`;
  const coverDone = async r => { if (applyCover(b, r)) { await save(b); $('#pCv').innerHTML = cover(b); toast('Capa salva.', 1400); } };
  if ($('#pFind')) $('#pFind').onclick = async () => coverDone(await pickCover(b));
  if ($('#pShot')) $('#pShot').onclick = async () => coverDone(await photoCover(b));
  if ($('#pGal')) $('#pGal').onclick = async () => { const f = await pickGallery(); if (f) coverDone({ data: await shrink(f, 620) }); };
  $$('#pCats .chip').forEach(c => c.onclick = () => { catSel = c.dataset.c; $('#pNew').value = ''; $$('#pCats .chip').forEach(x => x.classList.toggle('on', x === c)); });
  if ($('#pT')) setTimeout(() => $('#pT').focus(), 200);
  $('#pSkip').onclick = () => { pend.i++; viewPend(); window.scrollTo(0, 0); };
  $('#pOk').onclick = async () => {
    if (need.t) {
      const t = $('#pT').value.trim();
      if (t && semTitulo({ titulo: t, isbn: b.isbn })) { toast('O título não pode ser o código.', 2500); return; }
      if (t) { b.titulo = t; if ($('#pA') && $('#pA').value.trim()) b.autores = $('#pA').value.trim(); autoSeries(b); }
    }
    if (need.c) { const c = ($('#pNew') && $('#pNew').value.trim()) || catSel; if (c) b.categoria = c; }
    if (!semTitulo(b) && b.pendente && b.autores) b.pendente = false;
    await save(b);
    pend.feitos++; pend.i++;
    viewPend(); window.scrollTo(0, 0);
  };
}
function nagHTML() {
  const due = cfg().lembrarBackup && backupNag && books.length >= 5 && Date.now() - (prefs.lastBackup || 0) > 30 * 864e5;
  if (!due) return '';
  return `<div class="note warn" id="nag">${prefs.lastBackup ? 'Seu último backup foi há mais de 30 dias.' : 'Você ainda não fez nenhum backup.'} Os livros ficam só neste aparelho.
    <div class="btns" style="margin-top:10px"><button class="btn sm ink" id="nagBak">${icon('down')}Fazer backup agora</button><button class="btn sm ghost" id="nagLater">Depois</button></div></div>`;
}

/* ---------- ajustes ---------- */
function viewSettings() {
  const c = cfg(), f = fis();
  const sel = (k, opts) => `<select class="in" data-cfg="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(c[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const sw = k => `<input type="checkbox" class="sw" data-cfg="${k}"${c[k] ? ' checked' : ''} aria-label="${k}">`;
  const row = (t, d, ctl) => `<label class="set"><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${ctl}</label>`;
  const y = new Date().getFullYear();
  app.innerHTML = `<div class="head"><a class="iconbtn" href="#painel" aria-label="Voltar">${icon('back')}</a><h2>Ajustes</h2></div>
  <section class="card"><h3>Aparência</h3>
    ${row('Tema', 'Automático segue o modo claro ou escuro do celular.', sel('tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]))}
    ${row('Tamanho do texto', '', sel('texto', [['normal', 'Normal'], ['grande', 'Grande']]))}
    ${row('Reduzir animações', 'Desliga os movimentos das lombadas e das janelas.', sw('calmo'))}
    ${row('Vibrar ao tocar', 'Vibração leve ao ler um código e ao deslizar pelas lombadas.', sw('vibrar'))}
  </section>
  <section class="card"><h3>Estante</h3>
    ${row('Abrir sempre em', '', sel('abrirEm', [['ultima', 'Último modo usado'], ['estante', 'Estante'], ['grade', 'Capas'], ['lista', 'Lista']]))}
    ${row('Cor das lombadas', 'Paleta harmônica ou a cor tirada da própria capa.', sel('corLombada', [['paleta', 'Paleta harmônica'], ['capa', 'Cor da capa']]))}
    ${row('Objetos nas prateleiras', 'Plantinha, câmera e outros enfeites nos espaços vazios.', sw('decor'))}
  </section>
  <section class="card"><h3>Cadastro</h3>
    ${row('Situação dos livros novos', '', sel('statusPadrao', STATUS.map(x => [x.k, x.l])))}
    ${row('Formato padrão', '', sel('formatoPadrao', [['Físico', 'Físico'], ['E-book', 'E-book'], ['Audiolivro', 'Audiolivro']]))}
    ${row('Buscar a capa sozinho', 'Procura a capa da mesma edição ao cadastrar.', sw('capaAuto'))}
    ${row('Exigir foto quando não houver capa', 'O livro só é salvo depois da foto da capa.', sw('exigirCapa'))}
  </section>
  <section class="card" id="fisCard"><h3>Estante física</h3>
    <p class="small mute" style="margin-top:0">Com a sua estante descrita aqui, o app diz em que módulo, prateleira e posição cada livro fica, desenha a estante igual à real e monta o mapa de arrumação.</p>
    ${row('Usar a estante física', '', `<input type="checkbox" class="sw" data-fis="ativo"${f.ativo ? ' checked' : ''} aria-label="Usar a estante física">`)}
    <div class="${f.ativo ? '' : 'hide'}" id="fisOpts">
      ${row('Módulos', 'Da esquerda para a direita.', `<input class="in" data-fis="modulos" inputmode="numeric" value="${f.modulos}" style="width:80px;text-align:center">`)}
      ${row('Prateleiras por módulo', 'Contadas de cima para baixo.', `<input class="in" data-fis="prateleiras" inputmode="numeric" value="${f.prateleiras}" style="width:80px;text-align:center">`)}
      ${row('Largura útil da prateleira', 'Em centímetros, por dentro.', `<input class="in" data-fis="largura" inputmode="numeric" value="${f.largura}" style="width:80px;text-align:center">`)}
      ${row('Cada categoria começa numa prateleira nova', '', `<input type="checkbox" class="sw" data-fis="novaPorCategoria"${f.novaPorCategoria ? ' checked' : ''} aria-label="Categoria em prateleira nova">`)}
      ${row('Deixar e-books e audiolivros de fora', '', `<input type="checkbox" class="sw" data-fis="ignorarDigitais"${f.ignorarDigitais ? ' checked' : ''} aria-label="Ignorar digitais">`)}
      <div class="btns" style="margin:12px 0 14px"><a class="btn sm ink wide" href="#mapa">${icon('map')}Ver o mapa da estante</a></div>
    </div>
  </section>
  <section class="card"><h3>Leitura e empréstimos</h3>
    ${row('Meta de livros em ' + y, '', `<input class="in" id="metaIn" inputmode="numeric" value="${+prefs.metas[y] || 12}" style="width:90px;text-align:center">`)}
    ${row('Avisar sobre empréstimos', 'Lembrete na estante, com mensagem pronta no WhatsApp.', sel('lembreteEmprestimo', [['0', 'Nunca'], ['15', 'Depois de 15 dias'], ['30', 'Depois de 30 dias'], ['60', 'Depois de 60 dias'], ['90', 'Depois de 90 dias']]))}
  </section>
  <section class="card" id="drvCard"><h3>Backup no Google Drive</h3>
    <p class="small mute" style="margin-top:0">Guarda uma cópia da estante no seu Drive (arquivo “${DRV_NAME}”) e restaura em qualquer aparelho. Precisa de um ID de cliente do Google, criado uma vez só: o passo a passo está no LEIA-ME.</p>
    <label class="f"><span>ID do cliente Google (OAuth)</span><input class="in" id="drvCid" value="${esc(drv().clientId)}" placeholder="0000-xxxx.apps.googleusercontent.com" autocomplete="off" spellcheck="false" style="font-size:14px"></label>
    ${row('Backup automático', 'Depois de mudanças, quando o app sai da tela. Uma vez por sessão o Google pode pedir para confirmar a conta.', `<input type="checkbox" class="sw" id="drvAuto"${drv().auto ? ' checked' : ''} aria-label="Backup automático no Drive">`)}
    <p class="small" id="drvSt" style="margin:10px 0">${drv().last ? `Último backup no Drive: ${fmtDate(isoOf(drv().last))}, ${new Date(drv().last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : 'Ainda não conectado.'}</p>
    <div class="btns" style="flex-direction:column;margin-bottom:14px"><button class="btn ink wide" id="drvNow">${icon('cloud')}${drv().last ? 'Fazer backup no Drive agora' : 'Conectar ao Google Drive'}</button><button class="btn wide" id="drvRest">${icon('up')}Restaurar do Drive</button></div>
  </section>
  <section class="card"><h3>Seus dados</h3>
    <p class="small mute" style="margin-top:0">Os livros ficam guardados só neste aparelho. O backup restaura tudo, inclusive comentários, citações e fotos de capa.
      ${prefs.lastBackup ? `Último backup: ${fmtDate(isoOf(prefs.lastBackup))}.` : 'Nenhum backup feito ainda.'}</p>
    ${row('Lembrar de fazer backup', 'Aviso na estante a cada 30 dias.', sw('lembrarBackup'))}
    <div class="btns" style="flex-direction:column;margin:12px 0 10px">
      <button class="btn pri wide" id="bak"${books.length ? '' : ' disabled'}>${icon('down')}Fazer backup (.json)</button>
      <button class="btn wide" id="xls"${books.length ? '' : ' disabled'}>${icon('down')}Exportar planilha (.xlsx)</button>
      <button class="btn wide" id="res">${icon('up')}Restaurar backup</button>
      ${installEvt ? `<button class="btn ink wide" id="inst">Instalar o app na tela inicial</button>` : ''}
    </div>
    <p class="small mute" id="persist"></p>
  </section>
  <section class="card"><h3>Zona de perigo</h3>
    <p class="small mute" style="margin-top:0">Remove de uma vez todos os ${books.length} livros deste aparelho, com comentários, citações e fotos. Os ajustes continuam.</p>
    <button class="btn danger wide" id="wipe"${books.length ? '' : ' disabled'} style="margin-bottom:14px">${icon('trash')}Apagar todo o catálogo</button>
  </section>
  <p class="small mute" style="text-align:center">Ex Libris v3.2</p>`;
  $$('[data-cfg]').forEach(el => el.onchange = () => {
    const k = el.dataset.cfg;
    prefs.cfg = { ...cfg(), [k]: el.type === 'checkbox' ? el.checked : el.value };
    if (k === 'abrirEm' && el.value !== 'ultima') prefs.ui.modo = el.value;
    if (k === 'lembrarBackup') backupNag = true;
    savePrefs(); applyCfg(); toast('Ajuste salvo.', 1400);
  });
  $('#metaIn').onchange = e => { const v = parseInt(e.target.value); if (v > 0) { prefs.metas[y] = v; savePrefs(); toast('Meta salva.', 1400); } };
  $('#bak').onclick = exportBackup;
  $('#xls').onclick = exportXlsx;
  $('#res').onclick = () => $('#pickBackup').click();
  $('#wipe').onclick = wipeAll;
  $$('[data-fis]').forEach(el => el.onchange = () => {
    const k = el.dataset.fis;
    let v = el.type === 'checkbox' ? el.checked : Math.max(1, Math.min(k === 'largura' ? 400 : 50, parseInt(el.value) || FIS0[k]));
    if (el.type !== 'checkbox') el.value = v;
    prefs.fisica = { ...fis(), [k]: v };
    locCache = null; savePrefs();
    if (k === 'ativo') $('#fisOpts').classList.toggle('hide', !v);
    if (k === 'ativo' && v && !prefs.ui.ordem) prefs.ui.ordem = 'estante';
    toast(k === 'ativo' && v ? 'Estante física ligada. Confira módulos, prateleiras e largura.' : 'Ajuste salvo.', 2200);
  });
  $('#drvCid').onchange = e => { prefs.drive = { ...drv(), clientId: e.target.value.trim(), fileId: '' }; drvTok = null; savePrefs(); toast('ID salvo.', 1400); };
  $('#drvAuto').onchange = e => { prefs.drive = { ...drv(), auto: e.target.checked }; savePrefs(); };
  $('#drvNow').onclick = async () => {
    const st = $('#drvSt'); st.textContent = 'Conectando ao Google Drive…';
    const antes = books.length;
    try { await driveBackup(true); if (books.length !== antes) viewSettings(); $('#drvSt').textContent = `Backup salvo no Drive agora (${books.length} livros).`; toast('Backup salvo no Google Drive.'); }
    catch (e) { st.textContent = 'Não deu certo: ' + e.message; }
  };
  $('#drvRest').onclick = async () => {
    const st = $('#drvSt'); st.textContent = 'Buscando o backup no Drive…';
    try {
      const data = await driveRestore();
      if (!data || !Array.isArray(data.books)) throw new Error('o arquivo do Drive não é um backup válido.');
      const k = books.length ? await ask(`<h3>Restaurar ${data.books.length} livros do Drive?</h3><p>Backup de ${data.exportadoEm ? fmtDate(isoOf(Date.parse(data.exportadoEm))) : 'data desconhecida'}. Juntar com a estante atual mantém a versão mais recente de cada livro.</p>`,
        [['merge', 'Juntar com a estante atual', 'pri'], ['replace', 'Substituir tudo pelo backup'], ['cancel', 'Cancelar', 'ghost']]) : 'replace';
      if (k === 'cancel') { st.textContent = 'Restauração cancelada.'; return; }
      const n = await restoreData(data, k);
      prefs.drive = { ...drv(), fileId: data._id }; driveDirty = true; savePrefs(); // este aparelho passa a cuidar deste backup
      st.textContent = `${n} livros restaurados do Drive.`; toast(`${n} livros restaurados do Drive.`);
    } catch (e) { st.textContent = 'Não deu certo: ' + e.message; }
  };
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; viewSettings(); };
  const pe = $('#persist');
  Promise.all([navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : false, navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : null]).then(([p, est]) => {
    if (!pe.isConnected) return;
    const mb = est && est.usage ? ` O app ocupa ${(est.usage / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB.` : '';
    pe.textContent = (p ? 'Armazenamento protegido: o navegador não apaga estes dados sozinho.' : 'Dica: instale o app para que o navegador proteja os dados guardados.') + mb;
  });
}
async function wipeAll() {
  const n = books.length;
  if (!n) return;
  const k = await ask(`<h3>Apagar todo o catálogo?</h3><p>Os ${n} livros saem deste aparelho, com comentários, citações e fotos de capa. Não dá para desfazer.</p>`,
    [['bak', icon('down') + 'Fazer backup antes', 'ink'], ['go', 'Continuar para apagar', 'danger'], ['cancel', 'Cancelar', 'ghost']]);
  if (k === 'bak') { await exportBackup(); return; }
  if (k !== 'go') return;
  const ok = await new Promise(res => {
    const s = document.createElement('div');
    s.className = 'sheet';
    s.innerHTML = `<div role="dialog" aria-modal="true"><h3>Confirme</h3><p>Digite <b>APAGAR</b> para remover os ${n} livros.</p>
      <input class="in" id="wipeIn" autocomplete="off" autocapitalize="characters" aria-label="Digite APAGAR">
      <div class="btns" style="flex-direction:column;margin-top:14px"><button class="btn danger wide" id="wipeGo" disabled>Apagar ${n} livros</button><button class="btn ghost wide" id="wipeNo">Cancelar</button></div></div>`;
    document.body.append(s);
    const i = $('#wipeIn', s), g = $('#wipeGo', s);
    i.oninput = () => { g.disabled = i.value.trim().toUpperCase() !== 'APAGAR'; };
    g.onclick = () => { s.remove(); res(true); };
    $('#wipeNo', s).onclick = () => { s.remove(); res(false); };
    s.addEventListener('click', e => { if (e.target === s) { s.remove(); res(false); } });
    i.focus();
  });
  if (!ok) return;
  await store.clear();
  books = [];
  // solta o backup do Drive: o próximo envio pergunta antes de gravar por cima dele
  prefs.drive = { ...drv(), fileId: '', last: 0 }; driveDirty = false; savePrefs();
  if (window.caches) caches.delete('exlibris-capas').catch(() => {});
  libScroll = 0;
  toast('Catálogo apagado.');
  go('biblioteca');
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
  ['Série / coleção', 18, 's', b => b.serie], ['Nº na série', 9, 's', b => b.volume],
  ['Lugar físico', 22, 's', b => locText(locOf(b), true)], ['Assuntos', 28, 'wrap', b => b.assuntos], ['CDD', 10, 's', b => b.cdd], ['CDU', 12, 's', b => b.cdu],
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
  return k;
}
function exportXlsx() {
  const list = estanteOrder();
  const quotes = list.flatMap(b => (b.citacoes || []).map(q => [b.titulo, entradaDe(b), q.texto, q.pagina, q.em]));
  const blob = XlsxWriter.build([
    { name: 'Biblioteca', cols: COLS.map(([h, w, t]) => ({ h, w, t })), rows: list.map((b, i) => COLS.map(c => { const v = c[3](b, i); return v === undefined || v === null ? '' : v; })) },
    { name: 'Citações', cols: [{ h: 'Livro', w: 34, t: 'wrap' }, { h: 'Autor', w: 24 }, { h: 'Citação', w: 70, t: 'wrap' }, { h: 'Página', w: 9, t: 'n' }, { h: 'Guardada em', w: 13, t: 'd' }], rows: quotes },
    ...(locations() ? [{ name: 'Mapa da estante', cols: [{ h: 'Módulo', w: 9, t: 'n' }, { h: 'Prateleira', w: 11, t: 'n' }, { h: 'Posição', w: 9, t: 'n' }, { h: 'Categoria', w: 22 }, { h: 'Autor (entrada)', w: 26 }, { h: 'Título', w: 40, t: 'wrap' }, { h: 'Série', w: 20 }],
      rows: list.map(b => [b, locOf(b)]).filter(([, l]) => l).map(([b, l]) => [l.mod, l.prat, l.pos, b.categoria, entradaDe(b), b.titulo, serieTxt(b)]) }] : [])
  ]);
  deliver(blob, `ex-libris-biblioteca-${today()}.xlsx`, 'Planilha');
}
const backupData = () => ({ app: 'ex-libris', versao: 3, exportadoEm: new Date().toISOString(), prefs: { ...prefs, drive: { ...prefs.drive, fileId: '' } }, books: books.map(clean) });
async function restoreData(data, mode) {
  if (mode === 'replace') { await store.clear(); books = []; }
  const novos = [];
  for (const raw of data.books) {
    if (!raw || typeof raw !== 'object' || !raw.id) continue;
    const b = newBook(raw);
    fixTexto(b);
    autoSeries(b);
    const cur = books.find(x => x.id === b.id);
    if (cur && cur.atualizado >= b.atualizado) continue;
    const i = books.findIndex(x => x.id === b.id);
    if (i < 0) books.push(b); else books[i] = b;
    novos.push(b);
  }
  await store.putMany(novos);
  if (data.prefs) {
    if (data.prefs.metas) prefs.metas = { ...data.prefs.metas, ...prefs.metas };
    if (data.prefs.fisica && !fis().ativo) prefs.fisica = { ...FIS0, ...data.prefs.fisica };
    savePrefs();
  }
  return novos.length;
}
async function exportBackup() {
  const data = backupData();
  return deliver(new Blob([JSON.stringify(data)], { type: 'application/json' }), `ex-libris-backup-${today()}.json`, 'Cópia de segurança')
    .then(k => { if (k !== 'cancel') { prefs.lastBackup = Date.now(); backupNag = false; savePrefs(); const n = $('#nag'); if (n) n.remove(); } });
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
  const n = await restoreData(data, k);
  toast(`${n} ${n === 1 ? 'livro restaurado' : 'livros restaurados'}.`);
  route();
});

/* ---------- backup no Google Drive ---------- */
// Usa só a permissão drive.file: o app enxerga apenas o arquivo que ele mesmo cria no seu Drive.
const GIS = 'https://accounts.google.com/gsi/client';
const DRV_NAME = 'Ex Libris - backup.json';
let drvTok = null, drvExp = 0, driveDirty = false, drvBusy = false;
const drv = () => ({ clientId: '', fileId: '', last: 0, auto: true, ...(prefs.drive || {}) });
const drvTokenOk = () => drvTok && Date.now() < drvExp - 60000;
async function driveToken(interactive) {
  if (drvTokenOk()) return drvTok;
  const cid = drv().clientId.trim();
  if (!cid) throw new Error('falta o ID do cliente Google em Ajustes.');
  await loadScript(GIS);
  return new Promise((res, rej) => {
    const tc = google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => { if (r.error) rej(new Error(r.error_description || r.error)); else { drvTok = r.access_token; drvExp = Date.now() + (+r.expires_in || 3600) * 1000; res(drvTok); } },
      error_callback: e => rej(new Error(e && e.type === 'popup_closed' ? 'janela fechada antes de concluir.' : 'não foi possível entrar na conta Google.'))
    });
    tc.requestAccessToken({ prompt: interactive && !drv().fileId ? 'consent' : '' });
  });
}
async function driveFind(tok) {
  const q = encodeURIComponent(`name='${DRV_NAME}' and trashed=false`);
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`, { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('Drive respondeu ' + r.status);
  const j = await r.json();
  return j.files && j.files[0] ? j.files[0].id : '';
}
async function driveRead(tok, id) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('Drive respondeu ' + r.status);
  return r.json();
}
// Já existe um backup no Drive e este aparelho nunca gravou nem restaurou esse arquivo (celular novo, catálogo apagado…):
// nunca grava por cima sem perguntar. Devolve true quando juntou os livros do Drive com os daqui.
async function driveConfirm(tok, id, interactive) {
  if (!interactive) throw new Error('confirme o backup em Ajustes.');
  let data = null;
  try { data = await driveRead(tok, id); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  const n = data && Array.isArray(data.books) ? data.books.length : -1;
  if (n === 0) return false;
  if (n < 0 && !books.length) throw new Error('há um arquivo de backup no Drive que não consegui ler, e não gravei nada por cima dele.');
  const k = await ask(n > 0
    ? `<h3>Já há um backup no Drive, com ${n} ${n === 1 ? 'livro' : 'livros'}</h3><p>${data.exportadoEm ? `Ele é de ${fmtDate(isoOf(Date.parse(data.exportadoEm)))}. ` : ''}Neste aparelho há ${books.length}. Trazer os livros do Drive mantém a versão mais recente de cada um.</p>`
    : `<h3>O backup que está no Drive não pôde ser lido</h3><p>Substituir pelos ${books.length} livros deste aparelho?</p>`,
    [...(n > 0 ? [['juntar', books.length ? 'Juntar com os livros daqui' : 'Trazer os livros do Drive', 'pri']] : []),
      ...(books.length ? [['trocar', 'Substituir pelo que está neste aparelho']] : []), ['cancel', 'Cancelar', 'ghost']]);
  if (k === 'cancel') throw new Error('você cancelou, e o backup do Drive continua como estava.');
  if (k !== 'juntar') return false;
  await restoreData(data, 'merge');
  return true;
}
async function driveBackup(interactive) {
  if (drvBusy) return;
  drvBusy = true;
  let juntou = false;
  try {
    const tok = await driveToken(interactive);
    const d = drv();
    let id = d.fileId;
    if (!id) { id = await driveFind(tok); if (id) juntou = await driveConfirm(tok, id, interactive); }
    const bd = 'exlibris' + Date.now();
    const meta = id ? { name: DRV_NAME } : { name: DRV_NAME, mimeType: 'application/json', description: 'Backup do app Ex Libris (catálogo de livros).' };
    const body = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(backupData())}\r\n--${bd}--`;
    const url = id ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart&fields=id` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
    let r = await fetch(url, { method: id ? 'PATCH' : 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'multipart/related; boundary=' + bd }, body });
    if (r.status === 404 && id) { prefs.drive = { ...d, fileId: '' }; drvBusy = false; return driveBackup(interactive); }
    if (!r.ok) throw new Error('Drive respondeu ' + r.status);
    const j = await r.json();
    prefs.drive = { ...drv(), fileId: j.id, last: Date.now() };
    prefs.lastBackup = Date.now();
    driveDirty = false;
    savePrefs();
  } finally { drvBusy = false; }
  if (juntou && $('#results, .empty')) route();
}
async function driveRestore() {
  const tok = await driveToken(true);
  const id = drv().fileId || await driveFind(tok);
  if (!id) throw new Error('não achei nenhum backup do Ex Libris neste Drive.');
  const data = await driveRead(tok, id);
  if (data) data._id = id;
  return data;
}
function driveNagHTML() {
  const d = drv();
  if (!d.clientId || !d.auto || !books.length) return '';
  if (Date.now() - (d.last || 0) < 864e5 || drvTokenOk()) return '';
  return `<div class="note" id="drvNag">${icon('cloud')} ${d.last ? `Último backup no Google Drive: ${fmtDate(isoOf(d.last))}.` : 'O backup no Google Drive ainda não foi feito.'}
    <div class="btns" style="margin-top:10px"><button class="btn sm ink" id="drvSync">Sincronizar agora</button></div></div>`;
}
// backup automático: quando o app sai da tela e houve mudança (e a conta Google já está liberada nesta sessão)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && driveDirty && drv().auto && drv().clientId && drvTokenOk()) driveBackup(false).catch(() => {});
});
setInterval(() => { if (driveDirty && drv().auto && drvTokenOk() && Date.now() - (drv().last || 0) > 10 * 60000) driveBackup(false).catch(() => {}); }, 60000);

/* ---------- início ---------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
(async () => {
  try {
    await store.open();
    books = ((await store.all()) || []).map(b => newBook(b));
    const p = await store.get('prefs');
    if (p) {
      prefs = { ...prefs, ...p, ui: { ...prefs.ui, ...(p.ui || {}) }, metas: p.metas || {}, cfg: { ...CFG0, ...(p.cfg || {}) } };
      if (prefs.cfg.abrirEm !== 'ultima') prefs.ui.modo = prefs.cfg.abrirEm;
      if (!p.v2) { prefs.ui.modo = 'estante'; prefs.ui.ordem = 'estante'; prefs.v2 = true; savePrefs(); }
      prefs.fisica = { ...FIS0, ...(p.fisica || {}) }; prefs.drive = { clientId: '', fileId: '', last: 0, auto: true, ...(p.drive || {}) }; prefs.ui.fx = { ...FX0, ...((p.ui || {}).fx || {}) };
    }
  } catch (e) {
    app.innerHTML = `<div class="note warn" style="margin-top:40px">Este navegador não permitiu guardar dados (${esc(e.message)}). Abra o app no Chrome, fora da janela anônima.</div>`;
    return;
  }
  if (!prefs.textoV31 && window.Texto) {
    const mudou = books.filter(fixTexto);
    if (mudou.length) { await store.putMany(mudou); setTimeout(() => toast(`Corrigi maiúsculas e traduzi categorias em ${mudou.length} ${mudou.length === 1 ? 'livro' : 'livros'}.`, 4500), 1200); }
    prefs.textoV31 = true; savePrefs();
  }
  if (!prefs.seriesV3) {
    const mudou = books.filter(b => autoSeries(b));
    if (mudou.length) { await store.putMany(mudou); setTimeout(() => toast(`Preenchi a série de ${mudou.length} ${mudou.length === 1 ? 'livro' : 'livros'} a partir dos títulos.`, 4000), 900); }
    prefs.seriesV3 = true; savePrefs();
  }
  applyCfg();
  if (/[?&]teste\b/.test(location.search)) window.__teste = { onCode, quickAdd };
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // procura versão nova ao abrir e sempre que o app volta para a tela
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 30 * 60 * 1000);
    }).catch(() => {});
    const had = !!navigator.serviceWorker.controller;
    let done = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!had || done) return;
      done = true;
      if (cam || /^#(novo|editar-|ficha|escanear)/.test(location.hash)) { toast('Nova versão do app pronta. Ela entra na próxima vez que você abrir.', 5000); return; }
      try { sessionStorage.setItem('exlibrisAtualizado', '1'); } catch (e) {}
      location.reload();
    });
    try { if (sessionStorage.getItem('exlibrisAtualizado')) { sessionStorage.removeItem('exlibrisAtualizado'); setTimeout(() => toast('App atualizado para a versão mais recente.', 3500), 600); } } catch (e) {}
  }
})();
}
