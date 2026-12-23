'use strict';
// Uso: node pasta/montar.js <pasta do Electron já montada> <destino> [arquivos extras...]
// Gera uma pasta que funciona sem instalar, com o código aberto para editar.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const raiz = path.join(__dirname, '..'), [motor = path.join(raiz, 'dist-win/win-unpacked'), destino = path.join(raiz, 'dist-pasta/Provas da Defensoria'), ...extras] = process.argv.slice(2);
const de = (...p) => path.join(raiz, ...p), para = (...p) => path.join(destino, ...p);
fs.rmSync(destino, { recursive: true, force: true }); fs.mkdirSync(destino, { recursive: true });
fs.cpSync(motor, para('programa'), { recursive: true });
const res = para('programa/resources'), tmp = para('tmp');
execFileSync('npx', ['asar', 'extract', path.join(res, 'app.asar'), tmp], { cwd: raiz });
fs.rmSync(path.join(res, 'app.asar'));
fs.mkdirSync(path.join(res, 'app')); fs.renameSync(path.join(tmp, 'node_modules'), path.join(res, 'app/node_modules')); fs.rmSync(tmp, { recursive: true });
fs.copyFileSync(de('pasta/arranque.js'), path.join(res, 'app/arranque.js'));
const { productName } = require('../package.json');
fs.writeFileSync(path.join(res, 'app/package.json'), JSON.stringify({ name: 'provas-defensoria', productName, version: '1.0.0', main: 'arranque.js' }, null, 2));

const SO_DO_INSTALADOR = ['inicio.js', 'atualizar.js', 'versoes.js', 'base.js', 'site.js'];
fs.cpSync(de('src'), para('app/src'), { recursive: true, filter: (f) => !SO_DO_INSTALADOR.includes(path.basename(f)) });
fs.cpSync(de('pacotes'), para('app/pacotes'), { recursive: true });
fs.mkdirSync(para('app/test'));
fs.copyFileSync(de('test/nota.test.js'), para('app/test/nota.test.js'));
for (const f of ['tudo.js', 'app.test.js']) fs.copyFileSync(de('pasta', f), para('app/test', f));
fs.writeFileSync(para('app/package.json'), JSON.stringify({ name: 'provas-defensoria', version: '1.0.0', private: true }, null, 2) + '\n');
fs.cpSync(de('pasta/modelo'), destino, { recursive: true });
fs.writeFileSync(para('LEIA-ME.txt'), '\ufeff' + fs.readFileSync(de('pasta/modelo/LEIA-ME.txt'), 'utf8').replace(/\r?\n/g, '\r\n'));
for (const f of extras) fs.copyFileSync(f, para(path.basename(f)));
execFileSync('makensis', ['-V2', '-DSAIDA=' + path.resolve(para('Abrir Provas da Defensoria.exe')), de('pasta/lancador.nsi')], { stdio: 'inherit' });
