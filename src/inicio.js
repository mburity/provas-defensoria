'use strict';
// Porta de entrada, a única parte que só muda com um instalador novo.
// Abre a versão mais nova que já foi baixada. Se ela não chegar a abrir 3 vezes seguidas, volta para a que veio no instalador.
const { app } = require('electron');
const fs = require('fs'), path = require('path');
const { maior, lerEstado, gravarEstado } = require('./versoes');
const { BASE } = require('./base');
const { SITE } = require('./site');

if (process.env.PROVAS_DADOS) app.setPath('userData', process.env.PROVAS_DADOS);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const pasta = path.join(app.getPath('userData'), 'codigo'), estado = lerEstado(pasta), instalada = app.getVersion();
  const gravar = () => { try { gravarEstado(pasta, estado); } catch { /* sem disco, segue com o que tem */ } };
  const descartar = () => { estado.ruins = [...estado.ruins, estado.versao].slice(-10); estado.versao = null; estado.tentativas = 0; gravar(); };
  // Instalador de outra cópia do app: o que foi baixado da cópia anterior não vale mais.
  if (estado.site !== SITE) { estado.versao = null; estado.tentativas = 0; estado.ruins = []; estado.site = SITE; gravar(); }
  if (estado.versao && (!maior(estado.versao, instalada) || !fs.existsSync(path.join(pasta, estado.versao, 'main.js')))) { estado.versao = null; estado.tentativas = 0; gravar(); }
  if (estado.versao && estado.tentativas >= 3) descartar();
  const baixada = estado.versao;
  if (baixada) { estado.tentativas++; gravar(); }
  globalThis.Provas = {
    base: BASE, instalada, versao: baixada || instalada, pasta,
    pdfjs: path.dirname(require.resolve('pdfjs-dist/package.json')),
    deuCerto() { if (baixada) { const e = lerEstado(pasta); if (e.versao === baixada) gravarEstado(pasta, { ...e, tentativas: 0 }); } },
  };
  try { require(baixada ? path.join(pasta, baixada, 'main.js') : './main'); }
  catch (e) { if (!baixada) throw e; descartar(); app.relaunch(); app.exit(0); }
}
