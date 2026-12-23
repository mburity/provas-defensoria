'use strict';
const { corrigir, situacao, desempenho, ultimasRespostas, lerGabaritoDigitado, lerPacote, lerProvas, pedidoDeQuestoes, fazerCopia, lerCopia } = window.Nota;
let D, TAX, versao, nova = null, tela = { nome: 'inicio' }, relogio = null;
const raiz = document.getElementById('raiz');
const BANCAS = ['FCC', 'Cebraspe', 'FGV', 'VUNESP', 'Outra'];
function h(tag, at, ...fil) {
  const [t, ...cl] = tag.split('.'), e = document.createElement(t); if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(at || {})) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v; else if (k === 'style') e.style.cssText = v; else if (k === 'class') e.className += ' ' + v; else e.setAttribute(k, v); }
  for (const f of fil.flat(3)) if (f !== null && f !== undefined && f !== false) e.append(f); return e;
}
const pt = (x) => Number(x).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const hms = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const dur = (s) => { s = Math.round(s); return s >= 3600 ? `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : s >= 60 ? `${Math.floor(s / 60)} min` : `${s} s`; };
const plural = (n, um, mais) => `${pt(n)} ${Math.abs(n) === 1 ? um : mais}`;
const novoId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
let tAviso; function avisar(t) { const a = document.getElementById('aviso'); a.textContent = t; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 6000); }
function salvar() { try { window.app.salvar(D); return true; } catch (e) { avisar('Não consegui salvar: ' + e.message); return false; } }
const prova = (id) => D.provas.find((p) => p.id === id);
const aberta = (id) => D.tentativas.find((t) => t.provaId === id && !t.fim);
const ultima = (id) => D.tentativas.filter((t) => t.provaId === id && t.fim).sort((a, b) => b.fim - a.fim)[0];
function perguntar(titulo, texto, sim) {
  return new Promise((ok) => { const d = h('dialog', { 'aria-label': titulo }, h('h2', {}, titulo), h('p', {}, texto), h('div.fila', {}, h('button.btn', { onclick: () => { d.close('s'); } }, sim), h('button.btn.cl', { onclick: () => d.close('') }, 'Voltar'))); d.addEventListener('close', () => { ok(d.returnValue === 's'); d.remove(); }); document.body.append(d); d.showModal(); });
}
function ir(nome, x) { pararRelogio(); tela = { nome, ...x }; pintar(); window.scrollTo(0, 0); }
function topo(cur) { const b = (n, t) => h('button', { 'aria-current': n === cur ? 'page' : null, onclick: () => ir(n) }, t); return h('header.topo', {}, h('div.marca', {}, h('i'), h('i'), 'Provas da Defensoria'), h('nav', { 'aria-label': 'Principal' }, b('inicio', 'Provas'), b('questoes', 'Questões'), b('desempenho', 'Desempenho'))); }
function pintar() { const y = window.scrollY; raiz.replaceChildren(...[TELAS[tela.nome]()].flat()); window.scrollTo(0, y); }
const chips = (ops, val, muda, rot) => h('div.chips', { role: 'group', 'aria-label': rot }, ops.map(([v, t]) => h('button', { 'aria-pressed': String(v === val), onclick: () => muda(v) }, t)));
const paras = (t) => String(t || '').split('\n').map((p) => h('p', {}, p));

// ---------- Início
const PAD = '1000000100000101000000100001000010000001';
function escolher() { const i = h('input', { type: 'file', multiple: '', accept: '.pdf,.json' }); i.addEventListener('change', () => receber([...i.files])); i.click(); }
async function receber(files) {
  if (['resolver', 'treino'].includes(tela.nome)) return avisar('Pause a prova ou encerre o treino antes de adicionar arquivos.');
  const pacotes = files.filter((f) => /\.json$/i.test(f.name));
  if (pacotes.length) { await receberPacotes(pacotes); if (pacotes.length === files.length) return; }
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
  if (!pdfs.length) return avisar('Solte provas em PDF ou um pacote de questões inéditas.');
  ir('lendo');
  try {
    const arqs = await Promise.all(pdfs.map(async (f) => ({ nome: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    const r = await window.app.ler(arqs), ce = r.formato === 'CE';
    const p = { id: novoId(), nome: r.nome, banca: r.banca, formato: r.formato, horas: r.horas, regras: ce ? { certa: 0.5, errada: 0.5 } : { certa: 1, errada: 0 }, corte: null, minBloco: null, questoes: r.questoes.map((q) => ({ ...q, gabarito: null })), criada: Date.now(), origem: 'prova' };
    ir('conferir', { p, r, nova: true, pdf: arqs.find((a) => a.nome === r.arquivoProva).bytes, sec: r.gabaritoEscolhido, dig: '' });
  } catch (e) { ir('inicio'); avisar(e.message); }
}
async function receberPacotes(files) {
  let novas = 0, chegaram = 0, repetidas = 0; const falhas = [];
  for (const f of files) try {
    const texto = await f.text(), copia = lerCopia(texto);
    if (copia) { if (await restaurar(copia)) return; continue; }
    const prontas = lerProvas(texto, TAX);
    if (prontas) {
      for (const { prova: p, pdf } of prontas) {
        if (prova(p.id)) { repetidas++; continue; }
        D.provas.push(p); if (!salvar()) { D.provas.pop(); return; } chegaram++;
        if (pdf) await window.app.guardarPdf(p.id, Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))).catch(() => falhas.push(`${p.nome}: não consegui guardar o PDF original.`));
      }
      continue;
    }
    const p = lerPacote(texto, TAX);
    if (D.provas.some((x) => x.id === p.id)) throw new Error('Este pacote já está no app.');
    D.provas.push(p); if (!salvar()) { D.provas.pop(); return; } novas += p.questoes.length;
  } catch (e) { falhas.push(`${f.name}: ${e.message}`); }
  if (chegaram) ir('inicio'); else if (novas) ir('questoes', { f: { ...SEM_FILTRO, origem: 'inedita' } });
  avisar([chegaram ? `${plural(chegaram, 'prova adicionada', 'provas adicionadas')}.` : '', repetidas ? `${plural(repetidas, 'prova já estava', 'provas já estavam')} no app.` : '', novas ? `${plural(novas, 'questão inédita adicionada', 'questões inéditas adicionadas')}.` : '', ...falhas].filter(Boolean).join(' '));
}
async function restaurar(copia) {
  if ((D.provas.length || D.treinos.length) && !await perguntar('Restaurar a cópia?', `A cópia tem ${plural(copia.provas.length, 'prova ou pacote', 'provas ou pacotes')} e substitui tudo o que está no app agora.`, 'Restaurar')) return false;
  const antes = D; D = copia; if (!salvar()) { D = antes; return false; }
  ir('inicio'); avisar('Cópia restaurada.'); return true;
}
function baixarCopia() {
  const u = URL.createObjectURL(new Blob([fazerCopia(D)], { type: 'application/json' })), a = h('a', { href: u, download: `copia-provas-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const SEM_FILTRO = { origem: '', banca: '', materia: '', micro: '', estado: '' };
const inedita = (p) => p.origem === 'inedita';
const selo = () => h('span.selo', {}, 'Inédita');
const explica = (q) => (q.comentario || q.fonte) && h('div', { id: 'comentario', style: 'margin-top:10px;max-width:70ch' }, paras(q.comentario), q.fonte && h('p.peq.mut', { style: 'margin-top:6px' }, 'Base: ' + q.fonte));
let filtroB = '';
const TELAS = {
  lendo: () => [topo('inicio'), h('div.corpo', {}, h('div', {}, h('h1', {}, 'Lendo a prova'), h('p.mut', { style: 'margin-top:12px' }, 'Isso costuma levar poucos segundos.')))],
  inicio() {
    const ps = D.provas.filter((p) => p.origem === 'prova' && (!filtroB || p.banca === filtroB)).sort((a, b) => b.criada - a.criada);
    const usadas = [...new Set(D.provas.filter((p) => !inedita(p)).map((p) => p.banca))], pacs = D.provas.filter(inedita), pri = desempenho(D).prioridades[0];
    return [topo('inicio'),
      nova && h('div.novidade', { id: 'novidade', role: 'status' }, h('span', {}, `A versão ${nova} está pronta.`), h('button.btn', { id: 'reiniciar', onclick: () => window.app.reiniciar().catch((e) => avisar(e.message)) }, 'Reiniciar e atualizar'), h('span.peq', {}, 'Ou continue: ela entra sozinha na próxima vez que você abrir o app.')),
      h('section.solta', {}, h('div', {}, h('h1', {}, 'Solte a prova e o gabarito aqui'), h('p', {}, 'O app lê os PDFs, reconhece a banca e monta a prova para você marcar.'), h('button.btn.am', { id: 'escolher', onclick: escolher }, 'Escolher PDFs')), h('div.bolhas', { 'aria-hidden': 'true' }, [...PAD].map((c) => h(c === '1' ? 'i.on' : 'i')))),
      h('div.corpo', {}, h('div.larga', {}, h('div.fila', { style: 'justify-content:space-between' }, h('h2', {}, 'Suas provas'), usadas.length > 1 && chips([['', 'Todas'], ...usadas.map((b) => [b, b])], filtroB, (v) => { filtroB = v; pintar(); }, 'Banca')),
        ps.length ? ps.map(linhaProva) : h('p.vazio', {}, 'Nenhuma prova por aqui ainda. Baixe o caderno de prova e o gabarito definitivo no site da banca e solte os dois juntos.'),
          pacs.length > 0 && [h('h2', { style: 'margin-top:36px' }, 'Questões inéditas'), h('p.mut', { style: 'margin-top:4px' }, 'Escritas por IA para treino. Não entram na nota de corte.'), pacs.map((p) => h('div.linha', {}, h('div.a', {}, h('strong', {}, p.nome), h('br'), h('span.mut', {}, `Estilo ${p.banca === 'Outra' ? 'livre' : p.banca}, ${plural(p.questoes.length, 'questão', 'questões')}`)), h('div.fila', { style: 'gap:4px' }, h('button.lnk', { onclick: () => treinar(p.questoes.map((q) => ({ p, q }))) }, 'Treinar'), h('button.lnk', { onclick: () => apagar(p), 'aria-label': 'Excluir ' + p.nome }, 'Excluir'))))],
          h('p.mut.peq', { style: 'margin-top:36px' }, window.app.web ? 'Seus dados ficam só neste navegador. Se você limpar os dados do Chrome, eles se perdem, então salve uma cópia de vez em quando.' : 'Seus dados ficam só neste computador.'),
          h('div.fila', { style: 'gap:4px' }, D.provas.length > 0 && h('button.lnk', { id: 'copia', onclick: baixarCopia }, 'Salvar cópia'), h('button.lnk', { onclick: escolher }, 'Restaurar cópia')), versao && h('p.mut.peq', { id: 'versao-app', style: 'margin-top:8px' }, 'Versão ' + versao)),
        pri && h('aside.lado.am', {}, h('h2', {}, 'Estude primeiro: ' + pri.nome), h('p', { style: 'margin:12px 0 16px' }, `${pri.materia}. Você acertou ${pri.certa} de ${pri.n}.`), h('div.fila', {}, h('button.btn.cl', { onclick: () => ir('questoes', { f: { ...SEM_FILTRO, materia: pri.materia, micro: pri.nome } }) }, 'Treinar este tema'))))];
  },
  conferir: telaConferir, resolver: telaResolver, resultado: telaResultado, desempenho: telaDesempenho, questoes: telaQuestoes, treino: telaTreino,
};
function linhaProva(p) {
  const a = aberta(p.id), u = ultima(p.id), c = u && corrigir(p, u.respostas), temGab = p.questoes.some((q) => q.gabarito);
  const st = a ? [`${Object.values(a.respostas).filter(Boolean).length} de ${p.questoes.length}`, 'Em andamento'] : c ? [temGab ? plural(c.nota, 'ponto', 'pontos') : 'Sem gabarito', c.falta === null ? 'Corte não informado' : c.falta > 0 ? `${pt(c.falta)} abaixo do corte` : 'Acima do corte'] : ['Não iniciada', temGab ? 'Pronta para fazer' : 'Falta o gabarito'];
  return h('div.linha', {}, h('div.a', {}, h('strong', {}, p.nome), h('br'), h('span.mut', {}, `${p.banca === 'Outra' ? 'Outra banca' : p.banca}, ${p.questoes.length} ${p.formato === 'CE' ? 'itens de certo ou errado' : 'questões'}`)),
    h('div.b', {}, h('strong', {}, st[0]), h('br'), h('span', { class: !a && c && c.falta > 0 ? 'erro' : 'mut' }, st[1])),
    h('div.fila', { style: 'gap:4px' }, u && h('button.lnk', { onclick: () => ir('resultado', { t: u.id }) }, 'Ver resultado'), h('button.lnk', { onclick: () => comecar(p) }, a ? 'Continuar' : u ? 'Refazer' : 'Começar'), h('button.lnk', { onclick: () => ir('conferir', { p: structuredClone(p), nova: false, dig: '' }) }, 'Editar'), h('button.lnk', { onclick: () => apagar(p), 'aria-label': 'Excluir ' + p.nome }, 'Excluir')));
}
async function apagar(p) { if (!await perguntar(`Excluir ${p.nome}?`, `As respostas ${inedita(p) ? 'deste pacote' : 'e os resultados desta prova'} também serão ${inedita(p) ? 'apagadas' : 'apagados'}. Não dá para desfazer.`, 'Excluir')) return; D.provas = D.provas.filter((x) => x !== p); D.tentativas = D.tentativas.filter((t) => t.provaId !== p.id); D.treinos = D.treinos.map((t) => ({ ...t, itens: t.itens.filter((i) => i.p !== p.id) })).filter((t) => t.itens.length); if (salvar() && !inedita(p)) window.app.apagarPdf(p.id).catch(() => {}); pintar(); }
function comecar(p) { let t = aberta(p.id); if (!t) { t = { id: novoId(), provaId: p.id, respostas: {}, rever: {}, riscadas: {}, tempos: {}, restante: p.horas * 3600, inicio: Date.now(), fim: null, pos: 0 }; D.tentativas.push(t); salvar(); } ir('resolver', { t: t.id }); }

// ---------- Conferir
const sel = (val, ops, muda, id) => h('select', { id, onchange: (e) => muda(e.target.value) }, ops.map(([v, t]) => h('option', { value: String(v), selected: String(v) === String(val) }, t)));
function aplicarGab(x) { const s = x.r && x.sec !== null && x.sec !== undefined ? x.r.gabaritos[x.sec].respostas : {}, d = x.dig.trim() ? lerGabaritoDigitado(x.dig, x.p.questoes.length) : {}; const vale = x.p.formato === 'CE' ? /^[CE*]$/ : /^[A-E*]$/; for (const q of x.p.questoes) { const g = d[q.n] ?? s[q.n]; if (g && vale.test(g)) q.gabarito = g; else if (x.nova) q.gabarito = null; } }
function telaConferir() {
  const x = tela, p = x.p; aplicarGab(x);
  const com = p.questoes.filter((q) => q.gabarito).length, anul = p.questoes.filter((q) => q.gabarito === '*').map((q) => q.n);
  const falhas = p.formato === 'ME' ? p.questoes.filter((q) => Object.keys(q.alternativas).length < 4).map((q) => q.n) : [];
  const duv = p.questoes.filter((q) => x.todas || q.duvida || (x.vistas && x.vistas.has(q.n)));
  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : null; };
  const campo = (rot, el, aj) => h('label.campo', {}, rot, el, aj && h('small', {}, aj));
  
  const guardar = async (inicia) => {
    if (!p.nome.trim()) return avisar('Dê um nome para a prova.');
    p.questoes.forEach((q) => { q.duvida = false; });
    const k = D.provas.findIndex((z) => z.id === p.id); if (k >= 0) D.provas[k] = p; else D.provas.push(p);
    if (!salvar()) return; if (x.pdf) await window.app.guardarPdf(p.id, x.pdf).catch(() => avisar('A prova foi salva, mas não consegui guardar o PDF original.'));
    if (inicia) comecar(p); else ir('inicio');
  };
  return [topo('inicio'), h('div.corpo', {},
    h('div', { style: 'flex:1 1 340px' }, h('h1', {}, x.nova ? `Lemos ${p.questoes.length} ${p.formato === 'CE' ? 'itens' : 'questões'}` : 'Editar prova'),
      h('p', { id: 'resumoGab', style: 'font-size:18px;margin:12px 0 22px' }, com === p.questoes.length ? 'O gabarito cobre todas.' : com ? `O gabarito cobre ${com} de ${p.questoes.length}.` : 'Ainda falta o gabarito. Você pode resolver assim e colar o gabarito depois.', anul.length ? ` ${anul.length === 1 ? 'Anulada' : 'Anuladas'}: ${anul.join(', ')}.` : ''),
      falhas.length > 0 && h('p.erro', { style: 'margin-bottom:16px' }, `Confira no PDF as questões com alternativas incompletas: ${falhas.join(', ')}.`),
      h('div.lado.pilha', {},
        campo('Nome da prova', h('input', { id: 'nome', value: p.nome, oninput: (e) => { p.nome = e.target.value; } })),
        campo('Modo da banca', sel(p.banca, BANCAS.map((b) => [b, b === 'Outra' ? 'Outra banca' : b]), (v) => { p.banca = v; }, 'banca'), x.nova && p.banca !== 'Outra' ? 'Reconhecido pelo texto dos PDFs.' : null),
        x.r && x.r.gabaritos.length > 1 && campo('Versão do seu caderno', sel(x.sec, x.r.gabaritos.map((g, i) => [i, g.rotulo]), (v) => { x.sec = Number(v); pintar(); }, 'versao'), 'Confira o tipo impresso na capa da prova.'),
        campo('Cada acerto vale', h('input', { id: 'certa', inputmode: 'decimal', value: pt(p.regras.certa), onchange: (e) => { const n = num(e.target.value); if (n) p.regras.certa = n; pintar(); } })),
        campo('Cada erro desconta', h('input', { id: 'errada', inputmode: 'decimal', value: pt(p.regras.errada), onchange: (e) => { const n = num(e.target.value); if (n !== null) p.regras.errada = n; pintar(); } }), 'Confira no edital: a mesma banca pode mudar a regra.'),
        campo('Nota de corte oficial', h('input', { id: 'corte', inputmode: 'decimal', value: p.corte === null ? '' : pt(p.corte), placeholder: 'Deixe em branco se não souber', onchange: (e) => { p.corte = num(e.target.value); } }), 'Está no resultado da prova objetiva, no site da banca.'),
        p.questoes.some((q) => q.bloco) && campo('Mínimo por bloco ou grupo', h('input', { id: 'minb', inputmode: 'decimal', value: p.minBloco === null ? '' : pt(p.minBloco), placeholder: 'Só se o edital exigir', onchange: (e) => { p.minBloco = num(e.target.value) || null; } })),
        campo('Duração, em horas', h('input', { id: 'horas', inputmode: 'decimal', value: pt(p.horas), onchange: (e) => { const n = num(e.target.value); if (n) p.horas = n; } })),
        campo('Colar ou corrigir gabarito', h('textarea', { id: 'dig', rows: 3, placeholder: p.formato === 'CE' ? '1 C, 2 E, 3 C' : '1 A, 2 C, 3 anulada', onchange: (e) => { x.dig = e.target.value; pintar(); } }, x.dig), 'Vale mais do que o gabarito do PDF nas questões que você digitar.'))),
    h('div', { style: 'flex:2 1 520px' }, h('h2', {}, x.todas ? 'Matéria e microtema de cada questão' : duv.length ? `Confira ${plural(duv.length, 'questão', 'questões')}` : 'Tudo classificado'),
      h('p.mut', { style: 'margin:8px 0' }, 'O microtema é uma sugestão por palavras-chave. Corrija o que estiver errado, porque ele alimenta suas métricas.'),
      h('div.fila', { style: 'margin:14px 0' }, h('button.btn', { id: 'comecar', onclick: () => guardar(true) }, 'Começar a prova'), h('button.btn.cl', { id: 'guardar', onclick: () => guardar(false) }, x.nova ? 'Guardar para depois' : 'Salvar'), h('button.lnk', { onclick: () => { x.todas = !x.todas; pintar(); } }, x.todas ? 'Mostrar só as dúvidas' : 'Ver todas')),
      duv.map((q) => { const lista = TAX[q.materia] || [], opc = lista.map((m) => [m.microtema, m.microtema]); if (!lista.some((m) => m.microtema === q.microtema)) opc.unshift([q.microtema, q.microtema]); x.vistas ||= new Set(p.questoes.filter((z) => z.duvida).map((z) => z.n));
        return h('div.duv', {}, h('span.num', {}, q.n), h('p.peq', { title: q.enunciado }, (q.enunciado.slice(0, 150) + (q.enunciado.length > 150 ? '…' : ''))), h('label', {}, 'Matéria', sel(q.materia, Object.keys(TAX).map((m) => [m, m]), (v) => { q.materia = v; q.tema = TAX[v][0].tema; q.microtema = TAX[v][0].microtema; pintar(); })), h('label', {}, 'Microtema', sel(q.microtema, opc, (v) => { q.microtema = v; const m = lista.find((z) => z.microtema === v); if (m) q.tema = m.tema; }))); })))];
}

// ---------- Resolver
function pararRelogio() { if (relogio) { relogio.passo(); clearInterval(relogio.id); relogio = null; salvar(); } }
function paginas(p) {
  if (p.formato !== 'CE') return p.questoes.map((q) => [q]);
  const out = []; for (const q of p.questoes) { const u = out[out.length - 1]; if (u && u[0].comando === q.comando && u.length < 6) u.push(q); else out.push([q]); } return out;
}
function telaResolver() {
  const t = D.tentativas.find((x) => x.id === tela.t), p = prova(t.provaId), pgs = paginas(p); t.pos = Math.min(t.pos, pgs.length - 1);
  const qs = pgs[t.pos], ce = p.formato === 'CE', feitas = p.questoes.filter((q) => t.respostas[q.n]).length;
  const vai = (k) => { if (relogio) relogio.passo(); t.pos = Math.max(0, Math.min(pgs.length - 1, k)); salvar(); pintar(); window.scrollTo(0, 0); };
  const marca = (q, v) => { t.respostas[q.n] = t.respostas[q.n] === v ? null : v; salvar(); pintar(); };
  const tempo = h('span.tempo', { 'aria-label': 'Tempo restante' }, hms(t.restante));
  if (!relogio) { let ult = Date.now(), n = 0; relogio = { passo() { const s = Math.min(120, (Date.now() - ult) / 1000); ult = Date.now(); t.restante = Math.max(0, t.restante - s); const at = paginas(p)[t.pos]; for (const q of at) t.tempos[q.n] = (t.tempos[q.n] || 0) + s / at.length; }, id: setInterval(() => { relogio.passo(); const e = document.querySelector('.tempo'); if (e) e.textContent = hms(t.restante); if (++n % 15 === 0) salvar(); if (t.restante <= 0) { entregar(t); avisar('O tempo acabou e a prova foi entregue.'); } }, 1000) }; }
  const entrega = async () => { const b = p.questoes.length - feitas; if (await perguntar('Entregar a prova?', b ? `Você deixou ${plural(b, 'questão', 'questões')} em branco.` : 'Você marcou todas as questões.', 'Entregar')) entregar(t); };
  const revendo = qs.every((q) => t.rever[q.n]);
  const pag = (n) => pgs.findIndex((g) => g.some((q) => q.n === n));
  return [h('header.barraP', {}, h('strong', {}, p.nome), h('span.modo', {}, 'Modo ' + (p.banca === 'Outra' ? 'livre' : p.banca)), h('span', { style: 'color:#c9cddd' }, ce ? 'Itens agrupados por comando' : 'Uma questão por vez'), tempo, h('button.lnk', { id: 'pausar', onclick: () => ir('inicio') }, 'Pausar'), h('button.btn', { id: 'entregar', onclick: entrega }, 'Entregar')),
    h('div.corpo', {}, h('main.larga', {}, h('h2', { style: 'margin-bottom:14px' }, ce ? (qs.length > 1 ? `Itens ${qs[0].n} a ${qs[qs.length - 1].n}` : `Item ${qs[0].n}`) : `Questão ${qs[0].n}`),
      questao(p, qs, t.respostas, marca, { riscadas: t.riscadas, risca: (q, l) => { const r = t.riscadas[q.n] ||= {}; r[l] = !r[l]; if (r[l] && t.respostas[q.n] === l) t.respostas[q.n] = null; salvar(); pintar(); } }),
      h('div.fila', { style: 'margin-top:22px' }, h('button.btn.cl', { disabled: t.pos === 0, onclick: () => vai(t.pos - 1) }, 'Anterior'), h('button.btn', { id: 'proxima', disabled: t.pos === pgs.length - 1, onclick: () => vai(t.pos + 1) }, 'Próxima'), h('button.btn.cl', { class: revendo ? 'on' : '', 'aria-pressed': String(revendo), onclick: () => { qs.forEach((q) => { t.rever[q.n] = !revendo; }); salvar(); pintar(); } }, revendo ? 'Marcada para rever' : 'Rever depois'), h('button.lnk', { onclick: () => window.app.verPdf(p.id, qs[0].pagina).catch((e) => avisar(e.message)) }, 'Ver no PDF'))),
      h('aside.lado', { style: 'position:sticky;top:84px' }, h('h2', { style: 'font-size:20px' }, `${feitas} de ${p.questoes.length} ${p.formato === 'CE' ? 'marcados' : 'marcadas'}`),
        h('div.folha', {}, p.questoes.map((q) => h('button', { class: (t.rever[q.n] ? 'v ' : t.respostas[q.n] ? 'f ' : '') + (qs.includes(q) ? 'aqui' : ''), 'aria-label': `Ir para ${q.n}`, onclick: () => vai(pag(q.n)) }, q.n))),
        h('p.peq', {}, 'Azul: marcada. Amarelo: para rever.'), h('p.peq', { style: 'margin-top:12px;font-weight:600' }, p.regras.errada ? `Acerto vale ${pt(p.regras.certa)} e erro desconta ${pt(p.regras.errada)}. Em branco vale zero.` : 'Erro não desconta: não deixe nada em branco.'), h('p.peq.mut', { style: 'margin-top:8px' }, `Ritmo ideal: ${hms(p.horas * 3600 / p.questoes.length).slice(2)} por ${ce ? 'item' : 'questão'}.`)))];
}
// Desenha uma questão. Com "fb", mostra a correção.
function questao(p, qs, resp, marca, op) {
  const fb = op.fb;
  if (p.formato === 'CE') return h('div', {}, qs[0].comando && comando(qs[0].comando), qs.map((q) => h('div.item', {}, h('p', {}, h('strong', {}, q.n + ' '), q.enunciado), h('div.fila', {}, ['C', 'E'].map((v) => h('button.ce', { class: (resp[q.n] === v ? 'on ' : '') + (fb && fb(q) ? (q.gabarito === v ? 'certa' : resp[q.n] === v ? 'errada' : '') : ''), 'aria-label': `Item ${q.n}: ${v === 'C' ? 'certo' : 'errado'}`, 'aria-pressed': String(resp[q.n] === v), disabled: !!(fb && fb(q)), onclick: () => marca(q, v) }, v))))));
  const q = qs[0], ris = (op.riscadas && op.riscadas[q.n]) || {}, ver = fb && fb(q);
  return h('div', {}, h('div.enun', {}, paras(q.enunciado)), Object.entries(q.alternativas).map(([l, t]) => h('div.alt', { class: [resp[q.n] === l && 'on', ris[l] && 'risc', ver && q.gabarito === l && 'certa', ver && resp[q.n] === l && q.gabarito !== l && q.gabarito !== '*' && 'errada'].filter(Boolean).join(' ') }, h('button', { 'data-l': l, 'aria-pressed': String(resp[q.n] === l), disabled: !!ver, onclick: () => marca(q, l) }, h('b', {}, l), h('span', {}, t)), op.risca && h('button.r', { 'aria-label': (ris[l] ? 'Voltar a alternativa ' : 'Riscar a alternativa ') + l, onclick: () => op.risca(q, l) }, ris[l] ? 'Voltar' : 'Riscar'))));
}
function comando(c) { const l = c.split('\n'), f = l.pop(); const m = f.match(/^(.*[.!?”)])\s+([^.]*julgue[^.]*\.?.*)$/is); if (m) { l.push(m[1]); } return h('div', {}, l.length > 0 && h('div.enun', {}, l.map((p) => h('p', {}, p))), h('div', {}, h('p.cmd', {}, m ? m[2] : f))); }
function entregar(t) { pararRelogio(); t.fim = Date.now(); salvar(); ir('resultado', { t: t.id }); }

// ---------- Resultado
function telaResultado() {
  const t = D.tentativas.find((x) => x.id === tela.t), p = prova(t.provaId), c = corrigir(p, t.respostas), tem = p.questoes.some((q) => q.gabarito);
  const tit = !tem ? 'Falta o gabarito para corrigir' : c.abaixoBloco.length ? `Abaixo do mínimo em ${c.abaixoBloco.join(' e ')}` : c.falta === null ? 'Prova corrigida' : c.falta > 0 ? `${Math.abs(c.falta) === 1 ? 'Faltou' : 'Faltaram'} ${plural(c.falta, 'ponto', 'pontos')} para o corte` : c.falta === 0 ? 'Você atingiu o corte' : `Você passou o corte por ${plural(-c.falta, 'ponto', 'pontos')}`;
  const gr = []; for (const q of p.questoes) { const u = gr[gr.length - 1]; if (u && u.m === q.materia) u.q.push(q); else gr.push({ m: q.materia, q: [q] }); }
  const juntos = []; for (const g of gr) { const j = juntos.find((x) => x.m === g.m); if (j) j.q.push(...g.q); else juntos.push(g); }
  const pc = (x) => Math.max(0, Math.min(100, c.maximo ? x / c.maximo * 100 : 0)) + '%';
  const aberto = tela.q && p.questoes.find((q) => q.n === tela.q);
  return [topo('inicio'), h('div.res', {}, h('section.nota', {}, h('p', { style: 'font-size:18px;font-weight:600' }, p.nome + (p.banca === 'Outra' ? '' : ', ' + p.banca)), h('h1', { id: 'titulo', style: 'margin-top:10px' }, tit),
    tem && [h('p.g', { id: 'nota' }, pt(c.nota)), h('div.reg', {}, h('div', { style: 'width:' + pc(c.nota) }), c.corte !== null && h('i', { style: 'left:' + pc(c.corte) })), h('p', {}, c.corte === null ? `De ${pt(c.maximo)} possíveis. Corte não informado.` : `Corte oficial: ${pt(c.corte)} de ${pt(c.maximo)}`)],
    h('dl', {}, tem && [h('dt', {}, 'Acertos'), h('dd', {}, c.certa), h('dt', {}, 'Erros'), h('dd', {}, c.errada), h('dt', {}, 'Em branco'), h('dd', {}, c.branco)], c.anulada > 0 && [h('dt', {}, 'Anuladas, ponto para todos'), h('dd', {}, c.anulada)], tem && c.sem > 0 && [h('dt', {}, 'Sem gabarito'), h('dd', {}, c.sem)], h('dt', {}, 'Tempo de prova'), h('dd', {}, dur(p.horas * 3600 - t.restante))),
    p.minBloco > 0 && h('dl', {}, Object.entries(c.blocos).map(([b, v]) => [h('dt', {}, `${b} (mínimo ${pt(p.minBloco)})`), h('dd', {}, pt(v))])),
    h('div.fila', {}, h('button.btn.am', { onclick: () => (tem && c.corte !== null ? ir('desempenho') : ir('conferir', { p: structuredClone(p), nova: false, dig: '' })) }, !tem ? 'Colar o gabarito' : c.corte === null ? 'Informar o corte' : 'Ver o que estudar'))),
  h('section.cart', {}, h('h2', {}, 'Seu cartão corrigido'), h('p.mut', { style: 'margin:4px 0 12px' }, 'Azul: acerto. Riscado: erro. Tracejado: em branco. Amarelo: anulada. Clique em um número para rever.'),
    juntos.map((g) => { const v = g.q.filter((q) => !['sem', 'anulada'].includes(situacao(q, t.respostas[q.n]))); return h("div.clin", {}, h("strong", {}, g.m), h('div', {}, g.q.map((q) => h('button.bo', { class: situacao(q, t.respostas[q.n]), 'aria-label': `Rever ${q.n}`, onclick: () => { tela.q = tela.q === q.n ? null : q.n; pintar(); document.getElementById('rev')?.scrollIntoView({ block: 'nearest' }); } }, q.n))), h('span', {}, v.length ? `${v.filter((q) => situacao(q, t.respostas[q.n]) === 'certa').length} de ${v.length}` : '')); }),
    aberto && h('div.lado', { id: 'rev', style: 'margin-top:20px' }, h('div.fila', { style: 'justify-content:space-between' }, h('h2', { style: 'font-size:20px' }, `${p.formato === 'CE' ? 'Item' : 'Questão'} ${aberto.n}`), h('span.mut', {}, aberto.microtema)), h('div', { style: 'margin-top:12px' }, questao(p, [aberto], t.respostas, () => {}, { fb: () => true })), h('p', { style: 'margin-top:12px;font-weight:600' }, aberto.gabarito === '*' ? 'Questão anulada.' : aberto.gabarito ? `Gabarito: ${aberto.gabarito}. Sua resposta: ${t.respostas[aberto.n] || 'em branco'}.` : 'Sem gabarito.'), h('button.lnk', { onclick: () => window.app.verPdf(p.id, aberto.pagina).catch((e) => avisar(e.message)) }, 'Ver no PDF'))))];
}

// ---------- Desempenho
function telaDesempenho() {
  const x = tela; x.b ??= ''; const d = desempenho(D, x.b), bs = [...new Set(D.provas.map((p) => p.banca))], p0 = d.prioridades[0];
  if (!d.total) return [topo('desempenho'), h('div.corpo', {}, h('div', {}, h('h1', {}, 'Seu desempenho aparece aqui'), h('p.vazio', {}, x.b ? 'Você ainda não tem respostas corrigidas desta banca.' : 'Entregue uma prova com gabarito ou responda um treino para ver onde está acertando e errando.'), x.b && h('button.btn', { onclick: () => { x.b = ''; pintar(); } }, 'Ver todas as bancas')))];
  const m = d.materias.find((z) => z.nome === x.m) || d.materias[0], pc = (o) => Math.round(o.certa / o.n * 100);
  return [topo('desempenho'), h('section.faixa', {}, h('h1', {}, p0 ? 'Comece por ' + p0.nome : 'Nenhum erro até agora'), h('p', {}, p0 ? `${p0.materia}: você perdeu ${plural(p0.perdidas, 'questão', 'questões')} de ${p0.n}.${p0.n < 5 ? ' Ainda são poucas questões, então use como um primeiro sinal.' : ''}` : 'Faça mais provas para descobrir o que revisar.'), p0 && h('button.btn', { id: 'pedir', style: 'margin-top:16px', onclick: () => window.app.copiar(pedidoDeQuestoes(D, x.b)).then(() => avisar('Pedido copiado. Cole na conversa com o Claude para receber um pacote destes temas.')).catch((e) => avisar(e.message)) }, 'Copiar pedido de questões inéditas')),
    h('div.corpo', {}, h('div', { style: 'flex:3 1 480px' }, h('div.fila', { style: 'justify-content:space-between;margin-bottom:12px' }, h('h2', {}, 'Acerto por matéria'), bs.length > 1 && chips([['', 'Todas'], ...bs.map((b) => [b, b])], x.b, (v) => { x.b = v; pintar(); }, 'Banca')),
      h('p.mut', { style: 'margin-bottom:10px' }, `${d.certas} certas em ${d.total} questões${d.tempoMedio ? `, ${dur(d.tempoMedio)} por questão em média` : ''}. Primeiro, as matérias em que você perdeu mais.`),
      d.materias.map((o) => h('button.mat', { 'aria-pressed': String(o === m), onclick: () => { x.m = o.nome; pintar(); } }, h('span', {}, o.nome), h('span.bar', {}, h('i', { class: pc(o) < 60 ? 'ruim' : '', style: `width:${pc(o)}%` })), h('span', {}, `${o.certa} de ${o.n}`)))),
    h('div.lado', { style: 'flex:2 1 360px' }, h('h2', {}, m.nome), h('p.mut', { style: 'margin:4px 0 14px' }, `${pc(m)}% de acerto`), m.filhos.map((f) => h('div.tm', {}, h('div.fila', {}, h('span', {}, f.nome), h('span', { style: 'white-space:nowrap' }, `${f.certa} de ${f.n}`)), h('div.bar', {}, h('i', { style: `width:${pc(f)}%` })), h('div.fila', { style: 'font-weight:400' }, h('span.peq.mut', {}, f.tema), h('button.lnk', { style: 'padding:4px', onclick: () => ir('questoes', { f: { ...SEM_FILTRO, banca: x.b, materia: m.nome, micro: f.nome } }) }, 'Treinar'))))))];
}

// ---------- Banco de questões
function telaQuestoes() {
  const f = tela.f ||= { ...SEM_FILTRO }; const ult = new Map(ultimasRespostas(D).map((r) => [r.p.id + '#' + r.q.n, r.s]));
  const todas = D.provas.flatMap((p) => p.questoes.map((q) => ({ p, q, s: ult.get(p.id + '#' + q.n) || 'nova' })));
  const passa = (i, menos) => (menos === 'origem' || !f.origem || (f.origem === 'inedita') === inedita(i.p)) && (menos === 'banca' || !f.banca || i.p.banca === f.banca) && (menos === 'materia' || !f.materia || i.q.materia === f.materia) && (['micro', 'materia'].includes(menos) || !f.micro || i.q.microtema === f.micro) && (!f.estado || (f.estado === 'erradas' ? ['errada', 'branco'].includes(i.s) : i.s === 'nova'));
  const lista = todas.filter((i) => passa(i)); const cont = (campo, menos) => { const m = new Map(); for (const i of todas) if (passa(i, menos)) { const v = campo(i); m.set(v, (m.get(v) || 0) + 1); } return [...m].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')); };
  const muda = (k) => (v) => { f[k] = v; if (k === 'materia') f.micro = ''; tela.qtd = 30; pintar(); }; const corr = lista.filter((i) => i.q.gabarito && i.q.gabarito !== '*');
  const op = (l, t) => [['', t], ...l.map(([v, n]) => [v, `${v === 'Outra' ? 'Outra banca' : v} (${n})`])];
  if (!todas.length) return [topo('questoes'), h('div.corpo', {}, h('div', {}, h('h1', {}, 'Suas questões aparecem aqui'), h('p.vazio', {}, 'Adicione uma prova ou um pacote de questões inéditas para filtrar por banca, matéria e microtema.'), h('button.btn', { onclick: () => ir('inicio') }, 'Adicionar prova')))];
  return [topo('questoes'), h('div.corpo', {}, h('aside.lado.pilha', { style: 'flex:1 1 280px' }, h('h2', {}, 'Filtrar'), D.provas.some(inedita) && h('label.campo', {}, 'Origem', sel(f.origem, [['', 'Todas'], ['prova', 'De provas'], ['inedita', 'Inéditas']], muda('origem'), 'forigem')), h('label.campo', {}, 'Banca', sel(f.banca, op(cont((i) => i.p.banca, 'banca'), 'Todas'), muda('banca'), 'fbanca')), h('label.campo', {}, 'Matéria', sel(f.materia, op(cont((i) => i.q.materia, 'materia'), 'Todas'), muda('materia'), 'fmateria')), h('label.campo', {}, 'Microtema', sel(f.micro, op(cont((i) => i.q.microtema, 'micro'), 'Todos'), muda('micro'), 'fmicro')), h('label.campo', {}, 'Mostrar', sel(f.estado, [['', 'Todas'], ['erradas', 'Só as que errei ou deixei em branco'], ['novas', 'Só as que ainda não fiz']], muda('estado'), 'festado')), h('button.lnk', { onclick: () => { tela.f = null; pintar(); } }, 'Limpar filtros')),
    h('div.larga', {}, h('div.fila', { style: 'justify-content:space-between' }, h('h1', { id: 'total' }, plural(lista.length, 'questão', 'questões')), h('button.btn', { id: 'treinar', disabled: !corr.length, onclick: () => treinar(corr) }, corr.length > 20 ? 'Treinar 20 destas' : 'Treinar estas')), lista.length > corr.length && h('p.mut.peq', { style: 'margin-top:8px' }, `${plural(lista.length - corr.length, 'questão', 'questões')} sem gabarito ou anuladas ficam fora do treino.`),
      lista.slice(0, tela.qtd || 30).map((i) => h('div.linha', {}, h('div.a', {}, h('strong', { style: 'font-size:16px' }, i.q.microtema), inedita(i.p) && selo(), h('br'), h('span.mut.peq', {}, `${i.q.materia}. ${i.p.nome}, ${i.p.banca === 'Outra' ? 'outra banca' : i.p.banca}, ${i.q.n}`), h('p.peq', { style: 'margin-top:6px' }, i.q.enunciado.slice(0, 210) + (i.q.enunciado.length > 210 ? '…' : ''))), h('span', { class: ['errada', 'branco'].includes(i.s) ? 'erro' : 'mut' }, { errada: 'Errou', branco: 'Em branco', certa: 'Acertou', nova: 'Não feita' }[i.s]))),
      lista.length > (tela.qtd || 30) && h('button.btn.cl', { style: 'margin-top:20px', onclick: () => { tela.qtd = (tela.qtd || 30) + 30; pintar(); } }, 'Mostrar mais')))];
}
function treinar(l) { const s = [...l]; for (let k = s.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [s[k], s[j]] = [s[j], s[k]]; } const t = { id: novoId(), itens: s.slice(0, 20).map((i) => ({ p: i.p.id, n: i.q.n })), respostas: {}, inicio: Date.now() }; ir('treino', { tr: t, k: 0, f: tela.f, volta: tela.nome }); }
function telaTreino() {
  const { tr } = tela, i = tr.itens[tela.k], p = prova(i.p), q = p.questoes.find((z) => z.n === i.n), chave = i.p + '#' + i.n, r = tr.respostas[chave], certas = tr.itens.filter((z) => { const a = tr.respostas[z.p + '#' + z.n]; return a && a.r === prova(z.p).questoes.find((w) => w.n === z.n).gabarito; }).length, fim = tela.k === tr.itens.length - 1, sair = () => (tela.volta === 'inicio' ? ir('inicio') : ir('questoes', { f: tela.f }));
  const marca = (_q, v) => { tr.respostas[chave] = { r: v, quando: Date.now() }; if (!D.treinos.includes(tr)) D.treinos.push(tr); salvar(); pintar(); };
  return [h('header.barraP', {}, h('strong', {}, 'Treino'), h('span.modo', {}, p.banca === 'Outra' ? 'Outra banca' : p.banca), h('span', { style: 'color:#c9cddd' }, `${p.nome}, ${p.formato === 'CE' ? 'item' : 'questão'} ${q.n}`), h('span.tempo', {}, `${tela.k + 1} de ${tr.itens.length}`), h('button.btn', { onclick: sair }, 'Encerrar')),
    h('div.corpo', {}, h('main.larga', {}, h('h2', { style: 'margin-bottom:14px' }, q.microtema, inedita(p) && selo()), questao(p, [q], { [q.n]: r && r.r }, marca, { fb: () => !!r }), r && h('p', { id: 'retorno', style: 'margin-top:18px;font-size:20px;font-weight:800' }, r.r === q.gabarito ? 'Certa' : `Errada. O gabarito é ${q.gabarito}.`), r && explica(q), h('div.fila', { style: 'margin-top:18px' }, h('button.btn', { id: 'segue', disabled: !r && !fim, onclick: () => (fim ? sair() : (tela.k++, pintar(), window.scrollTo(0, 0))) }, fim ? 'Concluir' : 'Próxima'), !r && !fim && h('button.btn.cl', { onclick: () => { tela.k++; pintar(); window.scrollTo(0, 0); } }, 'Pular'), !inedita(p) && h('button.lnk', { onclick: () => window.app.verPdf(p.id, q.pagina).catch((e) => avisar(e.message)) }, 'Ver no PDF'))), h('aside.lado', {}, h('h2', { style: 'font-size:20px' }, `${certas} certas em ${Object.keys(tr.respostas).length}`), h('p.mut.peq', { style: 'margin-top:8px' }, 'O treino conta no seu desempenho, mas não muda a nota das provas.')))];
}

// ---------- Arrastar e soltar
let prof = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); prof++; document.body.classList.add('arrasta'); });
addEventListener('dragleave', () => { if (--prof <= 0) { prof = 0; document.body.classList.remove('arrasta'); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); prof = 0; document.body.classList.remove('arrasta'); receber([...e.dataTransfer.files]); });
addEventListener('beforeunload', () => { if (relogio) { relogio.passo(); salvar(); } });
window.app.carregar().then((r) => { D = r.dados; TAX = r.taxonomia; versao = r.versao; pintar(); window.app.pronto?.(); if (D.recuperado) avisar('O arquivo de dados estava danificado. Usei a última cópia boa que encontrei.'); }).catch((e) => avisar('Não consegui abrir seus dados: ' + e.message));
// Só no app do PC: main.js avisa quando a versão nova já está guardada.
window.app.aoAtualizar?.((v) => { if (v.instalador) return avisar(`A versão ${v.versao} precisa de um instalador novo.`); nova = v.versao; if (D && tela.nome === 'inicio') pintar(); });
