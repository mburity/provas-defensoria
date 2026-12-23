const t = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const raiz = path.join(__dirname, '..', '..'), src = path.join(raiz, 'app', 'src');
t('nenhum arquivo do app tem erro de sintaxe', () => { for (const f of fs.readdirSync(src, { recursive: true }).map(String)) if (f.endsWith('.js')) new vm.Script(`(function(){${fs.readFileSync(path.join(src, f), 'utf8')}\n})`, { filename: f }); });
const pacote = path.join(raiz, '5-provas-de-teste.json');
t('lê o PDF de uma prova da FGV e uma do Cebraspe', { skip: !fs.existsSync(pacote) }, async () => {
  globalThis.Provas = { pdfjs: path.join(raiz, 'programa', 'resources', 'app', 'node_modules', 'pdfjs-dist') };
  const { lerArquivos } = require(path.join(src, 'leitor.js')), { provas } = JSON.parse(fs.readFileSync(pacote, 'utf8'));
  for (const id of ['dpe-rj-2026-fgv', 'dpe-se-2021-cebraspe']) { const p = provas.find((x) => x.id === id), r = await lerArquivos([{ nome: 'prova.pdf', bytes: new Uint8Array(Buffer.from(p.pdf, 'base64')) }]); a.equal(r.questoes.length, p.questoes.length); a.equal(r.banca, p.banca); }
});
