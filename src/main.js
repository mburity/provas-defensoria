'use strict';
const { app, BrowserWindow, ipcMain, session, clipboard } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { lerArquivos } = require('./leitor');
const { classificarTodas, TAXONOMIA } = require('./classificador');

// Quem chama este arquivo é inicio.js, que escolhe a versão do código e define globalThis.Provas.
const { versao, deuCerto } = globalThis.Provas;
const pasta = () => app.getPath('userData');
const arqDados = () => path.join(pasta(), 'dados.json');
const arqPdf = (id) => { if (!/^[a-z0-9-]{4,40}$/.test(id)) throw new Error('Identificador inválido.'); return path.join(pasta(), 'pdfs', id + '.pdf'); };
let janela, novidade;

function carregar() {
  let falhou = false;
  for (const f of [arqDados(), arqDados() + '.bak']) {
    try { return { ...JSON.parse(fs.readFileSync(f, 'utf8')), recuperado: falhou }; } catch (e) { if (e.code !== 'ENOENT') { falhou = true; try { fs.copyFileSync(f, f + '.danificado'); } catch { /* segue para a cópia */ } } }
  }
  return { v: 1, provas: [], tentativas: [], treinos: [], recuperado: falhou };
}
function salvar(d) {
  if (!d || !Array.isArray(d.provas) || !Array.isArray(d.tentativas) || !Array.isArray(d.treinos)) throw new Error('Dados inválidos.');
  const f = arqDados(), tmp = f + '.tmp';
  fs.mkdirSync(pasta(), { recursive: true });
  const h = fs.openSync(tmp, 'w'); try { fs.writeSync(h, JSON.stringify({ v: 1, provas: d.provas, tentativas: d.tentativas, treinos: d.treinos })); fs.fsyncSync(h); } finally { fs.closeSync(h); }
  if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
  fs.renameSync(tmp, f);
}

const responder = (nome, fn) => ipcMain.handle(nome, async (_e, ...a) => { try { return { ok: true, valor: await fn(...a) }; } catch (e) { return { ok: false, erro: e.message }; } });
responder('carregar', () => ({ dados: carregar(), taxonomia: TAXONOMIA, versao }));
responder('pronto', () => { deuCerto(); if (globalThis.Provas.atualiza !== false && !novidade) novidade = require('./atualizar').procurar().then((v) => { if (v && janela) janela.webContents.send('atualizacao', v); }, () => { novidade = null; }); });
responder('reiniciar', () => { app.relaunch(); app.quit(); });
ipcMain.on('salvar', (e, d) => { try { salvar(d); e.returnValue = null; } catch (x) { e.returnValue = x.message; } });
responder('ler', async (arquivos) => {
  if (!Array.isArray(arquivos) || !arquivos.length || arquivos.length > 6) throw new Error('Solte de 1 a 6 arquivos PDF por vez.');
  const r = await lerArquivos(arquivos.map((a) => ({ nome: String(a.nome), bytes: a.bytes })));
  const c = classificarTodas(r.questoes);
  r.questoes.forEach((q, k) => Object.assign(q, { tituloMateria: q.materia || null }, c[k]));
  return r;
});
responder('guardarPdf', (id, bytes) => { fs.mkdirSync(path.join(pasta(), 'pdfs'), { recursive: true }); fs.writeFileSync(arqPdf(id), Buffer.from(bytes)); });
responder('apagarPdf', (id) => fs.rmSync(arqPdf(id), { force: true }));
responder('copiar', (t) => clipboard.writeText(String(t)));
responder('verPdf', (id, pagina) => {
  const f = arqPdf(id); if (!fs.existsSync(f)) throw new Error('O PDF desta prova não está mais guardado.');
  const w = new BrowserWindow({ width: 900, height: 1000, title: 'PDF original', icon: path.join(__dirname, 'icon.png'), webPreferences: { plugins: true, sandbox: true } });
  w.setMenuBarVisibility(false); w.loadURL(pathToFileURL(f).href + '#page=' + (Number(pagina) || 1));
});

function abrir() {
  janela = new BrowserWindow({ width: 1320, height: 880, minWidth: 720, minHeight: 560, title: 'Provas da Defensoria', icon: path.join(__dirname, 'icon.png'), backgroundColor: '#ffffff', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  janela.setMenuBarVisibility(false);
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  janela.loadFile(path.join(__dirname, 'tela', 'index.html'));
}
app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
app.whenReady().then(() => { session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false)); abrir(); });
app.on('window-all-closed', () => app.quit());
