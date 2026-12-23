const { contextBridge, ipcRenderer } = require('electron');
const chamar = (n) => async (...a) => { const r = await ipcRenderer.invoke(n, ...a); if (!r.ok) throw new Error(r.erro); return r.valor; };
contextBridge.exposeInMainWorld('app', {
  carregar: chamar('carregar'), ler: chamar('ler'), guardarPdf: chamar('guardarPdf'), apagarPdf: chamar('apagarPdf'), verPdf: chamar('verPdf'), copiar: chamar('copiar'),
  salvar: (d) => { const e = ipcRenderer.sendSync('salvar', d); if (e) throw new Error(e); },
});
