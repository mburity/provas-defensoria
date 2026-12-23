'use strict';
// Correção e métricas. Funções puras, usadas pela tela e pelos testes.
(function (alvo) {
  const arred = (x) => Math.round(x * 100) / 100;
  function situacao(q, r) { if (!q.gabarito) return 'sem'; if (q.gabarito === '*') return 'anulada'; if (!r) return 'branco'; return r === q.gabarito ? 'certa' : 'errada'; }
  // Questão anulada vale ponto para todos.
  function corrigir(prova, respostas) {
    const t = { certa: 0, errada: 0, branco: 0, anulada: 0, sem: 0 }, blocos = {}; let nota = 0, maximo = 0;
    for (const q of prova.questoes) {
      const s = situacao(q, respostas[q.n]); t[s]++;
      if (s === 'sem') continue;
      const p = s === 'certa' || s === 'anulada' ? prova.regras.certa : s === 'errada' ? -prova.regras.errada : 0;
      nota += p; maximo += prova.regras.certa;
      if (q.bloco) blocos[q.bloco] = arred((blocos[q.bloco] || 0) + p);
    }
    nota = arred(nota); maximo = arred(maximo);
    const corte = typeof prova.corte === 'number' ? prova.corte : null;
    const abaixoBloco = prova.minBloco ? Object.entries(blocos).filter(([, v]) => v < prova.minBloco).map(([b]) => b) : [];
    return { ...t, nota, maximo, blocos, corte, abaixoBloco, falta: corte === null ? null : arred(corte - nota) };
  }
  // Vale a resposta mais recente de cada questão, para refazer uma prova não contar em dobro.
  function ultimasRespostas(dados, banca) {
    const mapa = new Map(), provas = new Map(dados.provas.map((p) => [p.id, p]));
    const por = (p, q, r, quando, seg) => { if (!p || !q || (banca && p.banca !== banca)) return; const s = situacao(q, r); if (s === 'sem' || s === 'anulada') return; const k = p.id + '#' + q.n, v = mapa.get(k); if (!v || v.quando <= quando) mapa.set(k, { p, q, s, quando, seg: seg || (v ? v.seg : 0) }); };
    for (const t of dados.tentativas) if (t.fim) { const p = provas.get(t.provaId); if (p) for (const q of p.questoes) por(p, q, t.respostas[q.n], t.fim, t.tempos[q.n]); }
    for (const t of dados.treinos) for (const i of t.itens) { const p = provas.get(i.p), r = t.respostas[i.p + '#' + i.n]; if (p && r) por(p, p.questoes.find((q) => q.n === i.n), r.r, r.quando, 0); }
    return [...mapa.values()];
  }
  function desempenho(dados, banca) {
    const l = ultimasRespostas(dados, banca), mats = new Map(), novo = (nome) => ({ nome, n: 0, certa: 0, perdidas: 0, filhos: new Map() });
    const soma = (o, s) => { o.n++; if (s === 'certa') o.certa++; else o.perdidas++; };
    let seg = 0, comTempo = 0;
    for (const { q, s, seg: x } of l) {
      if (!mats.has(q.materia)) mats.set(q.materia, novo(q.materia));
      const m = mats.get(q.materia); soma(m, s);
      const k = q.tema + '#' + q.microtema; if (!m.filhos.has(k)) m.filhos.set(k, { ...novo(q.microtema), tema: q.tema, materia: q.materia });
      soma(m.filhos.get(k), s);
      if (x) { seg += x; comTempo++; }
    }
    const ordem = (a, b) => b.perdidas - a.perdidas || a.certa / a.n - b.certa / b.n || a.nome.localeCompare(b.nome);
    const materias = [...mats.values()].map((m) => ({ ...m, filhos: [...m.filhos.values()].sort(ordem) })).sort(ordem);
    const micro = materias.flatMap((m) => m.filhos).filter((x) => x.perdidas).sort(ordem);
    return { total: l.length, certas: l.filter((x) => x.s === 'certa').length, materias, prioridades: micro.slice(0, 5), tempoMedio: comTempo ? seg / comTempo : null };
  }
  // Aceita "1-A 2-C", "1 A, 2 C" ou só as letras em sequência.
  function lerGabaritoDigitado(texto, total) {
    const t = texto.toUpperCase().replace(/ANULADA|NULA/g, '*'), out = {};
    const pares = [...t.matchAll(/(\d{1,3})\s*[-–.:)=]?\s*([A-E*X])(?![A-Z])/g)];
    if (pares.length) for (const m of pares) { if (+m[1] >= 1 && +m[1] <= total) out[+m[1]] = m[2] === 'X' ? '*' : m[2]; }
    else [...t.replace(/[^A-E*X]/g, '')].slice(0, total).forEach((c, k) => { out[k + 1] = c === 'X' ? '*' : c; });
    return out;
  }
  // Pacote de questões inéditas: confere tudo antes de entrar no banco e devolve no mesmo formato das provas.
  function lerPacote(texto, taxonomia) {
    let d; try { d = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch { throw new Error('Não consegui ler o pacote. O arquivo pode estar incompleto.'); }
    if (!d || d.tipo !== 'questoes-ineditas' || !Array.isArray(d.questoes)) throw new Error('Este arquivo não é um pacote de questões inéditas.');
    if (d.versao !== 1) throw new Error('Este pacote precisa de uma versão mais nova do app.');
    const ce = d.formato === 'CE', txt = (v) => typeof v === 'string' && v.trim().length > 0;
    if (!ce && d.formato !== 'ME') throw new Error('O pacote não diz se as questões são de múltipla escolha ou de certo ou errado.');
    if (!/^[a-z0-9-]{4,40}$/.test(d.id) || !txt(d.nome) || !['FCC', 'Cebraspe', 'FGV', 'VUNESP', 'Outra'].includes(d.banca) || !d.questoes.length || d.questoes.length > 500) throw new Error('O pacote está incompleto.');
    const questoes = d.questoes.map((q, k) => {
      const n = k + 1, falha = (m) => { throw new Error(`Questão ${n} do pacote: ${m}.`); };
      if (!q || !txt(q.enunciado)) falha('falta o enunciado');
      const t = (Object.hasOwn(taxonomia, q.materia) ? taxonomia[q.materia] : []).find((m) => m.microtema === q.microtema);
      if (!t) falha('matéria ou microtema desconhecido');
      const alternativas = {};
      if (!ce) for (const l of 'ABCDE') if (txt(q.alternativas?.[l])) alternativas[l] = q.alternativas[l].trim();
      if (ce ? !['C', 'E'].includes(q.gabarito) : !Object.hasOwn(alternativas, q.gabarito) || Object.keys(alternativas).length < 4) falha('alternativas ou gabarito inválidos');
      return { n, bloco: null, materia: q.materia, tema: t.tema, microtema: t.microtema, duvida: false, enunciado: q.enunciado.trim(), comando: ce && txt(q.comando) ? q.comando.trim() : null, alternativas, gabarito: q.gabarito, comentario: txt(q.comentario) ? q.comentario.trim() : '', fonte: txt(q.fonte) ? q.fonte.trim() : '', pagina: null };
    });
    return { id: d.id, nome: d.nome.trim(), banca: d.banca, formato: d.formato, horas: null, regras: { certa: 1, errada: 0 }, corte: null, minBloco: null, questoes, criada: Date.now(), origem: 'inedita' };
  }
  // Provas já conferidas, com gabarito, microtemas e PDF. Entram ao lado das que já existem.
  function lerProvas(texto, taxonomia) {
    let d; try { d = JSON.parse(texto.replace(/^\uFEFF/, '')); } catch { return null; }
    if (!d || d.tipo !== 'provas-prontas') return null;
    if (d.versao !== 1) throw new Error('Este arquivo precisa de uma versão mais nova do app.');
    const txt = (v) => typeof v === 'string' && v.trim().length > 0, num = (v) => typeof v === 'number' && v >= 0;
    if (!Array.isArray(d.provas) || !d.provas.length) throw new Error('O arquivo não tem nenhuma prova.');
    return d.provas.map((p) => {
      const falha = (m) => { throw new Error(`${txt(p?.nome) ? p.nome : 'Prova sem nome'}: ${m}.`); };
      if (!p || !/^[a-z0-9-]{4,40}$/.test(p.id) || !txt(p.nome) || !['FCC', 'Cebraspe', 'FGV', 'VUNESP', 'Outra'].includes(p.banca) || !['CE', 'ME'].includes(p.formato) || !(p.horas > 0) || !num(p.regras?.certa) || !num(p.regras?.errada) || !Array.isArray(p.questoes) || !p.questoes.length) falha('dados incompletos');
      const questoes = p.questoes.map((q, k) => {
        const t = (Object.hasOwn(taxonomia, q.materia) ? taxonomia[q.materia] : []).find((m) => m.microtema === q.microtema);
        if (q.n !== k + 1 || !txt(q.enunciado) || !t) falha(`questão ${k + 1} com defeito`);
        if (!(p.formato === 'CE' ? /^[CE*]$/ : /^[A-E*]$/).test(q.gabarito) || (p.formato === 'ME' && q.gabarito !== '*' && !txt(q.alternativas?.[q.gabarito]))) falha(`gabarito da questão ${k + 1} inválido`);
        return { ...q, tema: t.tema, duvida: false };
      });
      return { prova: { id: p.id, nome: p.nome.trim(), banca: p.banca, formato: p.formato, horas: p.horas, regras: { certa: p.regras.certa, errada: p.regras.errada }, corte: num(p.corte) ? p.corte : null, minBloco: null, questoes, criada: Date.now(), origem: 'prova' }, pdf: txt(p.pdf) ? p.pdf : null };
    });
  }
  // Texto que a pessoa cola na conversa para pedir questões dos temas em que mais perde.
  function pedidoDeQuestoes(dados, banca) {
    const p = desempenho(dados, banca).prioridades;
    if (!p.length) return null;
    return `Crie um pacote de questões inéditas${banca && banca !== 'Outra' ? ` no estilo ${banca}` : ''} para o app, destes microtemas:\n` + p.map((x) => `- ${x.materia}: ${x.nome} (acertei ${x.certa} de ${x.n})`).join('\n');
  }
  // Cópia de segurança: serve também para levar os dados do Chrome para o Windows e vice-versa.
  const fazerCopia = (d) => JSON.stringify({ tipo: 'copia-provas', versao: 1, feita: Date.now(), dados: { provas: d.provas, tentativas: d.tentativas, treinos: d.treinos } });
  function lerCopia(texto) {
    let c; try { c = JSON.parse(texto); } catch { return null; }
    if (!c || c.tipo !== 'copia-provas') return null;
    const d = c.dados, ids = new Set(Array.isArray(d?.provas) ? d.provas.map((p) => p?.id) : []);
    const ok = c.versao === 1 && [d?.provas, d?.tentativas, d?.treinos].every(Array.isArray) && d.provas.every((p) => p && /^[a-z0-9-]{4,40}$/.test(p.id) && p.regras && Array.isArray(p.questoes)) && d.tentativas.every((t) => t && ids.has(t.provaId) && t.respostas) && d.treinos.every((t) => t && t.respostas && Array.isArray(t.itens) && t.itens.every((i) => ids.has(i.p)));
    if (!ok) throw new Error('A cópia está incompleta ou é de outra versão do app.');
    return { v: 1, provas: d.provas, tentativas: d.tentativas, treinos: d.treinos };
  }
  Object.assign(alvo, { fazerCopia, lerCopia, lerPacote, lerProvas, pedidoDeQuestoes, corrigir, situacao, desempenho, ultimasRespostas, lerGabaritoDigitado });
})(typeof module === 'object' && module.exports ? module.exports : (window.Nota = {}));
