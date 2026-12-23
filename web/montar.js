'use strict';
// Gera a versão do navegador em docs/, que o GitHub Pages publica.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), saida = path.join(raiz, 'docs'), de = (...p) => path.join(raiz, ...p), para = (...p) => path.join(saida, ...p);
const { version: versao } = require('../package.json');
// Em uma cópia do repositório, o app precisa buscar atualizações no endereço da cópia.
let dono = null; try { dono = require('child_process').execSync('git remote get-url origin', { cwd: raiz, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().match(/([^/:]+)\/([^/]+?)(?:\.git)?$/); } catch { /* sem git, não dá para conferir */ }
if (dono) { const certo = `https://${dono[1]}.github.io/${dono[2]}/`.toLowerCase(); if (require('../src/site').SITE.toLowerCase() !== certo) throw new Error(`Troque o endereço em src/site.js por ${certo}`); }
const lib = path.dirname(require.resolve('pdfjs-dist/package.json'));
fs.rmSync(saida, { recursive: true, force: true }); fs.mkdirSync(para('pdfjs'), { recursive: true });
for (const f of ['app.js', 'nota.js', 'estilo.css', 'fonte.woff2', 'fonte-LICENCA.txt']) fs.copyFileSync(de('src/tela', f), para(f));
for (const f of ['ponte.js', 'sw.js']) fs.copyFileSync(de('web', f), para(f));
fs.copyFileSync(de('src/icon.png'), para('icon.png'));
for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) fs.copyFileSync(path.join(lib, 'legacy/build', f), para('pdfjs', f));
for (const d of ['cmaps', 'standard_fonts']) fs.cpSync(path.join(lib, d), para('pdfjs', d), { recursive: true });
fs.copyFileSync(path.join(lib, 'LICENSE'), para('pdfjs/LICENSE'));
const modulo = (n) => `(function (module) {\n${fs.readFileSync(de('src', n + '.js'), 'utf8')}\nwindow.Nucleo.${n} = module.exports;\n})({ exports: {} });\n`;
fs.writeFileSync(para('nucleo.js'), `window.Nucleo = { versao: '${versao}' };\n` + modulo('leitor') + modulo('classificador'));
const csp = "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self'; manifest-src 'self'";
const html = fs.readFileSync(de('src/tela/index.html'), 'utf8')
  .replace(/(http-equiv="Content-Security-Policy" content=")[^"]*/, `$1${csp}`)
  .replace('<link rel="stylesheet"', '<meta name="viewport" content="width=device-width"><link rel="icon" href="icon.png"><link rel="manifest" href="manifest.json"><link rel="stylesheet"')
  .replace('<script src="nota.js">', '<script src="nucleo.js"></script><script src="ponte.js"></script><script src="nota.js">');
if (!html.includes(csp) || !html.includes('ponte.js') || !html.includes('manifest.json')) throw new Error('index.html mudou: ajuste web/montar.js');
fs.writeFileSync(para('index.html'), html);
fs.writeFileSync(para('manifest.json'), JSON.stringify({ name: 'Provas da Defensoria', short_name: 'Provas', lang: 'pt-BR', start_url: './', display: 'standalone', background_color: '#ffffff', theme_color: '#1f35d1', icons: [{ src: 'icon.png', sizes: '512x512', type: 'image/png' }] }, null, 2));
fs.writeFileSync(para('.nojekyll'), '');

// Código que o app do PC baixa para se atualizar sem instalador (src/atualizar.js). Fica em base64 para ir tudo em um arquivo só.
const { BASE } = require('../src/base');
const arquivos = {};
for (const f of fs.readdirSync(de('src'), { recursive: true }).map((x) => x.replaceAll('\\', '/')).sort()) if (fs.statSync(de('src', f)).isFile() && f !== 'inicio.js') arquivos[f] = fs.readFileSync(de('src', f)).toString('base64');
const codigo = JSON.stringify({ versao, arquivos });
fs.mkdirSync(para('pc'));
fs.writeFileSync(para('pc/codigo.json'), codigo);
fs.writeFileSync(para('pc/versao.json'), JSON.stringify({ versao, base: BASE, sha256: require('crypto').createHash('sha256').update(codigo).digest('hex') }));
