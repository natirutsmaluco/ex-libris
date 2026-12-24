/* Ex Libris — ISBN, consulta às bases e leitura da ficha catalográfica (CIP) */
(function (root) {
  'use strict';

  const ISBN = {
    clean: s => String(s || '').toUpperCase().replace(/[^0-9X]/g, ''),
    valid13(s) {
      if (!/^\d{13}$/.test(s)) return false;
      let t = 0;
      for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1);
      return (10 - t % 10) % 10 === +s[12];
    },
    valid10(s) {
      if (!/^\d{9}[\dX]$/.test(s)) return false;
      let t = 0;
      for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i);
      return t % 11 === 0;
    },
    to13(s) {
      const b = '978' + s.slice(0, 9);
      let t = 0;
      for (let i = 0; i < 12; i++) t += +b[i] * (i % 2 ? 3 : 1);
      return b + ((10 - t % 10) % 10);
    },
    /** devolve ISBN-13 válido ou null */
    normalize(s) {
      s = this.clean(s);
      if (s.length === 10 && this.valid10(s)) return this.to13(s);
      if (s.length === 13 && /^97[89]/.test(s) && this.valid13(s)) return s;
      return null;
    }
  };

  const LANG = { pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês', it: 'Italiano', de: 'Alemão', ja: 'Japonês' };
  const join = a => (a || []).filter(Boolean).join('; ');

  async function fetchJSON(url, ms = 9000) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(url, { signal: c.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  const SOURCES = {
    brasilapi: {
      label: 'BrasilAPI (CBL / Mercado Editorial)',
      async get(isbn) {
        const d = await fetchJSON(`https://brasilapi.com.br/api/isbn/v1/${isbn}`);
        return {
          titulo: d.title, subtitulo: d.subtitle, autores: join(d.authors), editora: d.publisher,
          local: d.location, ano: d.year ? String(d.year) : '', paginas: d.page_count || '',
          sinopse: d.synopsis, assuntos: join(d.subjects), capaUrl: d.cover_url
        };
      }
    },
    google: {
      label: 'Google Books',
      async get(isbn) {
        const d = await fetchJSON(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
        const v = d.items && d.items[0] && d.items[0].volumeInfo;
        if (!v) throw new Error('não encontrado');
        const img = v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail) || '';
        return {
          titulo: v.title, subtitulo: v.subtitle, autores: join(v.authors), editora: v.publisher,
          ano: (v.publishedDate || '').slice(0, 4), paginas: v.pageCount || '', sinopse: v.description,
          assuntos: join(v.categories), idioma: LANG[v.language] || v.language || '',
          capaUrl: img.replace(/^http:/, 'https:').replace('&edge=curl', '')
        };
      }
    },
    openlibrary: {
      label: 'Open Library',
      async get(isbn) {
        const [d, det] = await Promise.all([
          fetchJSON(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`),
          fetchJSON(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=details`).catch(() => null)
        ]);
        const v = d['ISBN:' + isbn];
        if (!v) throw new Error('não encontrado');
        const ddc = v.classifications && v.classifications.dewey_decimal_class;
        const ser = det && det['ISBN:' + isbn] && det['ISBN:' + isbn].details && (det['ISBN:' + isbn].details.series || [])[0];
        const sm = ser ? String(ser).match(/^(.*?)(?:\s*[;,]\s*(?:v\.|vol\.?|n\.?|nº|no\.)?\s*(\d+))?\s*$/i) : null;
        return {
          serie: sm ? sm[1].replace(/^\(|\)$/g, '').trim() : '', volume: sm && sm[2] ? sm[2] : '',
          titulo: v.title, subtitulo: v.subtitle, autores: join((v.authors || []).map(a => a.name)),
          editora: join((v.publishers || []).map(p => p.name)), local: join((v.publish_places || []).map(p => p.name)),
          ano: ((v.publish_date || '').match(/\d{4}/) || [''])[0], paginas: v.number_of_pages || '',
          assuntos: join((v.subjects || []).slice(0, 6).map(s => s.name)), cdd: ddc ? ddc[0] : '',
          capaUrl: v.cover ? (v.cover.large || v.cover.medium || '') : ''
        };
      }
    }
  };

  /** Consulta as três bases em paralelo e junta os dados (a primeira da ordem tem prioridade). */
  async function lookup(isbn) {
    const br = /^97(885|865)/.test(isbn);
    const order = br ? ['brasilapi', 'google', 'openlibrary'] : ['google', 'openlibrary', 'brasilapi'];
    const res = await Promise.allSettled(order.map(k => SOURCES[k].get(isbn)));
    const out = {}, used = [];
    res.forEach((r, i) => {
      if (r.status !== 'fulfilled' || !r.value || !r.value.titulo) return;
      used.push(SOURCES[order[i]].label);
      for (const [k, v] of Object.entries(r.value)) {
        const s = v == null ? '' : String(v).trim();
        if (s && !out[k]) out[k] = s;
      }
    });
    if (!used.length) return null;
    out.fonte = used.join(' + ');
    // caixa alta, Title Case, assuntos em inglês → padrão brasileiro
    return root.Texto ? { ...root.Texto.normalizar(out), fonte: out.fonte } : out;
  }

  /* ---------- Leitura da ficha catalográfica (texto vindo do OCR) ---------- */
  const HEADER = /dados\s+internacionais|cataloga[cç][aã]o\s+na\s+(publica|fonte)|c[aâ]mara\s+brasileira|\(\s*cip\s*\)|bibliotec[aá]ri|\bcrb\b|[ií]ndices?\s+para\s+cat|ficha\s+catalogr|elaborad[ao]\s+por|^\(?\s*(sp|rj|mg|brasil)\s*,?\s*brasil\)?$/i;

  function invertName(h) {
    // "Assis, Machado de, 1839-1908" → "Machado de Assis"
    const parts = h.replace(/,?\s*\d{4}\s*-\s*(\d{4})?\.?\s*$/, '').split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2 && !/\d/.test(parts[1])) return (parts[1] + ' ' + parts[0]).replace(/\s+/g, ' ').trim();
    return parts.join(', ');
  }

  function parseFicha(raw) {
    const text = String(raw || '').replace(/\r/g, '').replace(/[“”«»]/g, '"').replace(/[‐‑–—―]/g, '-').replace(/[|]/g, 'I');
    const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l.length > 1);
    const flat = lines.join(' ');
    const out = {};

    // ISBN (pode haver mais de um: pega o primeiro válido)
    const isbnRe = /ISBN[\s:.-]*((?:97[89][\s-]*)?(?:\d[\s-]*){8}\d[\s-]*[\dXx])/gi;
    let m;
    while ((m = isbnRe.exec(flat)) && !out.isbn) { const n = ISBN.normalize(m[1]); if (n) out.isbn = n; }
    if (!out.isbn) {
      const any = flat.match(/97[89](?:[\s-]?\d){10}/);
      if (any) { const n = ISBN.normalize(any[0]); if (n) out.isbn = n; }
    }
    if ((m = flat.match(/CDD[\s:.\-]*(?:\d{2}\.?\s*(?:ed\.?)?\s*[-:]?\s*)?(\d{3}(?:\.\d+)?)/i))) out.cdd = m[1];
    if ((m = flat.match(/CDU[\s:.\-]*(\d[\d.:()\/"=+\-]*[\d)])/i))) out.cdu = m[1];
    if ((m = flat.match(/(?:^|[\s;,(])(\d{2,4})\s*p\s*[.:;,)]/))) out.paginas = m[1];
    if ((m = flat.match(/(?:^|\s)(\d{1,2})\s*[ªa°º]?\s*\.?\s*ed(?:i[cç][aã]o)?\b\.?/i))) out.edicao = m[1] + 'ª';

    const body = lines.filter(l => !HEADER.test(l));
    // cabeçalho de autor: "Sobrenome, Nome[, datas]"
    let start = 0;
    if (body[0] && /^[A-ZÀ-Ý][\p{L}'\-]+(?:\s[\p{L}'\-]+)?,\s*[\p{L}]/u.test(body[0]) && !body[0].includes('/')) {
      out.autorPrincipal = body[0].replace(/\.$/, '');
      start = 1;
    }
    const rest = body.slice(start).join(' ');
    const slash = rest.search(/\s\/\s?|\s?\/\s/);
    if (slash > 0) {
      const tt = rest.slice(0, slash).trim();
      const [titulo, ...sub] = tt.split(/\s:\s/);
      out.titulo = titulo.replace(/^["']|["']$/g, '').trim();
      if (sub.length) out.subtitulo = sub.join(' : ').trim();
      const after = rest.slice(slash).replace(/^\s?\/\s?/, '');
      const resp = after.split(/\s*(?:\.\s*-{1,2}|\s-{2})\s*/)[0];
      const trad = resp.match(/tradu[cç][aã]o(?:\s+de)?\s*:?\s*([^;.]+)/i) || resp.match(/;\s*trad\.\s*([^;.]+)/i);
      if (trad) out.tradutores = trad[1].trim();
      const auth = resp.split(/;\s*/)[0].replace(/^(por|organiza[cç][aã]o( de)?|org\.)\s*/i, '').replace(/\.$/, '').trim();
      if (auth && auth.length < 120) out.autores = auth;
    } else if (rest) {
      out.titulo = rest.split(/\.\s/)[0].slice(0, 160).trim();
    }

    // série / coleção: "(Coleção Primeiros passos ; 23)" ou "(Série Clássicos ; v. 2)"
    if ((m = flat.match(/\(\s*((?:Cole[cç][aã]o|S[ée]rie|Biblioteca|Cl[áa]ssicos|Os pensadores|Pensamento)[^;()]{1,60}?)\s*(?:;\s*(?:v\.|vol\.?|n\.?|n[º°o]\.?)?\s*(\d{1,3}))?\s*\)/i))) {
      out.serie = m[1].trim(); if (m[2]) out.volume = m[2];
    }

    // local : editora, ano
    if ((m = flat.match(/([A-ZÀ-Ý][\p{L} .'\-]{1,40}?)\s*:\s*([^,:\/]{2,80}?),\s*(?:c\s*|©\s*)?\[?((?:1[5-9]|20)\d{2})/u))) {
      out.local = m[1].replace(/^.*-{1,2}\s*/, '').trim();
      out.editora = m[2].trim();
      out.ano = m[3];
    } else if ((m = flat.match(/\b(?:c|©)?\s*((?:19|20)\d{2})\b/))) out.ano = m[1];

    // assuntos: "1. Ficção brasileira 2. Romance I. Título"
    const tail = out.isbn ? flat.slice(flat.search(/ISBN/i)) : flat;
    const sm = tail.match(/(?:^|\s)1\s*\.\s+(.+?)(?=\s+I\s*\.\s+T[ií]tulo|\s+CDD|\s+CDU|\s+\d{2}-\d{4,5}|$)/i);
    if (sm) {
      const subj = sm[1].split(/\s+\d{1,2}\s*\.\s+/).map(s => s.replace(/[.\s]+$/, '').trim()).filter(s => s && s.length < 80 && !/^I+\.?$/.test(s));
      if (subj.length) out.assuntos = subj.join('; ');
    }
    if (!out.autores && out.autorPrincipal) out.autores = invertName(out.autorPrincipal);
    return out;
  }

  const api = { ISBN, lookup, parseFicha, invertName, SOURCES, fetchJSON };
  if (typeof module !== 'undefined') module.exports = api; else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
