'use strict';
// Faz no navegador o que main.js e preload.js fazem no Windows. Nada sai do computador: os dados ficam no IndexedDB.
(() => {
  const { lerArquivos } = window.Nucleo.leitor, { classificarTodas, TAXONOMIA } = window.Nucleo.classificador;
  let banco, fila = Promise.resolve(), pendente = null;
  const abrir = () => banco ||= new Promise((ok, erro) => {
    const r = indexedDB.open('provas-defensoria', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('dados'); r.result.createObjectStore('pdfs'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => erro(new Error('O navegador não liberou espaço para guardar os dados. Janelas anônimas podem causar isso.'));
  });
  const usar = async (loja, modo, fn) => { const b = await abrir(); return new Promise((ok, erro) => { const t = b.transaction(loja, modo), r = fn(t.objectStore(loja)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => erro(t.error || new Error('Falha ao gravar.')); }); };
  // Duas abas gravariam uma por cima da outra, então só uma fica ativa.
  const unicaAba = () => new Promise((ok) => { if (!navigator.locks) return ok(true); navigator.locks.request('provas-defensoria', { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; }); });
  async function pdfjs() {
    if (window.pdfjsWeb) return;
    const base = new URL('pdfjs', document.baseURI).href, lib = await import(base + '/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = base + '/pdf.worker.min.mjs';
    window.pdfjsWeb = { lib, base };
  }
  window.app = {
    web: true,
    async carregar() {
      if (!await unicaAba()) throw new Error('o app já está aberto em outra aba. Feche a outra e recarregue esta.');
      navigator.storage?.persist?.().catch(() => {});
      const d = await usar('dados', 'readonly', (s) => s.get('tudo'));
      return { dados: d || { v: 1, provas: [], tentativas: [], treinos: [], recuperado: false }, taxonomia: TAXONOMIA, versao: window.Nucleo.versao };
    },
    salvar(d) {
      const novo = !pendente; pendente = structuredClone({ v: 1, provas: d.provas, tentativas: d.tentativas, treinos: d.treinos });
      if (novo) fila = fila.then(() => { const x = pendente; pendente = null; return usar('dados', 'readwrite', (s) => s.put(x, 'tudo')); }).catch((e) => avisar('Não consegui salvar: ' + e.message));
    },
    async ler(arquivos) {
      if (arquivos.length > 6) throw new Error('Solte de 1 a 6 arquivos PDF por vez.');
      await pdfjs();
      const r = await lerArquivos(arquivos), c = classificarTodas(r.questoes);
      r.questoes.forEach((q, k) => Object.assign(q, { tituloMateria: q.materia || null }, c[k]));
      return r;
    },
    guardarPdf: (id, bytes) => usar('pdfs', 'readwrite', (s) => s.put(new Blob([bytes], { type: 'application/pdf' }), id)),
    apagarPdf: (id) => usar('pdfs', 'readwrite', (s) => s.delete(id)),
    async verPdf(id, pagina) {
      const b = await usar('pdfs', 'readonly', (s) => s.get(id)); if (!b) throw new Error('O PDF desta prova não está mais guardado.');
      const u = URL.createObjectURL(b); if (!window.open(u + '#page=' + (Number(pagina) || 1))) throw new Error('O navegador bloqueou a janela do PDF. Permita pop-ups para este endereço.');
      setTimeout(() => URL.revokeObjectURL(u), 600000);
    },
    copiar: (t) => navigator.clipboard.writeText(t),
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
