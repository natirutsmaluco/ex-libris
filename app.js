/* Ex Libris — app */
{
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

const STATUS = [
  { k: 'lendo', l: 'Lendo', c: '#2c6fd1' },
  { k: 'quero', l: 'Quero ler', c: '#c9861a' },
  { k: 'lido', l: 'Lido', c: '#2d8a52' },
  { k: 'consulta', l: 'Consulta', c: '#8a63c4' },
  { k: 'abandonado', l: 'Abandonado', c: '#8a8d94' }
];
const ST = Object.fromEntries(STATUS.map(s => [s.k, s]));
const FILTERS = [
  { k: 'todos', l: 'Todos', f: () => true },
  ...STATUS.map(s => ({ k: s.k, l: s.l, f: b => b.status === s.k })),
  { k: 'favoritos', l: 'Favoritos', f: b => b.favorito },
  { k: 'emprestados', l: 'Emprestados', f: b => !!b.emprestadoPara },
  { k: 'incompletos', l: 'Incompletos', f: b => b.pendente || !b.titulo }
];
const ORDERS = [['recentes', 'Adicionados por último'], ['titulo', 'Título (A–Z)'], ['autor', 'Autor (sobrenome)'], ['ano', 'Ano (mais novo)'], ['nota', 'Melhor avaliados']];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

let books = [];
let prefs = { ui: { q: '', filtro: 'todos', ordem: 'recentes', modo: 'grade' }, metas: {}, rapido: false };
let draft = null;
let installEvt = null;
let libScroll = 0;

/* ---------- armazenamento (IndexedDB) ---------- */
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
  put(b) { return this.req('books', 'readwrite', s => s.put(b)); },
  del(id) { return this.req('books', 'readwrite', s => s.delete(id)); },
  get(k) { return this.req('kv', 'readonly', s => s.get(k)); },
  set(k, v) { return this.req('kv', 'readwrite', s => s.put(v, k)); }
};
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
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
const firstAuthor = b => (b.autores || '').split(/\s*;\s*/)[0] || '';
const surname = n => { const p = n.includes(',') ? [n.split(',')[0]] : n.trim().split(/\s+/); return p[p.length - 1] || ''; };
const stripTags = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();
const safeSrc = s => /^(https:|data:image\/)/.test(s || '') ? s : '';
const icon = (id, cls = '') => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
const pct = b => { const t = +b.paginas, a = +b.paginaAtual; return t > 0 && a > 0 ? Math.min(100, Math.round(a / t * 100)) : 0; };

function newBook(data = {}) {
  return {
    id: uid(), isbn: '', titulo: '', subtitulo: '', autores: '', tradutores: '', editora: '', local: '', ano: '',
    edicao: '', paginas: '', idioma: '', serie: '', assuntos: '', cdd: '', cdu: '', sinopse: '', capaUrl: '', capa: '',
    formato: 'Físico', estante: '', status: 'quero', paginaAtual: '', inicio: '', fim: '', nota: 0, favorito: false,
    releituras: 0, historico: [], tags: '', comentarios: '', citacoes: [], emprestadoPara: '', emprestadoEm: '',
    aquisicaoData: '', aquisicaoOnde: '', preco: '', fonte: '', fichaTexto: '', pendente: false,
    criado: Date.now(), atualizado: Date.now(), ...data
  };
}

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
  const src = safeSrc(b.capa || b.capaUrl);
  const flags = (b.favorito ? `<span class="flag" title="Favorito">${icon('heart')}</span>` : '') +
    (b.emprestadoPara && !b.favorito ? `<span class="flag" title="Emprestado">${icon('hand')}</span>` : '');
  return `<div class="cover ${cls}" style="--h:${hue((b.titulo || '') + (b.autores || ''))}"><span class="ct">${esc(b.titulo || 'Sem título')}</span><span class="ca">${esc(firstAuthor(b))}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}${flags}</div>`;
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.cover')) e.target.remove(); }, true);

/* ---------- roteamento ---------- */
function route() {
  stopScanner();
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
  const tab = h === 'painel' ? 'painel' : (h === 'biblioteca' || h.startsWith('livro-') || h.startsWith('editar-')) ? 'biblioteca' : '';
  $$('.nav [data-nav]').forEach(a => a.dataset.nav === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('.nav').classList.toggle('hide', /^(escanear|novo|ficha|editar-)/.test(h));
  document.body.classList.toggle('nonav', /^(escanear|novo|ficha|editar-)/.test(h));
  if (h === 'biblioteca') requestAnimationFrame(() => window.scrollTo(0, libScroll)); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { if ($('#results')) libScroll = window.scrollY; route(); });
window.addEventListener('scroll', () => { const t = $('.top'); if (t) t.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

/* ---------- estante ---------- */
function filtered() {
  const ui = prefs.ui;
  const F = FILTERS.find(f => f.k === ui.filtro) || FILTERS[0];
  const terms = norm(ui.q).split(/\s+/).filter(Boolean);
  const list = books.filter(b => {
    if (!F.f(b)) return false;
    if (!terms.length) return true;
    const hay = norm([b.titulo, b.subtitulo, b.autores, b.tradutores, b.editora, b.isbn, b.tags, b.assuntos, b.serie, b.estante, b.emprestadoPara].join(' '));
    return terms.every(t => hay.includes(t));
  });
  const coll = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
  const by = {
    recentes: (a, b) => b.criado - a.criado,
    titulo: (a, b) => coll.compare(a.titulo, b.titulo),
    autor: (a, b) => coll.compare(surname(firstAuthor(a)), surname(firstAuthor(b))) || coll.compare(a.titulo, b.titulo),
    ano: (a, b) => (parseInt(b.ano) || 0) - (parseInt(a.ano) || 0),
    nota: (a, b) => (b.nota || 0) - (a.nota || 0) || coll.compare(a.titulo, b.titulo)
  };
  return list.sort(by[ui.ordem] || by.recentes);
}
function statusLine(b, stars) {
  if (b.status === 'lendo' && pct(b)) return `<div class="bar" title="${pct(b)}% lido"><i style="width:${pct(b)}%"></i></div>`;
  const s = ST[b.status] || ST.quero;
  return `<span class="st" style="--c:${s.c}"><i></i>${s.l}</span>${stars && b.nota ? `<div class="stars-s">${'★'.repeat(b.nota)}</div>` : ''}`;
}
const EMPTY_ART = `<svg class="card-art" viewBox="0 0 300 190" role="img" aria-label="Ficha de biblioteca em branco">
  <rect x="14" y="18" width="272" height="160" rx="6" fill="#000" opacity=".08"/>
  <rect x="8" y="8" width="272" height="160" rx="6" fill="#fffefb" stroke="#e3e1db"/>
  <rect x="8" y="34" width="272" height="2.5" fill="#c8372d"/>
  <g stroke="#bcd3ee" stroke-width="1.2">${[58, 78, 98, 118, 138].map(y => `<line x1="8" x2="280" y1="${y}" y2="${y}"/>`).join('')}</g>
  <rect x="26" y="48" width="120" height="6" rx="3" fill="#23211d" opacity=".75"/>
  <rect x="44" y="68" width="170" height="6" rx="3" fill="#23211d" opacity=".35"/>
  <rect x="44" y="88" width="130" height="6" rx="3" fill="#23211d" opacity=".35"/>
  <circle cx="144" cy="154" r="7" fill="#f4f3ef" stroke="#e3e1db"/></svg>`;

function viewLibrary() {
  const ui = prefs.ui;
  if (!books.length) {
    app.innerHTML = `<header class="top"><div class="brand"><h1>Ex Libris<span>.</span></h1></div></header>
      <div class="empty">${EMPTY_ART}<h2>Sua estante começa aqui</h2>
      <p class="mute">Aponte a câmera para o código de barras do livro e a ficha se preenche sozinha.</p>
      <div class="btns" style="justify-content:center;margin-top:18px"><a class="btn pri" href="#escanear">${icon('barcode')}Escanear o primeiro livro</a>
      <button class="btn" id="restoreEmpty">${icon('up')}Restaurar backup</button></div></div>`;
    $('#restoreEmpty').onclick = () => $('#pickBackup').click();
    return;
  }
  const counts = Object.fromEntries(FILTERS.map(f => [f.k, books.filter(f.f).length]));
  app.innerHTML = `<header class="top"><div class="brand"><h1>Ex Libris<span>.</span></h1><span class="count">${books.length} ${books.length === 1 ? 'livro' : 'livros'}</span></div>
    <label class="search">${icon('search')}<input id="q" type="search" placeholder="Título, autor, editora, ISBN, tag…" value="${esc(ui.q)}" autocomplete="off" aria-label="Buscar na estante"></label>
    <div class="chips" role="group" aria-label="Filtrar">${FILTERS.filter(f => f.k === 'todos' || counts[f.k] || ui.filtro === f.k)
      .map(f => `<button class="chip" data-f="${f.k}" aria-pressed="${ui.filtro === f.k}">${f.l}<b>${counts[f.k]}</b></button>`).join('')}</div></header>
    <div class="tools"><select class="sel" id="ordem" aria-label="Ordenar">${ORDERS.map(([k, l]) => `<option value="${k}"${ui.ordem === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <div class="btns"><button class="iconbtn" data-modo="grade" aria-pressed="${ui.modo === 'grade'}" aria-label="Ver capas">${icon('grid')}</button>
    <button class="iconbtn" data-modo="lista" aria-pressed="${ui.modo === 'lista'}" aria-label="Ver lista">${icon('rows')}</button></div></div>
    <div id="results"></div>`;
  renderResults();
  let t;
  $('#q').addEventListener('input', e => { ui.q = e.target.value; clearTimeout(t); t = setTimeout(() => { renderResults(); savePrefs(); }, 120); });
  $$('.chip').forEach(c => c.onclick = () => { ui.filtro = c.dataset.f; $$('.chip').forEach(x => x.setAttribute('aria-pressed', x === c)); renderResults(); savePrefs(); });
  $('#ordem').onchange = e => { ui.ordem = e.target.value; renderResults(); savePrefs(); };
  $$('[data-modo]').forEach(bn => bn.onclick = () => { ui.modo = bn.dataset.modo; $$('[data-modo]').forEach(x => x.setAttribute('aria-pressed', x === bn)); renderResults(); savePrefs(); });
}
function renderResults() {
  const list = filtered(), box = $('#results');
  if (!box) return;
  if (!list.length) { box.innerHTML = `<p class="mute" style="padding:30px 0;text-align:center">Nenhum livro com esse filtro${prefs.ui.q ? ` para “${esc(prefs.ui.q)}”` : ''}.</p>`; return; }
  box.innerHTML = prefs.ui.modo === 'lista'
    ? `<div class="list">${list.map(b => `<a class="row" href="#livro-${b.id}">${cover(b)}<div><div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(b.autores)}${b.ano ? ' · ' + esc(b.ano) : ''}</div>${statusLine(b)}</div><span class="stars-s">${b.nota ? '★'.repeat(b.nota) : ''}</span></a>`).join('')}</div>`
    : `<div class="grid">${list.map(b => `<a class="book" href="#livro-${b.id}">${cover(b)}<div class="bt">${esc(b.titulo || 'Sem título')}</div><div class="ba">${esc(firstAuthor(b))}</div>${statusLine(b, true)}</a>`).join('')}</div>`;
}

/* ---------- adicionar ---------- */
function viewAdd() {
  app.innerHTML = `<div class="head"><h2>Adicionar livro</h2></div>
    <div class="opts">
      <a class="opt main" href="#escanear"><span class="ic">${icon('barcode')}</span><b>Escanear o código de barras</b><small>Aponte a câmera para o ISBN, no verso do livro. Dá para cadastrar vários em sequência.</small></a>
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

async function findIsbn(raw, out) {
  const isbn = ISBN.normalize(raw);
  if (!isbn) { out.innerHTML = `<div class="note warn">Esse número não parece um ISBN válido. Confira os dígitos: são 10 ou 13, e os de 13 começam com 978 ou 979.</div>`; return false; }
  const dup = books.find(b => b.isbn === isbn);
  if (dup) {
    const k = await ask(`<h3>Esse livro já está na estante</h3><p>${esc(dup.titulo)}${dup.autores ? ' — ' + esc(firstAuthor(dup)) : ''}</p>`,
      [['abrir', 'Abrir a ficha', 'pri'], ['outro', 'Cadastrar outro exemplar'], ['cancel', 'Cancelar', 'ghost']]);
    if (k === 'abrir') { go('livro-' + dup.id); return true; }
    if (k !== 'outro') return false;
  }
  out.innerHTML = `<div class="loading"><span class="spin"></span>Procurando ${isbn} na BrasilAPI, no Google Books e na Open Library…</div>`;
  const offline = navigator.onLine === false;
  const data = offline ? null : await lookup(isbn).catch(() => null);
  if (data && data.sinopse) data.sinopse = stripTags(data.sinopse);
  draft = newBook({ ...(data || {}), isbn });
  draft._found = !!data; draft._offline = offline;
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
    scanMsg('Buscando ' + isbn + '…');
    const ok = await findIsbn(isbn, document.createElement('div'));
    if (!ok && location.hash === '#escanear') { viewScan(); }
  }
}
async function quickAdd(isbn) {
  const dup = books.find(b => b.isbn === isbn);
  if (dup) { scanLog('Já estava na estante: ' + dup.titulo); scanMsg('Aponte para o próximo'); return; }
  scanMsg('Buscando ' + isbn + '…');
  const data = navigator.onLine === false ? null : await lookup(isbn).catch(() => null);
  if (data && data.sinopse) data.sinopse = stripTags(data.sinopse);
  const b = newBook({ ...(data || {}), isbn, titulo: (data && data.titulo) || 'ISBN ' + isbn, pendente: !data });
  await save(b);
  scanLog(data ? 'Salvo: ' + b.titulo : `ISBN ${isbn} salvo sem dados. Complete depois em “Incompletos”.`);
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

/* ---------- foto da ficha catalográfica (OCR) ---------- */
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
    base.fichaTexto = txt;
    base.fonte = 'Foto da ficha catalográfica';
    base._fromFicha = true;
    if (base.isbn && !base._found && navigator.onLine !== false) {
      $('#ocrFill').disabled = true; $('#ocrFill').textContent = 'Completando com as bases…';
      const extra = await lookup(base.isbn).catch(() => null);
      if (extra) {
        for (const [k, v] of Object.entries(extra)) if (v && !base[k] && k !== 'fonte') base[k] = k === 'sinopse' ? stripTags(v) : v;
        base.fonte += ' + ' + extra.fonte;
      }
    }
    draft = base;
    go('novo');
  };
}

/* ---------- edição / conferência ---------- */
const F = (name, label, val, attrs = '') => `<label class="f"><span>${label}</span><input class="in" name="${name}" value="${esc(val)}" ${attrs}></label>`;
const T = (name, label, val, ph = '') => `<label class="f"><span>${label}</span><textarea class="in" name="${name}" placeholder="${ph}">${esc(val)}</textarea></label>`;
const S = (name, label, val, opts) => `<label class="f"><span>${label}</span><select class="in sel" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(val) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;

function viewEdit(src, existing) {
  if (!src) { go('adicionar'); return; }
  const b = JSON.parse(JSON.stringify(src));
  let note = '';
  if (!existing) {
    if (b._fromFicha) note = `<div class="note ok">Campos preenchidos a partir da foto da ficha. Revise com calma: a leitura automática às vezes troca letras.</div>`;
    else if (b._found) note = `<div class="note ok">Encontrei este livro em ${esc(b.fonte)}. Confira os campos e salve.</div>`;
    else if (b._offline) note = `<div class="note warn">Você está sem internet, então não deu para consultar as bases. Preencha à mão ou tente de novo depois.</div>`;
    else if (b.isbn) note = `<div class="note warn">Não encontrei o ISBN ${esc(b.isbn)} nas bases públicas.<div class="btns" style="margin-top:10px"><button class="btn" type="button" id="toFicha">${icon('card')}Fotografar a ficha</button></div></div>`;
  }
  const back = existing ? '#livro-' + b.id : '#adicionar';
  app.innerHTML = `<div class="head"><a class="iconbtn" href="${back}" aria-label="Voltar">${icon('back')}</a><h2>${existing ? 'Editar ficha' : 'Conferir e salvar'}</h2></div>
  ${note}
  <form id="ed" autocomplete="off">
  <fieldset><h3 class="lg">Catálogo</h3>
    <div class="coveredit"><div id="cvPrev">${cover(b)}</div><div class="btns" style="flex-direction:column">
      <button type="button" class="btn" id="cvShot">${icon('cam')}Fotografar a capa</button>
      <button type="button" class="btn ghost${b.capa ? '' : ' hide'}" id="cvDel">Remover foto</button></div></div>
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
  </fieldset>
  <fieldset><h3 class="lg">Leitura</h3>
    <div class="two">${S('status', 'Situação', b.status, STATUS.map(s => [s.k, s.l]))}${F('paginaAtual', 'Página atual', b.paginaAtual, 'inputmode="numeric"')}</div>
    <div class="two">${F('inicio', 'Comecei em', b.inicio, 'type="date"')}${F('fim', 'Terminei em', b.fim, 'type="date"')}</div>
    <div class="two">${S('nota', 'Nota', b.nota, [[0, 'Sem nota'], [1, '★'], [2, '★★'], [3, '★★★'], [4, '★★★★'], [5, '★★★★★']])}${F('releituras', 'Releituras', b.releituras || '', 'inputmode="numeric"')}</div>
    ${F('tags', 'Tags (separe com vírgula)', b.tags, 'placeholder="clube do livro, TCC, presente…"')}
    <label class="toggle" style="background:var(--soft);margin-bottom:14px"><input type="checkbox" name="favorito"${b.favorito ? ' checked' : ''}><span>Favorito</span></label>
    ${T('comentarios', 'Comentários', b.comentarios, 'O que achou, o que ficou, com quem quer conversar sobre ele…')}
  </fieldset>
  <fieldset><h3 class="lg">Exemplar</h3>
    <div class="two">${S('formato', 'Formato', b.formato, [['Físico', 'Físico'], ['E-book', 'E-book'], ['Audiolivro', 'Audiolivro']])}${F('estante', 'Onde fica', b.estante, 'placeholder="Sala, prateleira 2"')}</div>
    <div class="two">${F('aquisicaoData', 'Adquirido em', b.aquisicaoData, 'type="date"')}${F('preco', 'Preço (R$)', b.preco, 'inputmode="decimal"')}</div>
    ${F('aquisicaoOnde', 'Onde / como conseguiu', b.aquisicaoOnde, 'placeholder="Livraria, sebo, presente de…"')}
    <div class="two">${F('emprestadoPara', 'Emprestado para', b.emprestadoPara)}${F('emprestadoEm', 'Desde', b.emprestadoEm, 'type="date"')}</div>
  </fieldset>
  <div class="savebar"><a class="btn" href="${back}">Cancelar</a><button class="btn pri">Salvar</button></div>
  </form>`;

  if ($('#toFicha')) $('#toFicha').onclick = () => { draft = b; go('ficha'); };
  const pick = $('#pickCover');
  $('#cvShot').onclick = () => {
    pick.onchange = async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      b.capa = await shrink(f, 520);
      $('#cvPrev').innerHTML = cover(b); $('#cvDel').classList.remove('hide');
    };
    pick.click();
  };
  $('#cvDel').onclick = () => { b.capa = ''; $('#cvPrev').innerHTML = cover(b); $('#cvDel').classList.add('hide'); };

  $('#ed').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    for (const [k, v] of fd.entries()) b[k] = typeof v === 'string' ? v.trim() : v;
    b.favorito = fd.has('favorito');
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
async function shrink(file, max) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/* ---------- ficha do livro ---------- */
function headingName(n) {
  if (!n || n.includes(',')) return n || '';
  const p = n.trim().split(/\s+/);
  if (p.length < 2) return n;
  let cut = p.length - 1;
  if (/^(j[uú]nior|jr\.?|filho|neto|sobrinho)$/i.test(p[cut]) && p.length > 2) cut--;
  return p.slice(cut).join(' ') + ', ' + p.slice(0, cut).join(' ');
}
function fichaText(b) {
  const autores = (b.autores || '').split(/\s*;\s*/).filter(Boolean);
  const L = [];
  if (autores[0]) L.push(headingName(autores[0]));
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

function viewBook(id) {
  const b = books.find(x => x.id === id);
  if (!b) { go('biblioteca'); return; }
  const s = ST[b.status] || ST.quero;
  const meta = [b.editora, b.ano, b.paginas ? b.paginas + ' p.' : '', b.formato !== 'Físico' ? b.formato : ''].filter(Boolean).join(' · ');
  const showProg = b.status === 'lendo' || (+b.paginaAtual > 0 && b.status !== 'lido');
  const quotes = (b.citacoes || []).map((q, i) => `<blockquote class="quote">${esc(q.texto)}<small>${q.pagina ? 'p. ' + esc(q.pagina) : ''} <button data-qdel="${i}">apagar</button></small></blockquote>`).join('');
  const hist = (b.historico || []).filter(h => h.inicio || h.fim).map(h => `${fmtDate(h.inicio) || '?'} a ${fmtDate(h.fim) || '?'}`).join('; ');
  const kv = [['Formato', b.formato], ['Onde fica', b.estante], ['Adquirido', [fmtDate(b.aquisicaoData), b.aquisicaoOnde].filter(Boolean).join(' · ')],
    ['Preço', b.preco ? 'R$ ' + b.preco : ''], ['Tags', b.tags], ['Releituras', b.releituras || ''], ['Leituras anteriores', hist], ['Idioma', b.idioma]].filter(r => r[1]);

  app.innerHTML = `<div class="head"><a class="iconbtn" href="#biblioteca" aria-label="Voltar à estante">${icon('back')}</a><span style="flex:1"></span>
    <button class="iconbtn heart" id="fav" aria-pressed="${!!b.favorito}" aria-label="Favorito">${icon('heart')}</button>
    <a class="iconbtn" href="#editar-${b.id}" aria-label="Editar ficha">${icon('pen')}</a>
    <button class="iconbtn" id="del" aria-label="Excluir">${icon('trash')}</button></div>
  ${b.pendente ? `<div class="note warn">Ficha incompleta. <a href="#editar-${b.id}">Completar agora</a> ou <a href="#ficha" id="pendFicha">fotografar a ficha catalográfica</a>.</div>` : ''}
  <div class="hero">${cover(b)}<div><h1>${esc(b.titulo || 'Sem título')}</h1>${b.subtitulo ? `<div class="sub">${esc(b.subtitulo)}</div>` : ''}
    ${b.autores ? `<div class="by">${esc(b.autores.split(/\s*;\s*/).join(', '))}</div>` : ''}<div class="meta">${esc(meta)}</div></div></div>
  <div class="seg" role="group" aria-label="Situação da leitura">${STATUS.map(x => `<button data-st="${x.k}" style="--c:${x.c}" aria-pressed="${b.status === x.k}"><i></i>${x.l}</button>`).join('')}</div>
  <section class="panel">
    ${showProg ? `<div class="prog" style="margin-bottom:14px"><label for="pg">Estou na página</label><input class="in" id="pg" inputmode="numeric" value="${esc(b.paginaAtual)}">
      <span class="mute">${b.paginas ? 'de ' + esc(b.paginas) + ` · <b id="pgPct">${pct(b)}%</b>` : ''}</span><div class="bar"><i id="pgBar" style="width:${pct(b)}%"></i></div></div>` : ''}
    <div class="two"><label class="f"><span>Comecei em</span><input class="in" type="date" id="dIni" value="${esc(b.inicio)}"></label>
      <label class="f"><span>Terminei em</span><input class="in" type="date" id="dFim" value="${esc(b.fim)}"></label></div>
    <div class="stars" role="group" aria-label="Nota">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}" class="${b.nota >= n ? 'on' : ''}" aria-label="${n} de 5">${icon('star')}</button>`).join('')}</div>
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
      ? `<div class="note warn" style="margin:0">Emprestado para <b>${esc(b.emprestadoPara)}</b>${b.emprestadoEm ? ' desde ' + fmtDate(b.emprestadoEm) : ''}.<div class="btns" style="margin-top:10px"><button class="btn" id="devolvido">Foi devolvido</button></div></div>`
      : `<form id="lend" class="btns"><input class="in" id="lendTo" placeholder="Emprestar para…" style="flex:1"><button class="btn">${icon('hand')}Registrar</button></form>`}</div>
  </section>
  <h3 style="margin:24px 0 10px">Ficha catalográfica</h3>
  <div class="ficha">${esc(fichaText(b))}${b.cdd || b.cdu ? `<span class="cdd">${b.cdd ? 'CDD-' + esc(b.cdd) : ''}${b.cdd && b.cdu ? '   ' : ''}${b.cdu ? 'CDU-' + esc(b.cdu) : ''}</span>` : ''}</div>
  <p class="small mute">Montada a partir dos dados cadastrados${b.fonte ? '. Fonte: ' + esc(b.fonte) : ''}.</p>
  ${b.sinopse ? `<details class="panel"><summary>Sinopse</summary><p style="white-space:pre-line">${esc(b.sinopse)}</p></details>` : ''}
  ${b.fichaTexto ? `<details class="panel"><summary>Texto lido da foto da ficha</summary><pre style="white-space:pre-wrap;font-size:13px">${esc(b.fichaTexto)}</pre></details>` : ''}`;

  const upd = async (msg) => { await save(b); if (msg) toast(msg); };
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
}

/* ---------- painel de leituras ---------- */
function topN(list, n = 5) {
  const m = new Map();
  for (const v of list) { const k = v.trim(); if (k) m.set(k, (m.get(k) || 0) + 1); }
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
  const autores = topN(books.flatMap(b => (b.autores || '').split(/\s*;\s*/)));
  const assuntos = topN(books.flatMap(b => (b.assuntos || '').split(/\s*;\s*/)));
  const rank = (title, arr) => arr.length ? `<section class="panel"><h3>${title}</h3><ul class="rank">${arr.map(([k, v]) => `<li><span>${esc(k)}</span><b>${v}</b></li>`).join('')}</ul></section>` : '';

  app.innerHTML = `<header class="top"><div class="brand"><h1>Leituras</h1><span class="count">${y}</span></div></header>
  <section class="goal"><div class="big">${lidosAno.length}<small>/${goal}</small></div>
    <div><b>livros lidos em ${y}</b><div class="bar"><i style="width:${Math.min(100, lidosAno.length / goal * 100)}%"></i></div>
    <label class="small" style="display:flex;align-items:center;gap:8px;margin-top:10px">Meta do ano <input id="goal" inputmode="numeric" value="${goal}" aria-label="Meta de livros no ano"></label></div></section>
  <div class="stats">
    <div class="stat"><b>${books.length}</b><span>livros na estante</span></div>
    <div class="stat"><b>${lendo.length}</b><span>lendo agora</span></div>
    <div class="stat"><b>${books.filter(b => b.status === 'lido').length}</b><span>lidos no total</span></div>
    <div class="stat"><b>${paginasAno.toLocaleString('pt-BR')}</b><span>páginas lidas em ${y}</span></div>
  </div>
  <section class="panel"><h3>Lidos por mês em ${y}</h3><div class="months">${porMes.map((n, i) => `<div>${n ? `<em>${n}</em>` : ''}<i style="height:${n / maxM * 80}%"></i>${MESES[i]}</div>`).join('')}</div></section>
  ${books.length ? `<section class="panel"><h3>A estante por situação</h3><div class="stack">${STATUS.map(s => { const n = books.filter(b => b.status === s.k).length; return n ? `<i style="--c:${s.c};width:${n / total * 100}%" title="${s.l}: ${n}"></i>` : ''; }).join('')}</div>
    <div class="legend">${STATUS.filter(s => books.some(b => b.status === s.k)).map(s => `<span style="--c:${s.c}"><i></i>${s.l} ${books.filter(b => b.status === s.k).length}</span>`).join('')}</div></section>` : ''}
  ${lendo.length ? `<section class="panel"><h3>Lendo agora</h3><div class="list">${lendo.map(b => `<a class="row" href="#livro-${b.id}">${cover(b)}<div><div class="bt">${esc(b.titulo)}</div><div class="ba">${pct(b) ? pct(b) + '% · ' : ''}desde ${fmtDate(b.inicio) || '—'}</div><div class="bar"><i style="width:${pct(b)}%"></i></div></div><span></span></a>`).join('')}</div></section>` : ''}
  ${emp.length ? `<section class="panel"><h3>Emprestados</h3><ul class="rank">${emp.map(b => `<li><a href="#livro-${b.id}">${esc(b.titulo)}</a><span class="mute">${esc(b.emprestadoPara)}${b.emprestadoEm ? ', ' + fmtDate(b.emprestadoEm) : ''}</span></li>`).join('')}</ul></section>` : ''}
  ${rank('Autores mais presentes', autores)}${rank('Assuntos mais presentes', assuntos)}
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
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; viewPanel(); };
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { const e = $('#persist'); if (e) e.textContent = p ? 'Armazenamento protegido: o navegador não apaga estes dados sozinho.' : 'Dica: instale o app para que o navegador proteja os dados guardados.'; });
}

/* ---------- exportação ---------- */
const COLS = [
  ['ISBN', 16, 's', b => b.isbn], ['Título', 34, 'wrap', b => b.titulo], ['Subtítulo', 28, 'wrap', b => b.subtitulo],
  ['Autoria', 26, 'wrap', b => b.autores], ['Tradução', 20, 's', b => b.tradutores], ['Editora', 20, 's', b => b.editora],
  ['Local', 14, 's', b => b.local], ['Ano', 8, 'n', b => b.ano], ['Edição', 8, 's', b => b.edicao], ['Páginas', 9, 'n', b => b.paginas],
  ['Idioma', 11, 's', b => b.idioma], ['Série / coleção', 18, 's', b => b.serie], ['Assuntos', 28, 'wrap', b => b.assuntos],
  ['CDD', 10, 's', b => b.cdd], ['CDU', 12, 's', b => b.cdu], ['Formato', 11, 's', b => b.formato], ['Onde fica', 16, 's', b => b.estante],
  ['Situação', 12, 's', b => (ST[b.status] || ST.quero).l], ['Página atual', 11, 'n', b => b.paginaAtual], ['Progresso (%)', 12, 'n', b => pct(b) || ''],
  ['Comecei em', 13, 'd', b => b.inicio], ['Terminei em', 13, 'd', b => b.fim], ['Nota (0–5)', 10, 'n', b => b.nota || ''],
  ['Favorito', 9, 's', b => b.favorito ? 'Sim' : ''], ['Releituras', 10, 'n', b => b.releituras || ''],
  ['Leituras anteriores', 24, 'wrap', b => (b.historico || []).map(h => `${fmtDate(h.inicio) || '?'} a ${fmtDate(h.fim) || '?'}`).join('; ')],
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
  const coll = new Intl.Collator('pt-BR', { sensitivity: 'base' });
  const list = [...books].sort((a, b) => coll.compare(a.titulo, b.titulo));
  const quotes = list.flatMap(b => (b.citacoes || []).map(q => [b.titulo, firstAuthor(b), q.texto, q.pagina, q.em]));
  const blob = XlsxWriter.build([
    { name: 'Biblioteca', cols: COLS.map(([h, w, t]) => ({ h, w, t })), rows: list.map(b => COLS.map(c => { const v = c[3](b); return v === undefined || v === null ? '' : v; })) },
    { name: 'Citações', cols: [{ h: 'Livro', w: 34, t: 'wrap' }, { h: 'Autoria', w: 24 }, { h: 'Citação', w: 70, t: 'wrap' }, { h: 'Página', w: 9, t: 'n' }, { h: 'Guardada em', w: 13, t: 'd' }], rows: quotes }
  ]);
  deliver(blob, `ex-libris-biblioteca-${today()}.xlsx`, 'Planilha');
}
function exportBackup() {
  const data = { app: 'ex-libris', versao: 1, exportadoEm: new Date().toISOString(), prefs, books };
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
    books = (await store.all()) || [];
    const p = await store.get('prefs');
    if (p) prefs = { ...prefs, ...p, ui: { ...prefs.ui, ...(p.ui || {}) }, metas: p.metas || {} };
  } catch (e) {
    app.innerHTML = `<div class="note warn" style="margin-top:40px">Este navegador não permitiu guardar dados (${esc(e.message)}). Abra o app no Chrome, fora da janela anônima.</div>`;
    return;
  }
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
}
