window.Nucleo = { versao: '0.4.0' };
(function (module) {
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

window.Nucleo.leitor = module.exports;
})({ exports: {} });
(function (module) {
'use strict';
// Sugere matéria, tema e microtema por palavras-chave. Tudo roda no computador, sem internet.
// Cada linha: Tema | Microtema | expressões (texto já sem acento e em minúsculas), separadas por ;;
const BASE = {
'Direito Penal': `
Parte geral|Lei penal no tempo e no espaço|lei penal mais (?:grave|benefica|severa);;retroatividade;;novatio legis;;abolitio criminis;;ultratividade;;extraterritorialidade;;tempo do crime
Parte geral|Teoria do crime, dolo e culpa|imputacao objetiva;;dolo eventual;;culpa consciente;;teoria finalista|funcionalismo;;tipicidade;;omissivos? (?:proprio|improprio)|crimes? omissivo;;nexo (?:de causalidade|causal);;principio da insignificancia
Parte geral|Erro de tipo e de proibição|erro de tipo;;erro de proibicao;;erro sobre a pessoa;;descriminante;;aberratio
Parte geral|Tentativa, desistência e arrependimento|tentativa;;crime impossivel;;desistencia voluntaria;;arrependimento (?:eficaz|posterior)
Parte geral|Ilicitude e culpabilidade|estado de necessidade;;legitima defesa;;excludente de ilicitude|excludente da ilicitude;;inexigibilidade de conduta;;inimputavel|inimputabilidade|semi-imputa;;coacao moral;;embriaguez
Parte geral|Concurso de pessoas|participe;;coautor;;concurso de (?:pessoas|agentes);;cooperacao dolosamente distinta;;autoria mediata|dominio do fato
Parte geral|Concurso de crimes|concurso (?:material|formal);;crime continuado|continuidade delitiva
Parte geral|Dosimetria da pena|dosimetria;;pena-base|pena base;;agravante|atenuante;;reincidencia|reincidente;;maus antecedentes;;circunstancias judiciais;;regime inicial
Parte geral|Penas alternativas e sursis|restritivas? de direitos;;substituicao da pena;;suspensao condicional da pena|sursis;;pena de multa
Parte geral|Prescrição e extinção da punibilidade|prescricao (?:da pretensao punitiva|retroativa|executoria|penal)|prescricional;;extincao da punibilidade|extinta a punibilidade;;menoridade relativa;;perdao judicial;;decadencia do direito de queixa
Parte especial|Crimes contra a vida|homicidio;;feminicidio;;infanticidio;;aborto;;suicidio
Parte especial|Lesões, honra e liberdade individual|lesao corporal;;calunia|difamacao;;injuria;;ameaca;;stalking|perseguicao;;constrangimento ilegal;;carcere privado|sequestro
Parte especial|Furto e roubo|\\bfurt(?:o|ar);;\\broub(?:o|ar);;subtrai;;simulacro;;inversao da posse|amotio;;latrocinio;;extorsao
Parte especial|Estelionato, receptação e outros crimes patrimoniais|estelionato;;receptacao;;apropriacao indebita;;crime de dano;;escusa absolutoria
Parte especial|Crimes contra a dignidade sexual|estupro;;importunacao sexual;;dignidade sexual;;ato libidinoso;;assedio sexual
Parte especial|Crimes contra a administração e a fé pública|peculato;;corrupcao (?:ativa|passiva);;concussao;;desacato|desobediencia;;falsidade ideologica|falsificacao|documento falso;;prevaricacao;;denunciacao caluniosa
Legislação penal especial|Lei de Drogas|trafico (?:de drogas|privilegiado|ilicito);;lei (?:de drogas|n?.{0,4}11\\.343);;entorpecente|cocaina|maconha;;associacao para o trafico
Legislação penal especial|Armas, crimes hediondos e organização criminosa|estatuto do desarmamento|10\\.826;;arma de fogo de uso;;posse de arma|porte (?:ilegal )?de arma;;organizacao criminosa;;hediond;;lavagem de (?:dinheiro|capitais)
Legislação penal especial|Racismo, tortura e outros crimes|crime de racismo|injuria racial;;7\\.716;;tortura;;genocidio;;crimes? ambienta;;crimes? de transito|embriaguez ao volante`,
'Direito Processual Penal': `
Investigação|Inquérito e investigação|inquerito policial;;autoridade policial;;indiciad;;arquivamento;;juiz(?:o)? de garantias
Investigação|Acordo de não persecução penal|nao persecucao;;\\banpp\\b
Ação e competência|Ação penal|acao penal (?:publica|privada);;queixa-crime|queixa crime;;representacao da vitima;;denuncia (?:foi )?(?:oferecida|recebida)|recebimento da denuncia;;justa causa
Ação e competência|Competência|competencia (?:da justica|do juri|criminal|por prerrogativa);;foro por prerrogativa;;conexao|continencia
Provas|Reconhecimento de pessoas|reconhecimento (?:de pessoas|pessoal|fotografico|equivocado);;tema 1\\.?258;;resolucao n?.{0,4}484
Provas|Cadeia de custódia|cadeia de custodia;;158-a;;vestigio
Provas|Busca e prova ilícita|busca (?:domiciliar|pessoal|e apreensao);;provas? ilicita|ilicitude das provas;;violacao de domicilio;;fundada suspeita;;interceptacao;;celular
Provas|Interrogatório, testemunhas e confissão|interrogatorio;;testemunha;;direito ao silencio;;confissao;;acareacao
Prisão e liberdade|Prisão e medidas cautelares|prisao (?:preventiva|em flagrante|temporaria|domiciliar);;medidas? cautelar(?:es)? divers;;audiencia de custodia;;liberdade provisoria|fianca;;relaxamento
Procedimentos|Tribunal do júri|tribunal do juri|jurados?;;pronuncia|impronuncia;;plenario;;quesit
Procedimentos|Procedimentos e juizado criminal|9\\.099;;menor potencial ofensivo;;transacao penal;;suspensao condicional do processo;;resposta a acusacao;;citacao por edital;;absolvicao sumaria;;incidente de insanidade
Procedimentos|Lei Maria da Penha|violencia domestica;;maria da penha|11\\.340;;medidas? protetivas? de urgencia
Nulidades e recursos|Nulidades|nulidade (?:absoluta|relativa)|nulidades;;pas de nullite|efetivo prejuizo;;preclusao;;ordem dos atos
Nulidades e recursos|Recursos e coisa julgada|recurso em sentido estrito;;apelacao criminal|razoes de apelacao;;embargos infringentes;;agravo em execucao;;reformatio in pejus;;coisa julgada|386, inciso
Ações autônomas|Habeas corpus|habeas corpus;;paciente;;autoridade coatora;;\\bwrit\\b
Ações autônomas|Revisão criminal e mandado de segurança|revisao criminal|revisional;;mandado de seguranca (?:em materia )?criminal;;621`,
'Execução Penal': `
Benefícios|Progressão de regime|progressao de regime;;exame criminologico;;requisito objetivo;;art\\. 112
Benefícios|Livramento condicional|livramento condicional;;periodo de prova
Benefícios|Remição|remicao;;dias remidos
Benefícios|Saídas e prisão domiciliar|saida temporaria;;prisao domiciliar;;permissao de saida;;monitoracao eletronica|tornozeleira;;sursis humanitario
Incidentes da execução|Falta grave e disciplina|falta (?:grave|disciplinar|media|leve)|faltas? disciplinares;;regime disciplinar diferenciado|\\brdd\\b;;procedimento administrativo disciplinar;;sancao disciplinar
Incidentes da execução|Indulto, comutação e unificação|indulto|comutacao;;graca;;unificacao (?:das|de) penas
Incidentes da execução|Medida de segurança|medidas? de seguranca;;antimanicomial;;hospital de custodia;;desinternacao|cessacao da periculosidade
Direitos da pessoa presa|Condições de prisão e superlotação|superlotacao|ocupacao de quase;;estado de coisas inconstitucional|adpf 347;;unidade prisional|estabelecimento penal;;separacao adequada;;regras de (?:mandela|bangkok)
Direitos da pessoa presa|Assistência, visitas e trabalho|visita intima|visitantes?|revista vexatoria;;trabalho (?:externo|do preso);;assistencia (?:religiosa|material|a saude) ao preso;;mulher(?:es)? (?:presa|gestante)
Órgãos|Órgãos da execução penal|orgaos da execucao;;juizo da execucao|vara de execuc;;conselho penitenciario|patronato;;lei de execuc(?:ao|oes) pena(?:l|is)|\\blep\\b;;7\\.210`,
'Criminologia': `
Criminologia crítica|Criminologia crítica e expansão penal|criminologia critica;;populismo penal;;neoliberalismo;;expansao do direito penal|hipertrofia penal;;abolicionismo;;garantismo;;direito penal do inimigo
Criminologia crítica|Necropolítica, racismo e seletividade|necropolitica|mbembe;;seletividade;;racismo estrutural;;encarceramento em massa
Escolas e teorias|Labelling approach (reação social)|labelling|etiquetamento;;reacao social;;outsiders|becker;;desvio;;rotul
Escolas e teorias|Escolas criminológicas|criminologi[ac];;escola (?:de chicago|positiva|classica);;ecologia criminal|desorganizacao social;;anomia|merton;;lombroso;;subcultura;;associacao diferencial;;vitimologia|vitimizacao`,
'Direito Civil': `
Parte geral|Pessoas, capacidade e ausência|incapaz(?:es)?;;emancipa;;direitos da personalidade;;ausencia;;morte presumida;;curatela|interdicao|tomada de decisao apoiada;;pessoa juridica;;domicilio
Parte geral|Negócio jurídico e seus defeitos|negocio juridico;;simulacao;;lesao|estado de perigo;;dolo|coacao;;fraude contra credores;;anulavel|nulidade do negocio;;ato juridico stricto|ato-fato|ato fato
Parte geral|Prescrição e decadência|prescricao|prescricional|prescrit;;decadencia|decadencial;;pretensao
Obrigações|Obrigações|obrigac(?:ao|oes) (?:de|solidaria|alternativa);;solidariedade;;novacao|sub-rogacao|dacao em pagamento;;cessao de credito|assuncao de divida;;adimplemento|inadimplemento;;clausula penal|arras;;mora
Obrigações|Responsabilidade civil|responsabilidade civil;;dano(?:s)? mora(?:l|is);;dano estetico;;nexo causal;;ato ilicito;;indeniza
Contratos|Compra e venda, doação e empréstimo|compra e venda|vendeu;;doacao|doou;;comodato|cedeu verbalmente;;mutuo;;evicção|eviccao|vicios? redibitorio;;emprest
Contratos|Locação|locacao|locatari|locador;;8\\.245;;aluguel|alugueis;;despejo;;inquilin
Contratos|Fiança, seguro e contratos em geral|fianca|fiador;;seguradora|contrato de seguro;;boa-fe objetiva|funcao social do contrato;;resolucao do contrato|onerosidade excessiva;;mandato;;corretagem|empreitada;;contrato(?:s)? aleatorio
Direitos reais|Posse|\\bposse\\b;;esbulho|turbacao;;possuidor;;reintegracao;;benfeitoria
Direitos reais|Usucapião|usucapiao;;posse (?:exclusiva|mansa);;abandono do lar
Direitos reais|Propriedade, condomínio e laje|direito real|direitos reais;;propriedade;;condomini|copropriedade;;\\blaje\\b;;servidao|usufruto|superficie;;direito de vizinhanca;;regularizacao fundiaria
Direitos reais|Garantias reais|hipoteca;;penhor;;alienacao fiduciaria;;anticrese
Família|Casamento, união estável e divórcio|uniao estavel|companheir;;casa(?:mento|ram|da|do)\\b|conjuge;;divorci;;nome de (?:casada|solteira)
Família|Regime de bens e partilha|regime (?:de|legal)|comunhao (?:parcial|universal);;partilha;;separacao (?:legal|obrigatoria|convencional);;meacao|bens comuns
Família|Alimentos|alimentos;;alimentante|alimentando;;avos|avoeng;;pensao aliment
Família|Filiação, guarda e poder familiar|guarda (?:compartilhada|unilateral|do filho)|\\bguarda\\b;;paternidade|filiacao|socioafetiv;;poder familiar;;alienacao parental;;convivencia;;tutela se aplica|tutor
Sucessões|Vocação hereditária e herança|heranca|herdeir;;sucessao (?:legitima|provisoria)?;;vocacao hereditaria;;faleceu|falecimento;;direito de representacao|estirpe;;colacao|sonegad;;inventari
Sucessões|Testamento|testament;;legado|legatari;;legitima;;deserdacao|indignidade`,
'Direito Processual Civil': `
Gratuidade e despesas|Gratuidade de justiça|gratuidade (?:de|da) justica|justica gratuita;;hipossuficiencia economica|insuficiencia de recursos;;98 do cpc
Gratuidade e despesas|Honorários e custas|honorarios (?:sucumbenciais|advocaticios|de sucumbencia);;sucumbencia;;custas
Partes e terceiros|Litisconsórcio e intervenção de terceiros|litisconsorci|litisconsorte;;denunciacao da lide|chamamento ao processo;;assistencia (?:simples|litisconsorcial);;amicus curiae;;embargos de terceiro|oposicao;;desconsideracao da personalidade;;custos vulnerabilis;;curador(?:ia)? especial
Processo de conhecimento|Competência|competencia (?:territorial|absoluta|relativa|para processar);;incompetencia;;conflito de competencia
Processo de conhecimento|Petição inicial, citação e resposta|peticao inicial;;citacao;;contestacao|reconvencao;;revelia|revel\\b;;audiencia de conciliacao;;emenda da inicial;;acao declaratoria
Processo de conhecimento|Tutela provisória|tutela (?:provisoria|de urgencia|antecipada|da evidencia|cautelar);;estabilizacao
Processo de conhecimento|Provas|\\bprovas?\\b;;pericial|perito|pericia;;onus da prova;;ata notarial;;depoimento pessoal
Processo de conhecimento|Sentença e coisa julgada|coisa julgada;;sentenca;;acao rescisoria;;julgamento antecipado;;remessa necessaria
Recursos e precedentes|Apelação e agravo|apelacao;;agravo (?:de instrumento|interno);;efeito suspensivo;;1\\.015
Recursos e precedentes|Recursos aos tribunais superiores|recurso (?:especial|extraordinario);;embargos de divergencia;;prequestionamento;;repercussao geral;;juizo de admissibilidade
Recursos e precedentes|Precedentes e demandas repetitivas|\\birdr\\b|demandas repetitivas;;assuncao de competencia;;precedente;;reclamacao;;distinguishing
Execução|Cumprimento de sentença e impugnação|cumprimento de sentenca;;impugnacao;;execucao de alimentos|prisao civil;;quinze\\) dias para pagamento
Execução|Execução de título extrajudicial|titulo extrajudicial|execucao (?:de titulo|fiscal);;embargos a execucao;;penhora|impenhora;;exequente|executado;;sisbajud|carteira nacional de habilitacao|medidas (?:executivas )?atipicas;;bem de familia
Procedimentos especiais|Ações possessórias|acoes possessorias|acao possessoria|reintegracao de posse;;manutencao de posse|interdito;;ocupantes|ocupacao coletiva
Procedimentos especiais|Ações de família e jurisdição voluntária|acoes de familia|acao de (?:alimentos|divorcio|guarda);;alimentos gravidicos;;jurisdicao voluntaria;;inventario;;acao monitoria
Processo coletivo|Ação civil pública e processo coletivo|acao civil publica;;direitos? difusos?|individuais homogeneos;;legitimidade (?:extraordinaria|coletiva);;7\\.347;;termo de ajustamento;;acao popular;;mandado de seguranca coletivo
Juizados|Juizados especiais e Fazenda Pública|juizado(?:s)? especia;;12\\.153|10\\.259;;fazenda publica;;precatorio|requisicao de pequeno valor;;mandado de seguranca`,
'Direito do Consumidor': `
Direitos básicos|Relação de consumo e princípios|relacao de consumo;;consumidor(?:es)?;;fornecedor;;politica nacional das relacoes;;vulnerabilidade do consumidor;;inversao do onus;;codigo de defesa do consumidor|\\bcdc\\b;;procon
Responsabilidade|Fato e vício do produto ou serviço|vicio (?:do|oculto|de qualidade);;fato do (?:produto|servico);;defeito;;recall;;garantia (?:legal|contratual);;adquiriu um
Práticas comerciais|Publicidade|publicidade|publicitari;;enganosa|abusiva;;influenciador|campanha
Práticas comerciais|Práticas abusivas e cobrança|praticas? abusiva;;cobranca (?:indevida|vexatoria);;repeticao (?:do|de) indebito|devolucao em dobro;;banco de dados|cadastro(?:s)? de (?:inadimplentes|consumidores)|negativacao;;pagou em excesso
Proteção contratual|Contratos de consumo e superendividamento|clausula(?:s)? abusiva;;superendivid;;credito consignado;;direito de arrependimento;;contrato de adesao;;instituicao financeira|juros
Proteção contratual|Planos de saúde e serviços essenciais|planos? de saude|operadora;;agua e esgoto|energia eletrica|corte no fornecimento;;concessionaria;;instituicao de ensino`,
'Direito Empresarial': `
Falência e recuperação|Falência e recuperação judicial|falencia|falido|massa falida;;recuperacao (?:judicial|extrajudicial);;11\\.101
Títulos de crédito|Títulos de crédito|titulos? de credito;;nota promissoria|cheque|duplicata|letra de cambio;;\\baval|avalista|avalizad;;endoss
Direito societário|Sociedades|contrato social;;sociedade (?:limitada|em comum|anonima|simples|empresaria);;socios?\\b;;junta comercial;;desconsideracao
Empresa|Empresário, marcas e pequenas empresas|microempresa|empresas? de pequeno porte|123/2006;;registrar como marca|\\bmarcas?\\b|patente;;estabelecimento empresarial|trespasse;;representante comercial;;garantia solidaria|nome empresarial`,
'Direito da Criança, do Adolescente e do Idoso': `
Ato infracional|Medidas socioeducativas|socioeducativ;;internacao;;liberdade assistida|semiliberdade;;prestacao de servicos a comunidade;;sinase|12\\.594
Ato infracional|Ato infracional e procedimento|ato infracional;;remissao;;apuracao de ato;;internacao provisoria;;quarenta e cinco dias
Convivência familiar|Adoção e entrega voluntária|adocao|adotante|adotand;;entrega voluntaria|entregar (?:seu|o) filho;;estagio de convivencia
Convivência familiar|Acolhimento, guarda e família substituta|acolhimento (?:familiar|institucional);;familia (?:acolhedora|substituta|extensa);;destituicao do poder familiar;;irmaos;;\\bguarda\\b
Proteção integral|Medidas de proteção e Conselho Tutelar|medidas? (?:de protecao|protetiva);;conselho tutelar;;violencia .{0,40}contra a crianca|14\\.344|13\\.431;;escuta especializada;;conanda
Proteção integral|Direitos fundamentais e proteção digital|crianca(?:s)? e (?:do |ao |a |d[oa]s )?adolescente|estatuto da crianca|\\beca\\b;;ambiente digital|15\\.211;;creche|educacao infantil;;trabalho infantil|aprendiz;;vara da infancia
Pessoa idosa|Estatuto da Pessoa Idosa|pessoa idosa|estatuto (?:da pessoa idosa|do idoso)|10\\.741;;idos[oa]s?\\b;;longa permanencia`,
'Direito Constitucional': `
Teoria da Constituição|Interpretação e eficácia das normas|interpretacao constitucional|interpretacao da constituicao;;originalismo|consequencialismo|hermeneutic;;eficacia (?:plena|contida|limitada);;poder constituinte;;mutacao constitucional;;argumentativ
Direitos fundamentais|Direitos individuais e liberdades|liberdade de (?:expressao|imprensa|associacao|reuniao|crenca);;direitos? fundamenta;;associacao de moradores;;sigilo;;provedor|marco civil|rede social;;direito antidiscriminatorio|igualdade material
Direitos fundamentais|Remédios constitucionais|mandado de injuncao;;habeas data;;mandado de seguranca;;acao popular
Direitos fundamentais|Direitos sociais e ordem social|direitos? socia(?:l|is);;ordem social;;saude|educacao|moradia;;reserva do possivel|minimo existencial;;seguridade social|assistencia social;;indigena|quilombola
Direitos fundamentais|Nacionalidade e direitos políticos|nacionalidade|naturaliza|brasileiro nato;;elegi|inelegi;;direitos politicos;;partido(?:s)? politico;;extradicao
Organização do Estado|Repartição de competências|competencia (?:privativa|concorrente|comum|legislativa|suplementar)|compete privativamente;;lei estadual que;;repartico?ao de competencias|reparticao constitucional;;interesse local|lei organica
Organização do Estado|Intervenção e federação|intervencao (?:federal|do estado|estadual)?;;pacto federativo|ente federativo|entes federativos;;criacao de municipio
Organização dos Poderes|Poder Legislativo e processo legislativo|processo legislativo;;medida provisoria;;emenda constitucional;;comissao parlamentar de inquerito|\\bcpi\\b;;iniciativa (?:privativa|de lei);;assembleia legislativa|camara municipal|congresso nacional
Organização dos Poderes|Executivo e Judiciário|presidente da republica|chefe do poder executivo|governador;;crime de responsabilidade;;conselho nacional de justica;;poder judiciario;;estado de (?:sitio|defesa)|crise institucional
Organização dos Poderes|Funções essenciais à Justiça|funcoes essenciais;;ministerio publico;;advocacia publica
Controle de constitucionalidade|Controle de constitucionalidade|controle (?:de constitucionalidade|concentrado|difuso|incidental);;acao direta|\\badi\\b|\\badc\\b|\\badpf\\b;;inconstitucional(?:idade)?;;modulacao;;sumula vinculante|reserva de plenario
Finanças e tributação|Sistema tributário e orçamento|tributo|tributari|imposto|\\bipva\\b|\\biptu\\b;;anterioridade;;imunidade;;lei orcamentaria|orcament;;financas publicas`,
'Direito Administrativo': `
Atos e poderes|Atos administrativos|atos? administrativo;;desvio de (?:finalidade|poder)|excesso de poder|abuso de poder;;anulacao|revogacao|autotutela;;motivacao;;principios? da (?:legalidade|administracao)
Atos e poderes|Poderes e processo administrativo|poder (?:de policia|disciplinar|regulamentar|hierarquico);;processo administrativo;;sancao administrativa;;9\\.784
Agentes públicos|Servidores e concursos|servidor(?:a|es)? publi;;concurso publico|candidat;;cargo (?:efetivo|em comissao|publico);;estagio probatorio|estabilidade;;aposentadoria|proventos;;acumulacao de cargos
Agentes públicos|Improbidade e responsabilização|improbidade|8\\.429;;erro grosseiro|\\blindb\\b;;ato doloso;;enriquecimento ilicito
Licitações e contratos|Licitações|licitac(?:ao|oes)|14\\.133;;pregao|concorrencia|dialogo competitivo;;edital;;habilitacao|propostas;;dispensa|inexigibilidade
Licitações e contratos|Contratos, concessões e parcerias|concessao|concessionaria|permissao|8\\.987;;parceria publico|organizac(?:ao|oes) (?:da sociedade civil|socia(?:l|is))|13\\.019;;contrato administrativo|equilibrio economico;;convenio|prestacao de contas
Organização|Administração direta e indireta|administracao (?:indireta|direta);;autarquia|fundac(?:ao|oes) publica|empresas? publica|sociedade de economia mista;;agencia reguladora;;desconcentracao|descentralizacao
Responsabilidade do Estado|Responsabilidade civil do Estado|responsabilidade (?:civil do estado|objetiva|civil da administracao);;37, § ?6;;danos causados a terceiro;;morte de detento;;omissao (?:estatal|do estado)
Bens e intervenção|Bens públicos e uso por particulares|bens? publico|bens de uso|area publica|solo publico;;permissao de uso|autorizacao de uso|concessao de uso;;ocupac(?:ao|oes);;regularizacao fundiaria|\\breurb\\b;;preservacao permanente
Bens e intervenção|Desapropriação e intervenção na propriedade|desapropria;;tombamento|tombad;;servidao administrativa|requisicao administrativa|limitacao administrativa;;estatuto da cidade|plano diretor|zoneamento
Serviços públicos|Saúde e políticas públicas|medicamento|\\bsus\\b|patologia;;politica publica|politicas publicas;;incorporad;;alto custo;;servicos? publico`,
'Direitos Humanos': `
Sistema interamericano|Corte e Comissão Interamericana|corte interamericana|corte idh;;comissao interamericana|\\bcidh\\b;;pacto de san jose|convencao americana;;caso .{3,60} vs?\\.? brasil;;sistema interamericano;;medidas provisorias;;controle de convencionalidade
Sistema global|Sistema global e tratados da ONU|sistema (?:global|onusiano|universal);;onu\\b|nacoes unidas;;comite|cedaw|relator especial;;pacto internacional|declaracao universal;;convencao (?:sobre|para|contra|internacional);;tribunal penal internacional|estatuto de roma
Teoria geral|Teoria dos direitos humanos|teoria (?:critica|geral) dos direitos humanos;;universalis|relativis|multicultural;;gerac(?:ao|oes) de direitos|dimensoes;;afirmacao historica;;direitos humanos;;hierarquia|supralegal|emenda constitucional
Grupos vulneráveis|Igualdade racial|racismo|racial|populacao negra;;adpf n?.{0,4}973;;cotas;;discriminacao;;quilombola
Grupos vulneráveis|Direitos das mulheres e gênero|violencia (?:contra as? mulher|de genero|obstetrica)|feminicidio;;legitima defesa da honra;;genero;;lgbt|homofobia|transgener|mulheres trans;;gravida|gestante|gravidez
Grupos vulneráveis|Pessoas com deficiência, refugiados e situação de rua|pessoa(?:s)? com deficiencia;;refugiad|migrante|apatrid;;situacao de rua;;povos indigenas|comunidades tradicionais
Memória e verdade|Desaparecimento, tortura e justiça de transição|desaparecid|desaparecimento;;comissao (?:nacional )?da verdade|ditadura|justica de transicao|anistia;;tortura
Direitos sociais|Moradia, desastres e direitos sociais|moradia|aluguel social|desaloj;;precipitacoes|calamidade|desastre;;remocao|despejo coletivo|adpf 828;;protecao social`,
'Princípios Institucionais da Defensoria': `
Autonomia e organização|Autonomia e orçamento|autonomia (?:funcional|administrativa|financeira);;proposta orcamentaria;;iniciativa de lei;;lei orcamentaria anual;;134 da constituicao
Autonomia e organização|Órgãos da Defensoria|defensor(?:a)? public[oa]-geral;;conselho superior;;corregedoria;;ouvidoria|ouvidor;;orgaos? (?:de atuacao|de execucao|auxiliar|de administracao);;lei complementar (?:federal |estadual )?n?.{0,4}(?:80|6)\\b
Membros|Garantias e prerrogativas|prerrogativa;;inamovibilidade|independencia funcional|irredutibilidade;;intimacao pessoal|prazo em dobro;;poder de requisicao|requisitar;;independentemente de mandato|capacidade postulatoria;;inscricao na oab|ordem dos advogados
Membros|Deveres, proibições e carreira|cessao|classe especial|promocao|remocao;;deixar de promover|recusa de atuacao;;deveres|proibicoes|impediment;;defensor natural
Atuação|Funções institucionais e assistência jurídica|funcoes institucionais;;assistencia juridica (?:integral|suplementar)?|assistencia judiciaria;;necessitad|hipossuficien;;acesso a justica;;advocacia dativa|convenio com a oab;;defensoria publica
Atuação|Tutela coletiva e custos vulnerabilis|custos vulnerabilis;;tutela coletiva|legitimidade .{0,30}defensoria;;ondas? (?:de|renovatoria)|cappelletti;;solidarismo|litigancia estrategica
Gratuidade de justiça|Gratuidade de justiça|gratuidade (?:de|da) justica|justica gratuita;;insuficiencia de recursos|beneficiario da gratuidade;;multas? processua`,
'Língua Portuguesa': `
Texto|Interpretação de texto|infere-se do texto|ideias (?:do|e aos aspectos)|segundo o texto|de acordo com o texto|autor do texto;;aspectos linguisticos;;depreende-se
Gramática|Gramática e reescrita|correcao gramatical;;sentidos originais;;forma verbal|vocabulo|pronome|conjuncao|preposicao;;crase|virgula;;reescrit`,
'Direito Previdenciário': `
Regime geral|Benefícios|beneficio de prestacao continuada|\\bloas\\b;;auxilio-doenca|incapacidade temporaria|aposentadoria por;;pensao por morte;;\\binss\\b|segurad[oa];;salario-maternidade
Regime geral|Custeio e segurados|salario de contribuicao;;custeio;;regime geral de previdencia|\\brgps\\b;;contribuic(?:ao|oes) (?:previdenciaria|socia)`,
'Filosofia e Sociologia Jurídica': `
Filosofia e Sociologia|Filosofia do Direito|kelsen|dworkin|alexy|\\bhart\\b|rawls|habermas|kant\\b|aristoteles;;jusnaturalis|positivismo juridico|pos-positivis;;filosofia do direito;;teoria pura
Filosofia e Sociologia|Sociologia Jurídica|sociologia;;weber|durkheim|marx\\b|bourdieu|foucault|boaventura;;pluralismo juridico
Ciência política|Teoria do Estado e formas de governo|formas? de governo;;sistemas? de governo|presidencialismo|parlamentarismo;;elementos (?:constitutivos )?do estado`,
'Direito Ambiental e Agrário': `
Ambiental|Meio ambiente|\\blicenciamento ambiental|codigo florestal|12\\.651;;area de preservacao permanente|reserva legal;;poluidor.pagador|usuario.pagador
Agrário|Política agrária e reforma agrária|reforma agraria|8\\.629;;arrendamento rural|parceria (?:rural|agricola)|estatuto da terra;;titulo de dominio`,
'Medicina Legal': `
Medicina legal|Lesões e instrumentos|medicina legal|medico.legal;;perfurocortante|cortocontundente|perfurocontundente;;eletroplessao|fulguracao
Medicina legal|Sexologia forense|sexologia forense;;abortamento`,
};
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const REGRAS = Object.entries(BASE).flatMap(([materia, txt]) => txt.trim().split('\n').map((l) => {
  const [tema, micro, ...re] = l.split('|');
  return { materia, tema, microtema: micro, re: re.join('|').split(';;').map((x) => new RegExp(x, 'g')) };
}));
const TAXONOMIA = Object.fromEntries(Object.keys(BASE).map((m) => [m, REGRAS.filter((r) => r.materia === m).map((r) => ({ tema: r.tema, microtema: r.microtema }))]));

const TITULOS = [
  [/processua?l? penal|processo penal/, 'Direito Processual Penal'], [/execuc(?:ao|oes) pena/, 'Execução Penal'], [/criminologia/, 'Criminologia'], [/legislacao penal|direito penal|^penal/, 'Direito Penal'],
  [/processua?l? civil|processo civil|tutela coletiva|difusos/, 'Direito Processual Civil'], [/consumidor/, 'Direito do Consumidor'], [/empresaria|comercial/, 'Direito Empresarial'], [/crianca|adolescente|infancia|idos/, 'Direito da Criança, do Adolescente e do Idoso'],
  [/direitos humanos/, 'Direitos Humanos'], [/institucion|defensoria publica/, 'Princípios Institucionais da Defensoria'], [/previdenciari/, 'Direito Previdenciário'], [/filosofia|sociologia/, 'Filosofia e Sociologia Jurídica'], [/ambiental|agrari/, 'Direito Ambiental e Agrário'], [/medicina legal/, 'Medicina Legal'], [/portugu/, 'Língua Portuguesa'],
  [/constitucional|tributari|financeiro/, 'Direito Constitucional'], [/administrativo|urbanistic/, 'Direito Administrativo'], [/civil/, 'Direito Civil'],
];
// Um título com duas matérias ("Criança e Princípios Institucionais") não decide sozinho.
function materiasDoTitulo(t) { let n = norm(t); if (!n) return []; const out = []; for (const [re, m] of TITULOS) if (re.test(n)) { out.push(m); n = n.replace(re, ' '); } return out; }

function pontuar(q) {
  const alvo = norm([q.comando, q.enunciado].join(' ')), alts = norm(Object.values(q.alternativas || {}).join(' '));
  return REGRAS.map((r) => {
    let s = 0;
    for (const re of r.re) { const a = (alvo.match(re) || []).length, b = (alts.match(re) || []).length; if (a) s += 2 + Math.min(a - 1, 3) * 0.4; if (b) s += 1 + Math.min(b - 1, 4) * 0.25; }
    return { r, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
}

const forca = (todos, m) => { const v = todos.filter((x) => x.r.materia === m); return v.length ? v[0].s + (v[1] ? v[1].s * 0.5 : 0) + (v[2] ? v[2].s * 0.25 : 0) : 0; };

// As provas agrupam as questões por matéria. Sem título, a vizinhança ajuda a decidir.
function classificarTodas(questoes) {
  const nomes = Object.keys(BASE), TROCA = 1.1;
  const dados = questoes.map((q) => {
    const todos = pontuar(q), dados = materiasDoTitulo(q.materia);
    const f = nomes.map((m) => (dados.length && !dados.includes(m) ? -1 : forca(todos, m)));
    const max = Math.max(...f, 0.001);
    return { todos, titulo: dados, e: f.map((x) => (x < 0 ? -50 : x / max * Math.min(1, 0.35 + max / 12))) };
  });
  const volta = []; let ant = nomes.map(() => 0);
  dados.forEach((d, k) => {
    const melhor = ant.indexOf(Math.max(...ant));
    volta.push(nomes.map((_, m) => (k && ant[m] < ant[melhor] - TROCA ? melhor : m)));
    ant = nomes.map((_, m) => d.e[m] + (k ? Math.max(ant[m], ant[melhor] - TROCA) : 0));
  });
  const escolha = []; let m = ant.indexOf(Math.max(...ant));
  for (let k = dados.length - 1; k >= 0; k--) { escolha[k] = m; m = volta[k][m]; }
  return dados.map((d, k) => {
    const materia = nomes[escolha[k]], sozinha = d.e.indexOf(Math.max(...d.e)) === escolha[k];
    const certoM = d.titulo.length === 1 || (sozinha && (escolha[k - 1] === escolha[k] || escolha[k + 1] === escolha[k]));
    const l = d.todos.filter((x) => x.r.materia === materia), a = l[0], b = l[1];
    return {
      materia, tema: a ? a.r.tema : 'Geral', microtema: a ? a.r.microtema : 'Não classificado',
      duvida: !certoM || !a || a.s < 2 || (!!b && a.s < b.s * 1.15),
    };
  });
}
module.exports = { classificarTodas, materiasDoTitulo, TAXONOMIA };

window.Nucleo.classificador = module.exports;
})({ exports: {} });
