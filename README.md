# Provas da Defensoria

App para resolver provas objetivas de concursos da Defensoria. Você solta o PDF da prova e do gabarito, e ele monta a prova, corrige, compara com a nota de corte e mostra em quais microtemas você mais erra.

Funciona no Chrome e no Windows. Nos dois, as provas e as respostas ficam só no seu computador.

## No Chrome

Abra o endereço do GitHub Pages deste repositório. Para ter um ícone na área de trabalho, use a opção de instalar que aparece na barra de endereço.

Limpar os dados do navegador apaga suas provas. Use "Salvar cópia" na tela inicial.

## No Windows

O instalador é usado uma vez. Depois disso, cada vez que abre, o app procura uma versão nova no GitHub Pages deste repositório, baixa e passa a usá-la na abertura seguinte. Provas e respostas não são tocadas. Se uma versão nova não abrir, o app volta sozinho para a do instalador.

## Para desenvolver

```
npm ci
npm test
npm start        # abre o app de computador
npm run web      # gera docs/, a versão do navegador
npm run dist     # gera o instalador do Windows (precisa do makensis)
npm run pasta    # depois do dist: gera a pasta editável do Windows, que funciona sem instalar e sem este repositório
```

- `src/leitor.js`: lê provas e gabaritos em PDF
- `src/classificador.js`: sugere matéria e microtema por palavras-chave
- `src/tela/`: telas, correção e desempenho
- `src/inicio.js`, `src/atualizar.js`: escolhem e baixam a versão do app de computador
- `web/`: o que muda no navegador
- `pacotes/`: questões inéditas escritas por IA, para soltar no app

## Para publicar uma versão

`npm run publicar -- "o que mudou"` aumenta a versão, gera o site, testa e envia. `npm run voltar -- 0.4.1` republica uma versão antiga. Só é preciso um instalador novo nos casos listados no [CLAUDE.md](CLAUDE.md); ele sai em Actions, "Gerar instalador", ou com `npm run dist`.

## Limites

- Testado com provas da FGV e do Cebraspe.
- Não lê PDF escaneado.
- As questões inéditas são de IA. Confira a base legal citada em cada uma.
