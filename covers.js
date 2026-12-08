/* Ex Libris v2 — capas, cor da lombada e sugestão de categorias */
(function (root) {
  'use strict';
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  /* ---------- ISBN-13 → ISBN-10 (código usado pela Amazon) ---------- */
  function isbn10(i13) {
    if (!/^978\d{10}$/.test(i13 || '')) return null;
    const b = i13.slice(3, 12);
    let t = 0;
    for (let i = 0; i < 9; i++) t += +b[i] * (10 - i);
    const c = (11 - t % 11) % 11;
    return b + (c === 10 ? 'X' : c);
  }

  /* ---------- confere se a imagem existe e tem formato de capa ---------- */
  function probe(url, ms = 8000) {
    return new Promise(res => {
      if (!url) return res(null);
      const im = new Image();
      let done = false;
      const end = v => { if (!done) { done = true; clearTimeout(t); res(v); } };
      const t = setTimeout(() => end(null), ms);
      im.referrerPolicy = 'no-referrer';
      im.onload = () => {
        const w = im.naturalWidth, h = im.naturalHeight, r = h / w;
        end(w >= 60 && h >= 80 && r > 1.05 && r < 2.1 ? { w, h } : null);
      };
      im.onerror = () => end(null);
      im.src = url;
    });
  }

  const gbImg = v => {
    const l = v && v.imageLinks;
    if (!l) return '';
    return (l.extraLarge || l.large || l.medium || l.thumbnail || l.smallThumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', '');
  };
  // versão maior das miniaturas do Google Books (cai para a original se não existir)
  const gbBig = u => /books\.google|googleusercontent/.test(u) && !/fife=/.test(u) ? u + '&fife=w600-h900' : '';
  const STOP = /\b(editora|editorial|ed|livros|publicacoes|publishing|edicoes|ltda|sa|grupo|cia|companhia|das|de|do|da|e)\b/g;
  const pubKey = s => norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(STOP, ' ').replace(/\s+/g, '');
  const samePub = (a, b) => { const x = pubKey(a), y = pubKey(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
  const sameTitle = (a, b) => { const x = norm(a).replace(/[^a-z0-9]/g, ''), y = norm(b).replace(/[^a-z0-9]/g, ''); return !!x && !!y && (x.startsWith(y) || y.startsWith(x)); };
  const surname = n => { const p = String(n || '').replace(/\(.*?\)/g, '').trim().split(/\s+/); return p[p.length - 1] || ''; };

  /**
   * Lista capas possíveis, em ordem de confiança:
   *  tipo "edicao"  → pelo próprio ISBN (mesma edição)
   *  tipo "editora" → mesmo título e mesma editora (outra impressão / e-book da mesma edição)
   *  tipo "outra"   → mesmo título, outra editora ou edição (só aparece no seletor, nunca automática)
   */
  async function candidates(b, opts = {}) {
    const fetchJSON = root.fetchJSON;
    const out = [];
    const add = (url, src, tipo) => {
      if (!url || !/^https:/.test(url) || out.some(c => c.url === url)) return;
      out.push({ url, src, tipo, alt: gbBig(url) });
    };
    const isbn = b.isbn;
    const jobs = [];
    if (isbn) {
      if (b.capaUrl) add(b.capaUrl, 'Cadastro', 'edicao');
      jobs.push(fetchJSON(`https://brasilapi.com.br/api/isbn/v1/${isbn}`, 7000).then(d => add(d.cover_url, 'BrasilAPI', 'edicao')).catch(() => {}));
      const i10 = isbn10(isbn);
      if (i10) add(`https://m.media-amazon.com/images/P/${i10}.01._SCLZZZZZZZ_.jpg`, 'Amazon', 'edicao');
      jobs.push(fetchJSON(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, 7000)
        .then(d => (d.items || []).forEach(it => add(gbImg(it.volumeInfo), 'Google Books', 'edicao'))).catch(() => {}));
      add(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`, 'Open Library', 'edicao');
    }
    if (b.titulo && !opts.onlyIsbn) {
      const au = surname((b.autores || '').split(';')[0]);
      const q = `intitle:${b.titulo}` + (au ? ` inauthor:${au}` : '');
      jobs.push(fetchJSON(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=30&printType=books`, 8000)
        .then(d => (d.items || []).forEach(it => {
          const v = it.volumeInfo || {};
          if (!sameTitle(v.title, b.titulo)) return;
          add(gbImg(v), 'Google Books', b.editora && samePub(v.publisher, b.editora) ? 'editora' : 'outra');
        })).catch(() => {}));
      jobs.push(fetchJSON(`https://openlibrary.org/search.json?title=${encodeURIComponent(b.titulo)}${au ? '&author=' + encodeURIComponent(au) : ''}&fields=title,cover_i,publisher&limit=10`, 8000)
        .then(d => (d.docs || []).forEach(x => {
          if (!x.cover_i || !sameTitle(x.title, b.titulo)) return;
          add(`https://covers.openlibrary.org/b/id/${x.cover_i}-L.jpg`, 'Open Library', 'outra');
        })).catch(() => {}));
    }
    await Promise.all(jobs);
    const rank = { edicao: 0, editora: 1, outra: 2 };
    const pref = { BrasilAPI: 0, Cadastro: 1, Amazon: 2, 'Google Books': 3, 'Open Library': 4 };
    return out.sort((x, y) => rank[x.tipo] - rank[y.tipo] || pref[x.src] - pref[y.src]);
  }

  /** Testa as candidatas e devolve só as que carregam de verdade. */
  async function verify(list) {
    const r = await Promise.all(list.map(async c => {
      if (c.alt) { const big = await probe(c.alt); if (big) return { ...c, url: c.alt, ...big }; }
      const ok = await probe(c.url);
      return ok ? { ...c, ...ok } : null;
    }));
    return r.filter(Boolean);
  }

  /** Melhor capa automática: mesma edição, senão mesma editora. Nunca de outra edição. */
  async function best(b) {
    const list = (await candidates(b)).filter(c => c.tipo !== 'outra');
    for (const tier of ['edicao', 'editora']) {
      const ok = await verify(list.filter(c => c.tipo === tier));
      if (ok.length) return ok.sort((x, y) => (y.w >= 300) - (x.w >= 300))[0];
    }
    return null;
  }

  /* ---------- cor da lombada a partir da capa ---------- */
  function color(url) {
    return new Promise(res => {
      if (!url) return res(null);
      const im = new Image();
      if (!/^data:/.test(url)) im.crossOrigin = 'anonymous';
      const t = setTimeout(() => res(null), 9000);
      im.onload = () => {
        clearTimeout(t);
        try {
          const c = document.createElement('canvas'); c.width = 12; c.height = 18;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.drawImage(im, 0, 0, 12, 18);
          const d = x.getImageData(0, 0, 12, 18).data;
          let r = 0, g = 0, bl = 0, ws = 0;
          for (let i = 0; i < d.length; i += 4) {
            const R = d[i], G = d[i + 1], B = d[i + 2], mx = Math.max(R, G, B), mn = Math.min(R, G, B);
            const w = 0.12 + Math.pow(mx ? (mx - mn) / mx : 0, 2) * 2;
            r += R * w; g += G * w; bl += B * w; ws += w;
          }
          const h = v => Math.round(v / ws).toString(16).padStart(2, '0');
          res('#' + h(r) + h(g) + h(bl));
        } catch (e) { res(null); }
      };
      im.onerror = () => { clearTimeout(t); res(null); };
      im.src = url;
    });
  }

  /* ---------- sugestão de categoria ---------- */
  const CDD = {
    '0': 'Generalidades', '1': 'Filosofia', '15': 'Psicologia', '2': 'Religião', '3': 'Ciências sociais', '30': 'Sociologia',
    '305': 'Grupos sociais', '305.3': 'Gênero', '305.4': 'Feminismo', '305.8': 'Questão racial', '306': 'Cultura e sociedade', '306.7': 'Sexualidade',
    '32': 'Política', '33': 'Economia', '331': 'Trabalho', '335': 'Marxismo e socialismo', '34': 'Direito', '341': 'Direito internacional',
    '342': 'Direito constitucional', '343': 'Direito penal', '344': 'Direito do trabalho', '345': 'Direito penal', '346': 'Direito civil',
    '347': 'Processo', '36': 'Questões sociais', '37': 'Educação', '4': 'Línguas', '5': 'Ciências', '6': 'Tecnologia', '61': 'Saúde',
    '65': 'Gestão e marketing', '658.8': 'Marketing', '7': 'Artes', '72': 'Arquitetura', '74': 'Design', '741': 'Ilustração e quadrinhos',
    '741.5': 'Quadrinhos', '745': 'Design', '75': 'Pintura', '77': 'Fotografia', '78': 'Música', '79': 'Lazer e esportes', '791.43': 'Cinema',
    '8': 'Literatura', '81': 'Literatura americana', '82': 'Literatura inglesa', '83': 'Literatura alemã', '84': 'Literatura francesa',
    '85': 'Literatura italiana', '86': 'Literatura espanhola e latino-americana', '869': 'Literatura brasileira', '89': 'Literatura estrangeira',
    '9': 'História', '91': 'Geografia e viagens', '92': 'Biografias', '94': 'História da Europa', '98': 'História da América Latina', '981': 'História do Brasil'
  };
  const CDU = {
    '1': 'Filosofia', '14': 'Filosofia', '141.82': 'Marxismo e socialismo', '159.9': 'Psicologia', '2': 'Religião', '3': 'Ciências sociais',
    '316': 'Sociologia', '32': 'Política', '329': 'Marxismo e socialismo', '33': 'Economia', '331': 'Trabalho', '34': 'Direito',
    '34:331': 'Direito do trabalho', '349.2': 'Direito do trabalho', '342': 'Direito constitucional', '343': 'Direito penal',
    '347': 'Direito civil', '347.9': 'Processo', '396': 'Feminismo', '37': 'Educação', '7': 'Artes', '77': 'Fotografia',
    '791': 'Cinema', '8': 'Literatura', '821.134.3': 'Literatura em português', '9': 'História', '94': 'História'
  };
  const longest = (map, code) => {
    let best = '';
    for (const k of Object.keys(map)) if (code.startsWith(k) && k.length > best.length) best = k;
    return best ? map[best] : '';
  };
  /** Sugestões, da mais certeira para a menos. Categorias que você já usa vêm primeiro. */
  function suggest(b, existing = []) {
    const out = [];
    const push = s => { s = String(s || '').trim(); if (s && !out.some(x => norm(x) === norm(s))) out.push(s); };
    const hay = norm([b.assuntos, b.titulo, b.subtitulo, b.cdd && longest(CDD, b.cdd), b.cdu && longest(CDU, b.cdu)].join(' '));
    for (const c of existing) if (c && hay.includes(norm(c))) push(c);
    if (b.cdu) push(longest(CDU, b.cdu.replace(/\s/g, '')));
    if (b.cdd) push(longest(CDD, b.cdd.replace(/\s/g, '')));
    (b.assuntos || '').split(/\s*;\s*/).slice(0, 4).forEach(a => push(a.replace(/\s+-\s+.*$/, '').replace(/^./, m => m.toUpperCase())));
    if (!root.Texto) return out.slice(0, 6);
    const pt = [];
    for (const x of out) { const t = root.Texto.categoria(x); if (t && !pt.some(y => norm(y) === norm(t))) pt.push(t); }
    return pt.slice(0, 6);
  }

  Object.assign(root, { Covers: { candidates, verify, best, probe, color, isbn10 }, suggestCategory: suggest });
})(window);
