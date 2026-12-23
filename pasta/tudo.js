'use strict';
// Roda todos os testes desta pasta e escreve o resultado em resultado.txt.
const fs = require('fs'), path = require('path'), { run } = require('node:test');
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).map((f) => path.join(__dirname, f)), linhas = []; let certos = 0, erros = 0;
run({ files, isolation: 'none' })
  .on('test:pass', (t) => { certos++; linhas.push('ok      ' + t.name); })
  .on('test:fail', (t) => { erros++; linhas.push('FALHOU  ' + t.name + '\n        ' + (t.details.error.cause?.stack || t.details.error.message)); })
  .on('end', () => { linhas.push(`${certos} certos, ${erros} com falha`); const t = linhas.join('\r\n') + '\r\n'; fs.writeFileSync(path.join(__dirname, 'resultado.txt'), t); process.stdout.write(t); process.exitCode = erros || !certos ? 1 : 0; })
  .resume();
