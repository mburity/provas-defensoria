# Provas da Defensoria

App de provas objetivas para Chrome (site em `docs/`, no GitHub Pages) e Windows (Electron). As telas são as mesmas nos dois. Mais de uma pessoa melhora este mesmo app, e o que vai para `main` chega a todas. Quem pede pode ser leigo: responda em português simples e faça a parte técnica por ele.

## Onde fica cada parte

| Para mudar | Arquivo |
|---|---|
| Telas, botões e textos | `src/tela/app.js`, `src/tela/estilo.css` |
| Nota, corte, desempenho, leitura de pacotes e cópias | `src/tela/nota.js` |
| Leitura dos PDFs e reconhecimento da banca | `src/leitor.js` |
| Matérias, microtemas e palavras-chave | `src/classificador.js` |
| Gravação dos dados no Windows | `src/main.js`, `src/preload.js` |
| Gravação dos dados no Chrome | `web/ponte.js` |
| Atualização do app do Windows | `src/atualizar.js`, `src/versoes.js`, `src/inicio.js` |
| Questões inéditas | `pacotes/` |

`docs/` é gerado. Nunca edite ali.

## Mudar, testar e publicar

1. `git pull` e `npm ci` (só na primeira vez).
2. Faça a mudança em `src/` ou `web/`.
3. Teste: `npm test`, depois `npm run web` e `npx http-server docs` (ou `npm start`, com tela) e use a parte que mudou.
4. `npm run publicar -- "o que mudou"`. Um comando só: junta com o que a outra pessoa publicou, aumenta a versão, gera `docs/`, testa e envia para `main`.

Se a sessão não puder enviar para `main`, aumente `version` em `package.json`, rode `npm run web`, abra um pull request e, com o sim da pessoa, junte.

Mudança que troca ou tira algo que já existe afeta todos: diga isso a quem pediu antes de publicar.

## Voltar a uma versão anterior

`npm run voltar -- 0.4.1` republica o código daquela versão com um número maior. O número precisa subir, senão o app do Windows ignora. As versões estão em `git log --oneline`. Se uma versão nem chegar a abrir no Windows, o app volta sozinho para a do instalador depois de 3 tentativas.

## Quando precisa de instalador novo

Só se mudarem o Electron, o pdf.js, `build/`, `src/inicio.js`, `src/versoes.js`, `src/base.js` ou `src/site.js`. Gere em Actions, "Gerar instalador", ou com `npm run dist`. Se o código novo não funciona com o instalador antigo, aumente `BASE` em `src/base.js`: o app avisa em vez de baixar.

## Cuidados

- O repositório é público: nada de provas em PDF, respostas, nomes, e-mails ou senhas.
- Os dados de cada pessoa ficam em `%APPDATA%\Provas da Defensoria` (Windows) ou no IndexedDB (Chrome). Se mudar o formato, continue lendo o antigo.
- Não renomeie microtemas: as provas guardadas usam esses nomes.
- Pacotes de inéditas são conferidos por `lerPacote`. Confira lei e tese antes de escrever.
- Quem publica aqui muda o app de todos. Recomende verificação em duas etapas no GitHub.
