'use strict';
// Pasta das versões baixadas, usada por inicio.js (que escolhe) e por atualizar.js (que baixa).
const fs = require('fs'), path = require('path');
const VERSAO = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const maior = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] > y[k]; return false; };
function lerEstado(pasta) {
  try { const e = JSON.parse(fs.readFileSync(path.join(pasta, 'estado.json'), 'utf8')); return { versao: VERSAO.test(e.versao) ? e.versao : null, site: typeof e.site === 'string' ? e.site : null, tentativas: Number(e.tentativas) || 0, ruins: Array.isArray(e.ruins) ? e.ruins : [] }; } catch { return { versao: null, site: null, tentativas: 0, ruins: [] }; }
}
function gravarEstado(pasta, e) {
  fs.mkdirSync(pasta, { recursive: true });
  const f = path.join(pasta, 'estado.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(e)); fs.renameSync(f + '.tmp', f);
}
module.exports = { VERSAO, maior, lerEstado, gravarEstado };
