/* Ex Libris — correção de textos vindos das bases (caixa alta, Title Case, assuntos em inglês) */
(function (root) {
  'use strict';
  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const low = s => String(s).toLocaleLowerCase('pt-BR');
  const cap1 = s => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

  /* ---------- limpeza geral ---------- */
  function limpar(s) {
    return String(s || '')
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/\[(recurso eletr[ôo]nico|e-?book|electronic resource|texto impresso)\]/gi, '')
      .replace(/[​﻿]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/([,;!?])(?=\p{L})/gu, '$1 ')
      .replace(/(\p{L}):(?=\p{L})/gu, '$1: ')
      .replace(/\s+:\s*/g, ': ')
      .replace(/([,.;:!?])\1+/g, '$1')
      .replace(/^["“'«\s]+(.*?)["”'»\s]+$/u, '$1')
      .replace(/[\s/,;:]+$/, '')
      .replace(/(\S)\.$/, (m, c) => /[A-Z]/.test(c) ? m : c)
      .trim();
  }

  /* ---------- detecção ---------- */
  function emCaixaAlta(s) {
    const L = String(s || '').match(/\p{L}/gu) || [], U = String(s || '').match(/\p{Lu}/gu) || [];
    return L.length >= 3 && U.length / L.length > 0.8;
  }
  function emTitleCase(s) {
    const ws = (String(s || '').match(/\p{L}{4,}/gu) || []);
    if (ws.length < 2) return false;
    const up = ws.filter(w => /^\p{Lu}\p{Ll}/u.test(w)).length;
    return up / ws.length >= 0.75 && /\p{Ll}/u.test(s);
  }
  const INGLES = /\b(the|of|and|for|in|on|with|to|general|studies|history|fiction|science|life|book|books)\b|(tion|ism|ics|ogy|ship)s?\b|&/i;
  const ehIngles = s => INGLES.test(fold(s)) && !/[ãõçáéíóúâêô]/i.test(s);

  /* ---------- siglas, romanos e nomes próprios que ficam com maiúscula ---------- */
  const SIGLAS = new Set(('CLT USP UNESP UFRJ UFMG UFBA UFPE UNB UNICAMP PUC FGV ONU OEA EUA URSS PT MST MTST CUT CGT LGBT LGBTQIA LGBTQIA+ ABNT STF STJ TST TRT OAB ONG ONGS IBGE IPEA SUS INSS PCB PCDOB PSOL PSDB PMDB MDB UNE ENEM TV DNA HIV AIDS UE FMI OIT OMC OCDE CEPAL CNPQ CAPES BNDES PIB ECA CF CPC CPP CC CDC LGPD FHC ABC MPB SP RJ MG BA PE RS PR SC DF ' +
    'II III IV VI VII VIII IX XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI XXII').split(' '));
  const PROPRIOS = ('Jesus Maria Brasil América Latina Europa África Ásia Oceania Portugal Inglaterra França Alemanha Itália Espanha Grécia Roma Rússia China Japão Índia Cuba México Argentina Chile Peru Uruguai Paraguai Venezuela Bolívia Colômbia Haiti Angola Moçambique Palestina Israel Gaza Irã Iraque Egito Vietnã Coreia Amazônia Nordeste Bahia Pernambuco Minas Recife Brasília Canudos Palmares Atlântico Pacífico Mediterrâneo Ocidente Oriente Marx Engels Lenin Lênin Trotsky Trótski Stalin Mao Gramsci Lukács Luxemburgo Hegel Kant Feuerbach Proudhon Bakunin Kautsky Bernstein Plekhanov Mészáros Althusser Sartre Beauvoir Fanon Césaire Freire Freud Lacan Jung Foucault Deleuze Guattari Derrida Weber Durkheim Bourdieu Habermas Adorno Horkheimer Marcuse Benjamin Arendt Nietzsche Spinoza Descartes Rousseau Voltaire Montesquieu Locke Hobbes Maquiavel Platão Aristóteles Sócrates Heráclito Epicuro Bonaparte Napoleão Luís Cristo Deus Zumbi Tiradentes Getúlio Vargas Lula Che Guevara Fidel Allende Bolívar Martí Mandela Malcolm Luther Assis Drummond Guimarães Lispector Graciliano Euclides Gilberto Freyre Darcy Florestan Fernandes Caio Sérgio Buarque Holanda Celso Milton Lélia Gonzalez Evaristo Shakespeare Cervantes Quixote Hamlet Dante Homero Ulisses Odisseia Ilíada Édipo Antígona Fausto Kafka Tolstói Dühring Dostoiévski Tchékhov Proust Joyce Woolf Orwell Huxley Borges Cortázar Neruda Galeano Márquez Iluminismo Renascimento Bastilha Mercosul Petrobras Unesco Unicef Xangô Iemanjá Oxum Ogum Exu Oxalá Iansã Oxóssi').split(' ');
  const PROP = new Map(PROPRIOS.map(w => [fold(w), w]));
  /* nomes compostos: só ganham maiúscula juntos (rosa, santos, janeiro… sozinhos são palavras comuns) */
  const FRASES = ['Rio de Janeiro', 'São Paulo', 'Minas Gerais', 'Estados Unidos', 'América Latina', 'Rosa Luxemburgo', 'Guimarães Rosa', 'Milton Santos', 'Caio Prado', 'Celso Furtado',
    'Darcy Ribeiro', 'Graciliano Ramos', 'Euclides da Cunha', 'Machado de Assis', 'Fidel Castro', 'Sérgio Buarque de Holanda', 'Carolina Maria de Jesus', 'Conceição Evaristo', 'Luiz Carlos Prestes',
    'Revolução Francesa', 'Revolução Russa', 'Revolução Cubana', 'Comuna de Paris', 'Primeira Guerra Mundial', 'Segunda Guerra Mundial', 'Guerra Fria', 'Idade Média', 'Estado Novo', 'Nova York', 'Reino Unido', 'União Soviética'];
  const RX = FRASES.map(f => [new RegExp('(^|[^\\p{L}])(' + f.replace(/ /g, '\\s+') + ')(?=$|[^\\p{L}])', 'giu'), f]);
  const frases = s => RX.reduce((t, [rx, f]) => t.replace(rx, (m, a) => a + f), s);

  /* título no padrão das fichas: só a 1ª palavra e os nomes próprios com maiúscula */
  function sentenca(s, extras = []) { const r = frases(sentenca0(s, extras)); return r ? cap1(r) : r; }
  function sentenca0(s, extras = []) {
    s = limpar(s);
    const prop = new Map(PROP);
    for (const e of extras) for (const w of String(e || '').split(/[\s,;]+/)) if (w.length > 2 && /^\p{Lu}/u.test(w)) prop.set(fold(w), cap1(low(w)));
    let first = true;
    return s.split(/(\s+)/).map(tok => {
      if (!tok.trim()) return tok;
      return tok.split(/(-)/).map(part => {
        if (part === '-') return part;
        const m = part.match(/^([^\p{L}\d]*)([\p{L}\d'’.+]*?)([^\p{L}\d]*)$/u);
        if (!m || !m[2]) { if (/\p{L}|\d/u.test(part)) first = false; return part; }
        const [, pre, core, post] = m;
        let w;
        if (core === core.toUpperCase() && SIGLAS.has(core.toUpperCase().replace(/\.$/, ''))) w = core;
        else if (/^[IVX]+$/.test(core) && core.length <= 4 && !first) w = core;
        else if (prop.has(fold(core))) w = prop.get(fold(core));
        else w = low(core);
        if (first) { if (/\p{L}/u.test(w)) w = cap1(w); first = false; }
        return pre + w + post;
      }).join('');
    }).join('');
  }
  /* título: corrige só quando veio em CAIXA ALTA ou Em Title Case */
  function titulo(s, extras) {
    s = limpar(s);
    if (!s) return s;
    if (emCaixaAlta(s) || emTitleCase(s)) return sentenca(s, extras);
    return cap1(s);
  }

  /* nomes de pessoas e lugares */
  const PART = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'del', 'della', 'van', 'von', 'der', 'den', 'la', 'le', 'y', 'zu', 'em']);
  function nome(s) {
    s = limpar(s);
    if (!emCaixaAlta(s)) return s;
    let i = 0;
    return s.split(/(\s+)/).map(tok => {
      if (!tok.trim()) return tok;
      const idx = i++;
      return tok.split(/([-'’])/).map(p => {
        if (/^[-'’]$/.test(p) || !p) return p;
        const l = low(p);
        if (idx > 0 && PART.has(l.replace(/[,.;]$/, ''))) return l;
        if (/^[IVX]+[,.]?$/.test(p) && p.length <= 5 && idx > 0) return p;
        if (/^\p{L}\.$/u.test(p)) return p.toUpperCase();
        return cap1(l);
      }).join('');
    }).join('');
  }
  const nomes = s => String(s || '').split(/\s*;\s*/).filter(Boolean).map(nome).join('; ');

  /* editoras */
  const EDITORAS = { LTR: 'LTr', 'L&PM': 'L&PM', UNESP: 'Unesp', EDUSP: 'Edusp', FGV: 'FGV', UFMG: 'UFMG', UFRJ: 'UFRJ', SESC: 'Sesc', SENAC: 'Senac', EDUFBA: 'Edufba', DIFEL: 'Difel', UNICAMP: 'Unicamp', EDUFSCAR: 'EdUFSCar', PUC: 'PUC', 'N-1': 'n-1', UBU: 'Ubu', WMF: 'WMF', 'L&PM POCKET': 'L&PM Pocket', 'CIA.': 'Cia.', 'CIA': 'Cia.' };
  function editora(s) {
    s = limpar(s);
    if (!emCaixaAlta(s)) return s;
    if (EDITORAS[s.toUpperCase()]) return EDITORAS[s.toUpperCase()];
    return nome(s).split(/(\s+)/).map(t => EDITORAS[t.toUpperCase()] || t).join('');
  }

  /* ---------- assuntos: sempre em português ---------- */
  const PT = {
    'antiques & collectibles': 'Antiguidades e colecionáveis', architecture: 'Arquitetura', art: 'Arte', arts: 'Artes', bibles: 'Bíblias',
    'biography & autobiography': 'Biografias', biography: 'Biografia', autobiography: 'Autobiografia', 'body, mind & spirit': 'Espiritualidade',
    'business & economics': 'Economia e negócios', business: 'Negócios', economics: 'Economia', 'comics & graphic novels': 'Quadrinhos', comics: 'Quadrinhos',
    computers: 'Computação', cooking: 'Culinária', 'crafts & hobbies': 'Artesanato', design: 'Design', 'graphic design': 'Design gráfico', drama: 'Teatro',
    education: 'Educação', 'family & relationships': 'Família e relacionamentos', fiction: 'Ficção', 'foreign language study': 'Línguas estrangeiras',
    'games & activities': 'Jogos', gardening: 'Jardinagem', 'health & fitness': 'Saúde', history: 'História', 'house & home': 'Casa', humor: 'Humor',
    'juvenile fiction': 'Ficção infantojuvenil', 'juvenile nonfiction': 'Infantojuvenil', 'language arts & disciplines': 'Linguagem e linguística',
    law: 'Direito', 'literary collections': 'Coletâneas literárias', 'literary criticism': 'Crítica literária', mathematics: 'Matemática', medical: 'Medicina',
    music: 'Música', nature: 'Natureza', 'performing arts': 'Artes cênicas', pets: 'Animais de estimação', philosophy: 'Filosofia', photography: 'Fotografia',
    poetry: 'Poesia', 'political science': 'Ciência política', politics: 'Política', 'politics and government': 'Política e governo', psychology: 'Psicologia',
    reference: 'Referência', religion: 'Religião', science: 'Ciência', 'self-help': 'Autoajuda', 'social science': 'Ciências sociais', 'social sciences': 'Ciências sociais',
    'sports & recreation': 'Esportes', 'study aids': 'Estudos', 'technology & engineering': 'Tecnologia', transportation: 'Transportes', travel: 'Viagens',
    'true crime': 'Crimes reais', 'young adult fiction': 'Ficção jovem adulta', 'young adult nonfiction': 'Jovem adulto',
    communism: 'Comunismo', socialism: 'Socialismo', 'communism, post-communism & socialism': 'Comunismo e socialismo', 'communism & socialism': 'Comunismo e socialismo',
    marxism: 'Marxismo', 'marxian economics': 'Economia marxista', capitalism: 'Capitalismo', anarchism: 'Anarquismo', 'political ideologies': 'Ideologias políticas',
    feminism: 'Feminismo', 'feminism & feminist theory': 'Feminismo', 'feminist theory': 'Teoria feminista', women: 'Mulheres', "women's studies": 'Estudos sobre mulheres',
    'gender studies': 'Estudos de gênero', gender: 'Gênero', 'lgbtq studies': 'Estudos LGBTQIA+', sexuality: 'Sexualidade',
    labor: 'Trabalho', labour: 'Trabalho', 'labor law': 'Direito do trabalho', 'labour law': 'Direito do trabalho', 'labor & industrial relations': 'Relações de trabalho', 'labor movement': 'Movimento operário',
    'working class': 'Classe trabalhadora', 'social classes': 'Classes sociais', 'class struggle': 'Luta de classes', 'social conditions': 'Condições sociais',
    'economic conditions': 'Condições econômicas', 'economic history': 'História econômica', sociology: 'Sociologia', anthropology: 'Antropologia',
    'cultural studies': 'Estudos culturais', 'race relations': 'Relações raciais', racism: 'Racismo', 'ethnic studies': 'Estudos étnico-raciais', 'african american studies': 'Estudos afro-americanos',
    'black studies': 'Estudos negros', slavery: 'Escravidão', colonialism: 'Colonialismo', 'post-colonialism': 'Pós-colonialismo', imperialism: 'Imperialismo', revolution: 'Revolução', revolutions: 'Revoluções',
    globalization: 'Globalização', ecology: 'Ecologia', environment: 'Meio ambiente', 'environmental studies': 'Estudos ambientais', 'urban studies': 'Estudos urbanos', 'city planning': 'Urbanismo',
    'human rights': 'Direitos humanos', 'constitutional law': 'Direito constitucional', 'criminal law': 'Direito penal', 'civil law': 'Direito civil', 'administrative law': 'Direito administrativo',
    'international law': 'Direito internacional', jurisprudence: 'Teoria do direito', ethics: 'Ética', aesthetics: 'Estética', 'political philosophy': 'Filosofia política', 'social philosophy': 'Filosofia social',
    psychoanalysis: 'Psicanálise', linguistics: 'Linguística', literature: 'Literatura', 'brazilian literature': 'Literatura brasileira', 'brazilian fiction': 'Ficção brasileira',
    'italian fiction': 'Ficção italiana', 'french fiction': 'Ficção francesa', 'english fiction': 'Ficção inglesa', 'american fiction': 'Ficção norte-americana', 'russian fiction': 'Ficção russa',
    'latin american fiction': 'Ficção latino-americana', 'science fiction': 'Ficção científica', fantasy: 'Fantasia', romance: 'Romance', novel: 'Romance', 'short stories': 'Contos',
    essays: 'Ensaios', criticism: 'Crítica', memoir: 'Memórias', 'personal memoirs': 'Memórias', mystery: 'Mistério', thrillers: 'Suspense', 'literary fiction': 'Ficção literária',
    "children's literature": 'Literatura infantil', 'world history': 'História mundial', 'modern history': 'História moderna', 'latin america': 'América Latina', brazil: 'Brasil',
    'motion pictures': 'Cinema', film: 'Cinema', cinema: 'Cinema', 'film & video': 'Cinema e vídeo', theater: 'Teatro', dance: 'Dança', 'popular culture': 'Cultura popular',
    'public policy': 'Políticas públicas', 'social work': 'Serviço social', 'social history': 'História social', 'intellectual history': 'História das ideias', 'media studies': 'Estudos de mídia',
    'communication studies': 'Comunicação', journalism: 'Jornalismo', marketing: 'Marketing', advertising: 'Publicidade', 'typography': 'Tipografia', illustration: 'Ilustração'
  };
  const DESCARTE = new Set(['general', 'nonfiction', 'non-fiction', 'fiction / general', 'accessible book', 'protected daisy', 'in library', 'large type books', 'open library staff picks', 'reading level-grade 11', 'reading level-grade 12']);
  /* "Political Science / Political Ideologies / Communism…" → partes traduzidas; o que for inglês sem tradução é descartado */
  function traduzirAssunto(s) {
    const partes = String(s || '').split(/\s*\/\s*|\s+--\s+/).map(p => limpar(p)).filter(Boolean);
    const out = [];
    for (const p of partes) {
      const k = low(p);
      if (DESCARTE.has(k)) continue;
      if (PT[k]) { out.push(PT[k]); continue; }
      if (ehIngles(p)) continue;
      out.push(emCaixaAlta(p) ? sentenca(p) : cap1(p));
    }
    return [...new Set(out)];
  }
  /* lista "a; b; c" em português, sem repetição */
  function assuntos(s) {
    const all = [];
    for (const a of String(s || '').split(/\s*;\s*/)) for (const t of traduzirAssunto(a)) if (!all.some(x => fold(x) === fold(t))) all.push(t);
    return all.slice(0, 8).join('; ');
  }
  /* nome de categoria: traduz se estiver em inglês; devolve '' se for inglês sem tradução */
  function categoria(s) {
    const t = traduzirAssunto(s);
    return t.length ? t[t.length - 1] : '';
  }

  /* sinopse em caixa alta: frase por frase */
  function sinopse(s) {
    s = String(s || '').trim();
    if (!emCaixaAlta(s)) return s;
    return s.split(/(?<=[.!?])\s+/).map(f => sentenca(f)).join(' ');
  }

  /* aplica tudo a um registro vindo das bases */
  function normalizar(d) {
    if (!d) return d;
    const o = { ...d };
    if (o.autores) o.autores = nomes(o.autores);
    if (o.tradutores) o.tradutores = nomes(o.tradutores);
    const ex = [o.autores, o.tradutores].filter(Boolean);
    if (o.titulo) o.titulo = titulo(o.titulo, ex);
    if (o.subtitulo) { const st = titulo(o.subtitulo, ex); o.subtitulo = /^\p{Lu}\p{Ll}/u.test(st) && !PROP.has(fold(st.split(/\s+/)[0])) ? low(st.charAt(0)) + st.slice(1) : st; }
    if (o.serie) o.serie = titulo(o.serie, ex);
    if (o.editora) o.editora = String(o.editora).split(/\s*;\s*/).map(editora).join('; ');
    if (o.local) o.local = String(o.local).split(/\s*;\s*/).map(nome).join('; ');
    if (o.assuntos) o.assuntos = assuntos(o.assuntos);
    if (o.sinopse) o.sinopse = sinopse(o.sinopse);
    if (o.idioma && PT[low(o.idioma)]) o.idioma = PT[low(o.idioma)];
    return o;
  }

  const api = { limpar, emCaixaAlta, emTitleCase, ehIngles, sentenca, titulo, nome, nomes, editora, traduzirAssunto, assuntos, categoria, sinopse, normalizar };
  if (typeof module !== 'undefined') module.exports = api; else root.Texto = api;
})(typeof window !== 'undefined' ? window : globalThis);
