# Provas da Defensoria

App de provas objetivas para Windows (Electron, JavaScript puro). Esta pasta é o app inteiro, sem instalador, GitHub nem compilação: o que você edita em `app/src` vale na próxima vez que o app abrir. Quem pede pode ser leigo: responda em português simples, faça a parte técnica e diga o que mudou na tela.

## Onde fica cada parte

| Para mudar | Arquivo |
|---|---|
| Telas, botões e textos | `app/src/tela/app.js`, `app/src/tela/estilo.css` |
| Nota, corte, desempenho, leitura de pacotes e cópias | `app/src/tela/nota.js` |
| Leitura dos PDFs e reconhecimento da banca | `app/src/leitor.js` |
| Matérias, microtemas e palavras-chave | `app/src/classificador.js` |
| Gravação dos dados, janela e PDF original | `app/src/main.js`, `app/src/preload.js` |
| Modelo de questões inéditas | `app/pacotes/` |

Não edite `programa/` (motor e arranque) nem `copias/`.

## Como mudar

1. Edite em `app/src`. A tela roda isolada: ela só fala com o computador pelo que `preload.js` expõe em `window.app`, e cada função nova precisa de um `responder(...)` em `main.js`.
2. Aumente `version` em `app/package.json`. O número aparece no fim da tela inicial e mostra à pessoa que a mudança entrou.
3. Teste com `testar.cmd` (usa o próprio app, não precisa de Node) ou, se houver Node, `node app/test/tudo.js`. O resultado também fica em `app/test/resultado.txt`. Crie um teste para o que mudou em `nota.js`, `leitor.js` ou `classificador.js`.
4. Peça à pessoa para fechar e abrir o app, ou abra você com `Abrir Provas da Defensoria.exe`, e confira a parte que mudou.

Não há `npm install`. A única biblioteca é o pdf.js, em `programa/resources/app/node_modules`. Se precisar de outra, copie o arquivo dela para `app/src`.

## Voltar atrás

- Cada versão que abriu fica em `copias/<data e hora>/src` (as 10 últimas). Para voltar, copie o conteúdo da escolhida para `app/src`.
- Se uma mudança impedir o app de abrir, ele mesmo oferece voltar para a última que funcionou e guarda a versão com erro em `copias/com-erro ...`.

## Dados da pessoa

- Ficam em `%APPDATA%\Provas da Defensoria`: `dados.json`, `dados.json.bak` e `pdfs/`. Antes de abrir um código novo, o app guarda uma cópia em `copias-dos-dados/` nessa mesma pasta.
- Nunca apague nem edite esses arquivos sem a pessoa pedir. Se mudar o formato, continue lendo o antigo.
- Não renomeie microtemas nem matérias: as provas guardadas usam esses nomes.

## Questões inéditas

Gere um `.json` como o de `app/pacotes/`, com `id` novo, e salve na pasta principal. A pessoa solta o arquivo no app. `lerPacote`, em `nota.js`, confere o formato: matéria e microtema precisam existir em `classificador.js`. Confira a lei e a tese antes de escrever e cite a base em `fonte`.
