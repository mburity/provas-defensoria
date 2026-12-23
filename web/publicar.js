'use strict';
// npm run publicar -- "o que mudou"      publica o que está em src/ e web/ para todos que usam o app
// npm run voltar -- 0.4.1                publica de novo o código daquela versão, com um número maior
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), PARTES = ['src', 'web', 'test', 'pacotes', 'build'];
const git = (...a) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const node = (...a) => execFileSync(process.execPath, a, { cwd: raiz, stdio: ['ignore', 'ignore', 'inherit'] });
const parar = (m) => { console.error('Não publiquei. ' + m); process.exit(1); };
const [acao, ...resto] = process.argv.slice(2), texto = resto.join(' ').trim();
const voltar = acao === 'voltar';
if (!['publicar', 'voltar'].includes(acao) || !texto) parar(voltar ? 'Diga a versão: npm run voltar -- 0.4.1' : 'Diga o que mudou: npm run publicar -- "o que mudou"');
if (git('branch', '--show-current') !== 'main') parar('Mude para o ramo main.');

// docs/ é gerado: descarta o que houver ali e traz antes o que a outra pessoa publicou.
git('checkout', '--', 'docs'); git('clean', '-fdq', 'docs');
if (voltar && git('status', '--porcelain')) parar('Há mudanças não publicadas nesta pasta.');
try { git('pull', '--rebase', '--autostash', '-q', 'origin', 'main'); } catch { parar('Não consegui juntar com a versão do GitHub.'); }
if (git('ls-files', '--unmerged')) parar('A mesma parte foi mudada por duas pessoas. Resolva os conflitos e publique de novo.');

if (voltar) {
  const c = git('log', '--format=%H', '--', 'package.json').split('\n').find((h) => JSON.parse(git('show', h + ':package.json')).version === texto);
  if (!c) parar(`Não achei a versão ${texto}.`);
  const havia = PARTES.filter((p) => git('ls-tree', '--name-only', c, p));
  git('rm', '-rq', '--', ...PARTES); git('checkout', c, '--', ...havia);
  // Este arquivo e o gerador ficam os de hoje, para continuar dando para publicar.
  git('checkout', 'HEAD', '--', 'web/publicar.js', 'web/montar.js', 'src/site.js', 'test/versoes.test.js');
}
for (const f of ['package.json', 'package-lock.json']) {
  const a = path.join(raiz, f), j = JSON.parse(fs.readFileSync(a, 'utf8')), [x, y, z] = j.version.split('.').map(Number);
  j.version = `${x}.${y}.${z + 1}`; if (j.packages) j.packages[''].version = j.version;
  fs.writeFileSync(a, JSON.stringify(j, null, 2) + '\n');
}
const { version } = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
const desfazer = () => git('checkout', '--', 'package.json', 'package-lock.json');
try { node('web/montar.js'); node('--test', '--test-reporter=dot'); } catch { desfazer(); parar('Os testes falharam. Rode npm run web e npm test para ver.'); }
git('add', '-A'); git('commit', '-qm', `${voltar ? 'Volta ao código da ' : ''}${texto} (${version})`); git('push', '-q', 'origin', 'main');
console.log(`Versão ${version} publicada. O site muda em alguns minutos, e o app do Windows se atualiza na próxima vez que abrir.`);
