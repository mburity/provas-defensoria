'use strict';
// Abre o código editável de app/src. Fica em programa/, fora do que se edita, para sempre conseguir abrir.
// Guarda em copias/ cada versão que funcionou e oferece voltar para a última quando uma mudança impede o app de abrir.
const { app, dialog, shell } = require('electron');
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');

const raiz = path.resolve(process.resourcesPath, '..', '..'), codigo = path.join(raiz, 'app', 'src'), copias = path.join(raiz, 'copias');
const arqEstado = path.join(copias, 'estado.json'), LANCADOR = 'Abrir Provas da Defensoria.exe', GUARDAR = 10;
if (process.env.PROVAS_DADOS) app.setPath('userData', process.env.PROVAS_DADOS);
if (!app.requestSingleInstanceLock()) app.quit(); else app.whenReady().then(comecar);

const tentar = (fn) => { try { return fn(); } catch { return undefined; } };
const agora = () => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}h${z(d.getMinutes())}m${z(d.getSeconds())}`; };
const nomes = (dir) => (tentar(() => fs.readdirSync(dir)) || []).filter((n) => /^\d{4}-/.test(n)).sort();
function podar(dir, fica) { for (const n of nomes(dir).slice(0, -GUARDAR)) if (n !== fica) tentar(() => fs.rmSync(path.join(dir, n), { recursive: true, force: true })); }
function resumo(dir) {
  const h = createHash('sha256');
  for (const f of fs.readdirSync(dir, { recursive: true }).map(String).sort()) { const a = path.join(dir, f); if (fs.statSync(a).isFile()) h.update(f.replaceAll('\\', '/')).update('\0').update(fs.readFileSync(a)); }
  return h.digest('hex');
}

function comecar() {
  const estado = tentar(() => JSON.parse(fs.readFileSync(arqEstado, 'utf8'))) || {};
  const gravar = () => tentar(() => { fs.mkdirSync(copias, { recursive: true }); fs.writeFileSync(arqEstado, JSON.stringify(estado, null, 2)); });
  const hash = tentar(() => resumo(codigo)) || 'sem código', mudou = hash !== estado.hashBom;
  const boa = estado.boa && fs.existsSync(path.join(copias, estado.boa, 'src', 'main.js')) ? path.join(copias, estado.boa, 'src') : null;
  let abriu = false;

  function oferecerVolta(erro) {
    const detalhe = erro ? `\n\nPara o Claude: ${String(erro.stack || erro).slice(0, 600)}` : '';
    if (!boa || !mudou) { dialog.showMessageBoxSync({ type: 'error', title: 'Provas da Defensoria', message: 'O app não conseguiu abrir.', detail: 'Peça ao Claude para verificar.' + detalhe, buttons: ['Fechar'] }); return app.exit(1); }
    const r = dialog.showMessageBoxSync({ type: 'warning', title: 'Provas da Defensoria', message: 'A última mudança impediu o app de abrir.', detail: 'Suas provas e respostas estão guardadas. Voltar para a última versão que funcionou? A mudança com erro fica na pasta "copias".' + detalhe, buttons: ['Voltar', 'Fechar'], defaultId: 0, cancelId: 1 });
    if (r !== 0) return app.exit(1);
    fs.cpSync(codigo, path.join(copias, 'com-erro ' + agora(), 'src'), { recursive: true });
    fs.rmSync(codigo, { recursive: true, force: true }); fs.cpSync(boa, codigo, { recursive: true });
    estado.abrindo = null; gravar(); app.relaunch(); app.exit(0);
  }

  if (mudou && estado.abrindo === hash) return oferecerVolta();
  estado.abrindo = hash; gravar();
  if (mudou) { // código novo: guarda antes uma cópia das provas e respostas
    const dados = app.getPath('userData'), antes = path.join(dados, 'copias-dos-dados');
    tentar(() => { if (fs.existsSync(path.join(dados, 'dados.json'))) { fs.mkdirSync(antes, { recursive: true }); fs.copyFileSync(path.join(dados, 'dados.json'), path.join(antes, agora() + '.json')); podar(antes); } });
  }

  globalThis.Provas = {
    atualiza: false, versao: tentar(() => JSON.parse(fs.readFileSync(path.join(raiz, 'app', 'package.json'), 'utf8')).version),
    pdfjs: path.dirname(require.resolve('pdfjs-dist/package.json')),
    deuCerto() {
      abriu = true; estado.abrindo = null;
      if (mudou) { const nome = agora(); tentar(() => { fs.cpSync(codigo, path.join(copias, nome, 'src'), { recursive: true }); estado.boa = nome; estado.hashBom = hash; podar(copias, nome); }); }
      gravar(); tentar(criarAtalho);
    },
  };
  setTimeout(() => { if (!abriu) oferecerVolta(); }, 20000);
  try { require(path.join(codigo, 'main.js')); } catch (e) { oferecerVolta(e); }
}

// Cria o ícone uma vez. Se a pasta mudar de lugar, corrige; se a pessoa apagar o ícone, não insiste.
function criarAtalho() {
  if (process.platform !== 'win32') return;
  const marca = path.join(app.getPath('userData'), 'atalho.txt'), feito = tentar(() => fs.readFileSync(marca, 'utf8'));
  if (feito === raiz) return;
  const alvo = path.join(raiz, LANCADOR), ja = (f) => { const a = tentar(() => shell.readShortcutLink(f)); return a && path.basename(a.target) !== LANCADOR; };
  let f = path.join(app.getPath('desktop'), 'Provas da Defensoria.lnk'); if (ja(f)) f = f.replace('.lnk', ' (pasta).lnk');
  if (shell.writeShortcutLink(f, fs.existsSync(f) ? 'replace' : 'create', { target: alvo, cwd: raiz, icon: path.join(raiz, 'programa', 'Provas da Defensoria.exe'), iconIndex: 0, description: 'Provas da Defensoria' })) fs.writeFileSync(marca, raiz);
}
