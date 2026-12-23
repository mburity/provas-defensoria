const t = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { createHash } = require('node:crypto');
const V = require('../src/versoes.js');
t('compara versões por número, não por texto', () => { a.ok(V.maior('0.10.0', '0.9.9')); a.ok(!V.maior('0.4.0', '0.4.0')); a.ok(!V.maior('0.3.9', '0.4.0')); });
t('estado das versões vai e volta, e aceita arquivo danificado', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'v-')); a.deepEqual(V.lerEstado(d), { versao: null, site: null, tentativas: 0, ruins: [] });
  V.gravarEstado(d, { versao: '1.2.3', site: 'https://x.github.io/y/', tentativas: 2, ruins: ['1.2.2'] }); a.deepEqual(V.lerEstado(d), { versao: '1.2.3', site: 'https://x.github.io/y/', tentativas: 2, ruins: ['1.2.2'] });
  fs.writeFileSync(path.join(d, 'estado.json'), '{"versao":"../x"}'); a.equal(V.lerEstado(d).versao, null); fs.rmSync(d, { recursive: true });
});
t('a atualização publicada em docs/ é a do código atual', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f)), v = JSON.parse(ler('docs/pc/versao.json')), c = JSON.parse(ler('docs/pc/codigo.json'));
  a.equal(v.versao, require('../package.json').version); a.equal(c.versao, v.versao); a.equal(createHash('sha256').update(ler('docs/pc/codigo.json')).digest('hex'), v.sha256);
  for (const f of ['main.js', 'atualizar.js', 'versoes.js', 'tela/app.js', 'tela/index.html']) a.equal(Buffer.from(c.arquivos[f], 'base64').toString(), ler('src/' + f).toString(), 'rode npm run web: ' + f);
});
t('nenhum arquivo do app tem erro de sintaxe', () => {
  const raiz = path.join(__dirname, '..');
  for (const d of ['src', 'src/tela', 'web']) for (const f of fs.readdirSync(path.join(raiz, d))) if (f.endsWith('.js')) require('node:child_process').execFileSync(process.execPath, ['--check', path.join(raiz, d, f)], { stdio: 'pipe' });
});
