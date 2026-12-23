# Provas da Defensoria

App de provas objetivas para Chrome (site em `docs/`, publicado pelo GitHub Pages) e Windows (Electron). As telas são as mesmas nos dois. A pessoa pode ser leiga: responda em português simples, faça a parte técnica por ela e peça um passo de cada vez.

## Preparar uma cópia (fork)

1. Em `src/site.js`, troque o endereço por `https://<usuário>.github.io/<repositório>/`. Sem isso, o app continua recebendo as atualizações do original. `npm run web` recusa o endereço errado.
2. Aumente `version` em `package.json`, publique (abaixo) e confira se o GitHub Pages está ligado em `main`, pasta `/docs`: `<endereço>/pc/versao.json` deve mostrar a versão nova.
3. Peça à pessoa para gerar o instalador uma vez, em Actions, "Gerar instalador", e instalar por cima.

## Mudar e publicar

1. `npm ci`, faça a mudança em `src/` ou `web/`. Nunca edite `docs/`: é gerado.
2. Aumente `version` em `package.json`. Sem isso, o app do Windows não percebe a mudança.
3. `npm run web` e depois `npm test`.
4. Abra o app e veja a mudança funcionando (`npm start` ou `docs/` num servidor local).
5. Commit com `src/` e `docs/` juntos, e push em `main`. O site muda em minutos e o app do Windows baixa a versão nova ao abrir.

Precisa de instalador novo só quando mudam o Electron, o pdf.js, `build/`, `src/inicio.js`, `src/versoes.js`, `src/base.js` ou `src/site.js`. Se o código novo não funciona com o instalador antigo, aumente também `BASE` em `src/base.js`: o app avisa a pessoa em vez de baixar.

## Cuidados

- O repositório é público: nada de provas em PDF, respostas, nomes, e-mails ou senhas.
- Os dados da pessoa ficam em `%APPDATA%\Provas da Defensoria` (Windows) ou no IndexedDB (Chrome). Mudança no formato precisa continuar lendo o formato antigo.
- Microtemas novos entram em `src/classificador.js`. Não renomeie os que existem: as provas guardadas usam esses nomes.
- Questões inéditas são pacotes JSON como os de `pacotes/`, conferidos por `lerPacote` em `src/tela/nota.js`. Confira lei e tese antes de escrever.
- Quem controla a conta do GitHub controla o que o app baixa. Recomende verificação em duas etapas.
