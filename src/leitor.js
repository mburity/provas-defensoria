'use strict';
// Leitura de provas e gabaritos em PDF. Funções puras, sem acesso a disco.
let pdfjs;
// No navegador, web/ponte.js define globalThis.pdfjsWeb = { lib, base } antes da primeira leitura.
async function carregarPdfjs() {
  if (!pdfjs && globalThis.pdfjsWeb) { pdfjs = globalThis.pdfjsWeb.lib; carregarPdfjs.base = globalThis.pdfjsWeb.base; }
  if (!pdfjs) {
    const path = require('path'), { pathToFileURL } = require('url');
    const base = globalThis.Provas?.pdfjs || path.dirname(require.resolve('pdfjs-dist/package.json')); // o código baixado usa o pdf.js do instalador
    globalThis.pdfjsWorker = await import(pathToFileURL(path.join(base, 'legacy/build/pdf.worker.min.mjs')).href);
    pdfjs = await import(pathToFileURL(path.join(base, 'legacy/build/pdf.min.mjs')).href);
    carregarPdfjs.base = base;
  }
  return pdfjs;
}

async function lerPaginas(bytes) {
  const lib = await carregarPdfjs();
  const dir = (d) => (carregarPdfjs.base + '/' + d).replaceAll('\\', '/') + '/'; // o pdf.js só aceita barra normal, também no Windows
  const tarefa = lib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0, cMapUrl: dir('cmaps'), cMapPacked: true, standardFontDataUrl: dir('standard_fonts') });
  const doc = await tarefa.promise;
  const paginas = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n);
    const v = pg.getViewport({ scale: 1 });
    const c = await pg.getTextContent();
    const itens = [];
    for (const i of c.items) {
      if (!i.str || !i.str.trim()) continue;
      const m = lib.Util.transform(v.transform, i.transform);
      if (Math.abs(m[1]) > Math.abs(m[0])) continue; // texto na vertical
      itens.push({ x: m[4], y: m[5], w: i.width, s: Math.hypot(m[2], m[3]) || 10, t: i.str });
    }
    paginas.push({ n, largura: v.width, altura: v.height, itens });
  }
  await tarefa.destroy();
  return paginas;
}

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

function agruparLinhas(itens) {
  const linhas = [];
  for (const i of [...itens].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let l = null;
    for (let k = linhas.length - 1; k >= 0 && k > linhas.length - 6; k--) if (Math.abs(linhas[k].y - i.y) < Math.min(i.s, linhas[k].s) * 0.45) { l = linhas[k]; break; }
    if (l) l.itens.push(i); else linhas.push({ y: i.y, s: i.s, itens: [i] });
  }
  return linhas.sort((a, b) => a.y - b.y);
}

function textoDe(itens) {
  const o = [...itens].sort((a, b) => a.x - b.x);
  let t = '', fim = null;
  for (const i of o) {
    if (fim !== null && i.x - fim > i.s * 0.16 && !/\s$/.test(t) && !/^\s/.test(i.t)) t += ' ';
    t += i.t; fim = i.x + i.w;
  }
  return t.replace(/\s+/g, ' ').trim();
}

function linhaDe(itens, p, c, base) {
  const o = [...itens].sort((a, b) => a.x - b.x);
  const maior = o.reduce((a, b) => (b.t.length > a.t.length ? b : a));
  const seg = o.find((i) => i.x > o[0].x && !/^[\s.)\-–]*$/.test(i.t));
  return { p, c, x: o[0].x - base, x2: seg ? seg.x - base : null, y: o[0].y, s: maior.s, t: textoDe(o) };
}

// Descobre se a página tem duas colunas e devolve a posição da divisa.
function divisa(pg, linhas) {
  const corpo = linhas.filter((l) => l.y > pg.altura * 0.07 && l.y < pg.altura * 0.94);
  if (corpo.length < 6) return null;
  let melhor = null;
  for (let x = pg.largura * 0.42; x <= pg.largura * 0.58; x += 2) {
    let cobre = 0, esq = 0, dir = 0;
    for (const l of corpo) {
      const o = [...l.itens].sort((a, b) => a.x - b.x);
      let cruz = false;
      for (let k = 0; k < o.length; k++) {
        const fim = o[k].x + o[k].w;
        if (o[k].x < x && fim > x) cruz = true;
        if (k + 1 < o.length && fim <= x && o[k + 1].x >= x && o[k + 1].x - fim < o[k].s * 0.7) cruz = true;
        if (fim <= x) esq = 1; if (o[k].x >= x) dir++;
      }
      if (cruz) cobre++;
    }
    const taxa = cobre / corpo.length, meio = Math.abs(x - pg.largura / 2);
    if (esq && dir > 2 && (!melhor || taxa < melhor.taxa - 1e-9 || (Math.abs(taxa - melhor.taxa) < 1e-9 && meio < melhor.meio))) melhor = { x, taxa, meio };
  }
  return melhor && melhor.taxa <= 0.4 ? melhor.x : null;
}

// Divide uma linha em trechos separados por espaços largos.
function trechos(itens) {
  const o = [...itens].sort((a, b) => a.x - b.x), out = [];
  for (const i of o) { const u = out[out.length - 1], f = u && u[u.length - 1]; if (f && i.x - f.x - f.w < i.s * 1.5) u.push(i); else out.push([i]); }
  return out;
}

function linhasDoDocumento(paginas) {
  // Cabeçalhos e rodapés se repetem no alto e no pé das páginas.
  const conta = new Map(), chave = (t) => norm(t).replace(/\d+/g, '#');
  const brutas = paginas.map((pg) => agruparLinhas(pg.itens));
  const margem = (pg, y) => y < pg.altura * 0.08 || y > pg.altura * 0.93;
  paginas.forEach((pg, k) => { for (const i of new Set(brutas[k].filter((l) => margem(pg, l.y)).flatMap((l) => trechos(l.itens).map((x) => chave(textoDe(x)))))) conta.set(i, (conta.get(i) || 0) + 1); });
  const minimo = Math.max(3, paginas.length * 0.35);
  const saida = [];
  paginas.forEach((pg, k) => {
    const linhas = brutas[k].map((l) => ({ ...l, itens: margem(pg, l.y) ? trechos(l.itens).filter((x) => { const t = textoDe(x); return (/^(quest[aã]o\s*)?\d+$/i.test(t) && (l.y < pg.altura / 2 || /^q/i.test(t))) || (conta.get(chave(t)) || 0) < minimo; }).flat() : l.itens })).filter((l) => l.itens.length);
    const d = divisa(pg, linhas);
    const esqBase = (itens) => { const h = new Map(); for (const x of itens) { const r = Math.round(x); h.set(r, (h.get(r) || 0) + 1); } const lim = Math.max(1, itens.length * 0.08); return Math.min(...[...h].filter(([, q]) => q >= lim).map(([x]) => x), Infinity); };
    if (d === null) { const b = esqBase(linhas.map((l) => Math.min(...l.itens.map((i) => i.x)))); for (const l of linhas) saida.push(linhaDe(l.itens, pg.n, 0, isFinite(b) ? b : 0)); return; }
    const E = [], D = [], F = [];
    let faixa = 0;
    const cruza = (l) => { const o = [...l.itens].sort((a, b) => a.x - b.x); return o.some((i, q) => (i.x < d - 2 && i.x + i.w > d + 2) || (o[q + 1] && i.x + i.w <= d && o[q + 1].x >= d && o[q + 1].x - i.x - i.w < i.s * 0.55)); };
    for (const l of linhas) {
      if (cruza(l)) { faixa++; F.push({ faixa, l }); faixa++; continue; }
      const e = l.itens.filter((i) => i.x < d), r = l.itens.filter((i) => i.x >= d);
      if (e.length) E.push({ faixa, itens: e });
      if (r.length) D.push({ faixa, itens: r });
    }
    const be = esqBase(E.map((x) => Math.min(...x.itens.map((i) => i.x)))), bd = esqBase(D.map((x) => Math.min(...x.itens.map((i) => i.x))));
    for (let f = 0; f <= faixa; f++) {
      for (const x of E) if (x.faixa === f) saida.push(linhaDe(x.itens, pg.n, 0, isFinite(be) ? be : 0));
      for (const x of D) if (x.faixa === f) saida.push(linhaDe(x.itens, pg.n, 1, isFinite(bd) ? bd : 0));
      for (const x of F) if (x.faixa === f) saida.push({ ...linhaDe(x.l.itens, pg.n, 0, isFinite(be) ? be : 0), cheia: true });
    }
  });
  return saida;
}

function juntar(ls) {
  let out = '', ant = null;
  for (const l of ls) {
    if (!l.t) continue;
    if (!ant) { out = l.t; ant = l; continue; }
    const mesma = ant.p === l.p && ant.c === l.c, salto = l.y - ant.y;
    const novo = mesma ? salto > l.s * 1.38 && /[.:;?!”")]$/.test(ant.t) : /[.:?!]$/.test(ant.t) && /^[A-ZÀ-Ú(“"]/.test(l.t) && ant.t.length < 50;
    if (/^\(\s*\)|^[IVX]{1,4}\s*[.–-]\s/.test(l.t) || novo) out += '\n' + l.t;
    else if (/[a-zà-ú]-$/.test(out) && /^[a-zà-ú]/.test(l.t)) out += l.t;
    else out += ' ' + l.t;
    ant = l;
  }
  return out;
}

const MATERIA = /^(no[cç][oõ]es de |direitos? |princ[ií]pios |criminologia|legisla[cç][aã]o|l[ií]ngua |portugu[eê]s|filosofia|sociologia|medicina legal|humanidades|teoria |estatuto|execu[cç][aã]o penal|organiza[cç][aã]o )/i;
const caixaAlta = (t) => t === t.toUpperCase() && /[A-ZÀ-Ú]{4}/.test(t);
function ehTitulo(l, corpo) {
  if (l.t.length > 110 || /[.;:,?]$/.test(l.t)) return false;
  return (l.s >= corpo * 1.12 && /[A-Za-zÀ-ú]{4}/.test(l.t)) || (caixaAlta(l.t) && MATERIA.test(l.t));
}
const bloco = (t) => { const m = t.match(/^(?:\W*)(BLOCO|GRUPO)\s+([IVX]+|\d+)\b/i); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2].toUpperCase()}` : null; };
const bonito = (t) => { if (!caixaAlta(t)) return t; const peq = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'na', 'no', 'à']); return t.toLowerCase().split(' ').map((w, i) => (i && peq.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' '); };
const tamanhoCorpo = (ls) => { const h = new Map(); for (const l of ls) { const k = Math.round(l.s * 2) / 2; h.set(k, (h.get(k) || 0) + l.t.length); } return [...h].sort((a, b) => b[1] - a[1])[0]?.[0] || 10; };

const INICIO = /^(?:quest[aã]o\s+(?:n[º°o.]*\s*)?)?0*(\d{1,3})(?:\s*[.)\-–]\s*|\s+|$)(.*)$/i;
function lerMultipla(ls) {
  const corpo = tamanhoCorpo(ls);
  const qs = []; let q = null, alvo = null, prox = 1, materia = null, blk = null, titulo = null;
  const letras = 'ABCDE';
  const estilos = [/^\(\s*([A-Ea-e])\s*\)\s*(.*)$/, /^([A-Ea-e])\s*[).–-]\s*(.*)$/, /^([A-E])(?:\s+(.+))?$/];
  const usos = estilos.map((re) => letras.split('').map((L) => ls.filter((l) => l.x < 30 && (l.t.match(re) || [])[1]?.toUpperCase() === L).length)).map((c) => Math.min(...c.slice(0, 4)));
  const estilo = estilos[usos.indexOf(Math.max(...usos))];
  const altDe = (l) => {
    if (!q) return null;
    const esperada = letras[Object.keys(q.alt).length];
    if (!esperada) return null;
    const m = l.x < 30 && l.t.match(estilo);
    return m && m[1].toUpperCase() === esperada && (esperada !== 'A' || q.en.length) ? { l: esperada, t: m[2] || '' } : null;
  };
  for (let k = 0; k < ls.length; k++) {
    const l = ls[k];
    const pronta = !q || Object.keys(q.alt).length >= 4;
    if (pronta && ehTitulo(l, corpo)) {
      const b = bloco(l.t);
      if (b) { blk = b; titulo = null; alvo = null; continue; }
      if (MATERIA.test(l.t) || (titulo && ls[k - 1] === titulo.l)) {
        materia = titulo && ls[k - 1] === titulo.l ? materia + ' ' + bonito(l.t) : bonito(l.t);
        titulo = { l }; alvo = null; continue;
      }
      if (l.s >= corpo * 1.12 && !INICIO.test(l.t)) { alvo = null; continue; }
    }
    const m = l.t.match(INICIO);
    if (m && Number(m[1]) === 1 && q && q.n === 1 && !Object.keys(q.alt).length && l.x < 30) { qs.pop(); q = null; prox = 1; }
    if (m && (pronta || !q) && Number(m[1]) === prox && l.x < 30 && !/^(?:de|do|da|e|%|anos?|dias?)\b/.test(m[2])) {
      q = { n: prox, bloco: blk, materia, pagina: l.p, en: [], alt: {} }; qs.push(q); prox++;
      alvo = q.en; if (m[2]) alvo.push({ ...l, t: m[2] });
      continue;
    }
    const a = altDe(l);
    if (a) { alvo = q.alt[a.l] = [{ ...l, t: a.t }]; continue; }
    if (alvo && !/^(realiza[cç][aã]o|rascunho|boa prova!?)$/i.test(l.t)) alvo.push(l);
  }
  return qs.map((x) => ({ n: x.n, bloco: x.bloco, materia: x.materia, pagina: x.pagina, enunciado: juntar(x.en), alternativas: Object.fromEntries(Object.entries(x.alt).map(([a, v]) => [a, juntar(v).replace(/\n/g, ' ')])) }));
}

function lerCertoErrado(ls) {
  const corpo = tamanhoCorpo(ls);
  let ini = ls.findIndex((l) => bloco(l.t) || /prova objetiva\W*$/i.test(l.t));
  if (ini < 0) ini = 0;
  const qs = []; let q = null, prox = 1, buf = [], cmd = '', materia = null, blk = null;
  for (const l of ls.slice(ini)) {
    const b = bloco(l.t);
    if (b) { blk = b; buf = []; q = null; continue; }
    if (/^\W*(espa[cç]o livre|rascunho|prova objetiva)\W*$/i.test(l.t)) { q = null; continue; }
    if (ehTitulo(l, corpo) && MATERIA.test(l.t)) { materia = bonito(l.t); q = null; continue; }
    const m = l.t.match(/^0*(\d{1,3})\s+(.+)$/) || l.t.match(/^0*(\d{1,3})$/);
    if (m && Number(m[1]) === prox && l.x < 12) {
      if (buf.length) { cmd = juntar(buf); buf = []; }
      q = { n: prox++, bloco: blk, materia, pagina: l.p, comando: cmd, recuo: l.x2, en: m[2] ? [{ ...l, t: m[2] }] : [] };
      qs.push(q); continue;
    }
    if (q && (q.recuo === null || Math.abs(l.x - q.recuo) < 4) && l.x > 6) { q.recuo ??= l.x; q.en.push(l); } else { buf.push(l); q = null; }
  }
  return qs.map((x) => ({ n: x.n, bloco: x.bloco, materia: x.materia, pagina: x.pagina, comando: x.comando, enunciado: juntar(x.en).replace(/\n/g, ' ') }));
}

const RESP = /^(?:[A-E]|\*|X|N|NULA|ANULADA?|ANUL\.?)$/i;
const resp = (t) => (/^[A-E]$/i.test(t) ? t.toUpperCase() : '*');
function lerGabarito(paginas) {
  const secoes = []; let sec = null, rotulo = '', nums = null;
  const por = (n, r) => {
    if (!sec || sec.r[n] !== undefined) { sec = { rotulo: rotulo || `Versão ${secoes.length + 1}`, r: {} }; secoes.push(sec); }
    sec.r[n] = r;
  };
  for (const pg of paginas) for (const l of agruparLinhas(pg.itens)) {
    const pal = [];
    for (const i of [...l.itens].sort((a, b) => a.x - b.x)) {
      let pos = 0; const larg = i.w / Math.max(1, i.t.length);
      for (const w of i.t.split(/(\s+)/)) { if (w.trim()) pal.push({ t: w, c: i.x + (pos + w.length / 2) * larg }); pos += w.length; }
    }
    const txt = pal.map((p) => p.t).join(' ');
    const u = pal.filter((p) => !/^(item|itens|gabarito|quest(ão|ões)|resposta|resp\.?)$/i.test(p.t));
    const num = u.filter((p) => /^\d{1,3}$/.test(p.t)), res = u.filter((p) => RESP.test(p.t));
    if (u.length >= 3 && num.length === u.length) { nums = u; continue; }
    if (nums && res.length && u.every((p) => RESP.test(p.t) || p.t === '0' || p.t === '-')) {
      for (const a of res) { const n = nums.reduce((x, y) => (Math.abs(y.c - a.c) < Math.abs(x.c - a.c) ? y : x)); por(Number(n.t), resp(a.t)); }
      nums = null; continue;
    }
    const pares = [...txt.matchAll(/(?:^|\s)0*(\d{1,3})\s*[-–.:)]?\s*([A-E]|\*|X|ANULADA|NULA)(?=\s|$|[,;|])/g)];
    const sobra = pares.reduce((s, m) => s.replace(m[0], ' '), txt).replace(/[\s,;|]/g, '');
    if (pares.length && sobra.length <= 2) { for (const m of pares) por(Number(m[1]), resp(m[2])); continue; }
    if (/[A-Za-zÀ-ú]{4}/.test(txt) && !/^p[aá]gina/i.test(txt)) rotulo = txt;
  }
  return secoes.filter((s) => Object.keys(s.r).length >= 5).map((s) => ({ rotulo: s.rotulo.slice(0, 120), respostas: s.r }));
}

const UF = { 'rio de janeiro': 'RJ', 'rio grande do sul': 'RS', 'rio grande do norte': 'RN', 'sao paulo': 'SP', 'minas gerais': 'MG', 'espirito santo': 'ES', parana: 'PR', 'santa catarina': 'SC', bahia: 'BA', sergipe: 'SE', alagoas: 'AL', pernambuco: 'PE', paraiba: 'PB', ceara: 'CE', piaui: 'PI', maranhao: 'MA', tocantins: 'TO', para: 'PA', amapa: 'AP', amazonas: 'AM', roraima: 'RR', rondonia: 'RO', acre: 'AC', 'mato grosso do sul': 'MS', 'mato grosso': 'MT', goias: 'GO' };
function identificar(texto, nomes, textoGab) {
  const t = norm(texto), j = norm(nomes + ' ' + (textoGab || '')), tudo = t + ' ' + j;
  const n = (re) => (tudo.match(re) || []).length;
  const placar = { FGV: n(/\bfgv\b|fundacao getulio vargas/g), Cebraspe: n(/cebraspe|\bcespe\b/g), FCC: n(/fundacao carlos chagas|\bfcc\b/g), VUNESP: n(/vunesp/g) };
  const [b, q] = Object.entries(placar).sort((x, y) => y[1] - x[1])[0];
  let orgao = null;
  const conta = {};
  for (const m of tudo.matchAll(/\bdpe\s*[-/_ ]?\s*(ac|al|am|ap|ba|ce|es|go|ma|mg|ms|mt|pa|pb|pe|pi|pr|rj|rn|ro|rr|rs|sc|se|sp|to)\b/g)) conta[m[1]] = (conta[m[1]] || 0) + 1;
  const lider = Object.entries(conta).sort((x, y) => y[1] - x[1])[0];
  if (lider) orgao = 'DPE-' + lider[0].toUpperCase();
  else if (n(/defensor(?:ia)? publica? (?:da uniao|federal)|defensor publico (?:da uniao|federal)|\bdpu\b/g) >= 3) orgao = 'DPU';
  if (!orgao && /defensor/.test(tudo)) { const m = tudo.match(/defensoria publica (?:geral )?do (?:estado (?:do |da |de )?)?([a-z ]{4,24})/); if (m) { const k = Object.keys(UF).find((u) => m[1].startsWith(u)); if (k) orgao = 'DPE-' + UF[k]; } if (!orgao && /distrito federal/.test(tudo)) orgao = 'DPDF'; }
  const ano = (texto.match(/edital:?\s*(20\d\d)/i) || (textoGab || '').match(/\d\d\/\d\d\/(20\d\d)/) || (nomes.match(/(20[0-3]\d)/)) || [])[1] || '';
  const tipo = (texto.match(/\btipo\s*0?(\d)\b/i) || nomes.match(/tipo[\s_-]*0?(\d)/i) || [])[1] || null;
  const h = norm(texto.slice(0, 6000)).match(/(\d)\s*\(?[a-z]*\)?\s*(?:horas|h)\b(?!\s*(?:apos|depois))/);
  return { banca: q ? b : 'Outra', nome: [orgao || 'Prova', ano].filter(Boolean).join(' '), tipo, horas: h && Number(h[1]) >= 2 ? Number(h[1]) : 5 };
}

function secaoDoTipo(secoes, tipo, total) {
  const boas = secoes.filter((s) => Object.keys(s.respostas).length >= total * 0.8);
  const l = boas.length ? boas : secoes;
  const i = tipo ? l.findIndex((s) => new RegExp(`(?:tipo|vers[aã]o|caderno|-)\\s*0?${tipo}\\b`, 'i').test(s.rotulo)) : -1;
  return Math.max(0, secoes.indexOf(l[Math.max(0, i)]));
}

// arquivos: [{ nome, bytes }]
async function lerArquivos(arquivos) {
  const docs = [];
  for (const a of arquivos) {
    let paginas;
    try { paginas = await lerPaginas(a.bytes); } catch (e) { throw new Error(e && e.name === 'PasswordException' ? `O arquivo "${a.nome}" tem senha. Tire a senha e tente de novo.` : `Não consegui abrir "${a.nome}". Confira se é um PDF.`); }
    const letras = paginas.reduce((s, p) => s + p.itens.reduce((x, i) => x + i.t.length, 0), 0);
    if (letras < paginas.length * 40) throw new Error(`"${a.nome}" parece ser uma imagem escaneada, sem texto para ler. Procure o PDF original no site da banca.`);
    const ls = linhasDoDocumento(paginas), texto = ls.map((l) => l.t).join('\n');
    const mult = lerMultipla(ls), ce = lerCertoErrado(ls);
    const boasM = mult.filter((q) => Object.keys(q.alternativas).length >= 4 && q.enunciado.length > 15);
    const julgue = (texto.match(/julgue/gi) || []).length;
    const formato = julgue >= 4 && ce.length > boasM.length ? 'CE' : 'ME';
    docs.push({ nome: a.nome, texto: paginas.map((p) => agruparLinhas(p.itens).map((l) => textoDe(l.itens)).join('\n')).join('\n'), formato, questoes: formato === 'CE' ? ce : boasM.length >= 5 ? mult : [], gabarito: lerGabarito(paginas) });
  }
  const prova = docs.reduce((a, b) => (b.questoes.length > (a ? a.questoes.length : 4) ? b : a), null);
  if (!prova) throw new Error('Não encontrei questões nesses arquivos. Solte o caderno de prova em PDF, com o gabarito junto se tiver.');
  const g = docs.filter((d) => d !== prova && d.gabarito.length).concat(docs.filter((d) => d === prova && d.gabarito.length))[0] || null;
  const id = identificar(prova.texto, docs.map((d) => d.nome).join(' '), g && g !== prova ? g.texto : '');
  const secoes = g ? g.gabarito : [];
  return { ...id, formato: prova.formato, questoes: prova.questoes, gabaritos: secoes, gabaritoEscolhido: secoes.length ? secaoDoTipo(secoes, id.tipo, prova.questoes.length) : null, arquivoProva: prova.nome, arquivoGabarito: g ? g.nome : null };
}

module.exports = { lerArquivos, lerPaginas, linhasDoDocumento, lerMultipla, lerCertoErrado, lerGabarito, identificar, norm };
