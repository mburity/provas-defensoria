'use strict';
// Procura uma versão nova no site do app, confere e guarda para a próxima abertura. Sem internet, nada muda.
const { net } = require('electron');
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const { SITE: PUBLICADO } = require('./site');
const { VERSAO, maior, lerEstado, gravarEstado } = require('./versoes');

const local = process.env.PROVAS_SITE; // só para testes, e só neste computador
const SITE = local && /^http:\/\/127\.0\.0\.1:\d+\//.test(local) ? local : PUBLICADO;
const NOME = /^(?!.*\.\.)[a-zA-Z0-9][\w.-]*(\/[a-zA-Z0-9][\w.-]*)*$/;

async function baixar(arquivo) {
  const r = await net.fetch(SITE + arquivo, { cache: 'no-cache', signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('Resposta ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

async function procurar() {
  const { base, versao: atual, pasta } = globalThis.Provas;
  const v = JSON.parse(await baixar('pc/versao.json'));
  const estado = lerEstado(pasta);
  if (!VERSAO.test(v.versao) || !maior(v.versao, atual) || estado.ruins.includes(v.versao)) return null;
  if (!(v.base <= base)) return { versao: v.versao, instalador: true };
  if (estado.versao === v.versao && fs.existsSync(path.join(pasta, v.versao, 'main.js'))) return { versao: v.versao };

  const bytes = await baixar('pc/codigo.json');
  if (createHash('sha256').update(bytes).digest('hex') !== v.sha256) throw new Error('Arquivo diferente do anunciado.');
  const { versao, arquivos } = JSON.parse(bytes);
  if (versao !== v.versao || !arquivos['main.js'] || !Object.keys(arquivos).every((n) => NOME.test(n))) throw new Error('Atualização incompleta.');
  const destino = path.join(pasta, versao), tmp = destino + '.tmp';
  for (const d of [tmp, destino]) fs.rmSync(d, { recursive: true, force: true });
  for (const [n, b64] of Object.entries(arquivos)) { const f = path.join(tmp, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); }
  fs.renameSync(tmp, destino);
  gravarEstado(pasta, { ...estado, versao, tentativas: 0 });
  // Guarda só a versão em uso e a nova.
  for (const d of fs.readdirSync(pasta)) if (VERSAO.test(d) && d !== versao && d !== atual) fs.rmSync(path.join(pasta, d), { recursive: true, force: true });
  return { versao };
}
module.exports = { procurar };
