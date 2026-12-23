# Provas da Defensoria

App para resolver provas objetivas de concursos da Defensoria. Você solta o PDF da prova e do gabarito, e ele monta a prova, corrige, compara com a nota de corte e mostra em quais microtemas você mais erra.

Funciona no Chrome e no Windows. Nos dois, as provas e as respostas ficam só no seu computador.

## No Chrome

Abra o endereço do GitHub Pages deste repositório. Para ter um ícone na área de trabalho, use a opção de instalar que aparece na barra de endereço.

Limpar os dados do navegador apaga suas provas. Use "Salvar cópia" na tela inicial.

## No Windows

O instalador é usado uma vez. Depois disso, cada vez que abre, o app procura uma versão nova no GitHub Pages deste repositório, baixa e passa a usá-la na abertura seguinte. Provas e respostas não são tocadas. Se uma versão nova não abrir, o app volta sozinho para a do instalador.

## Fazer a sua própria versão

Com uma cópia sua do repositório, você muda o app como quiser sem afetar o original, e o seu app passa a se atualizar pela sua cópia. O Claude faz quase tudo:

1. Crie uma conta em github.com e, nesta página, clique em **Fork** e em **Create fork**.
2. Na sua cópia, abra **Settings**, depois **Pages**. Em **Branch**, escolha `main` e `/docs`, e salve.
3. Ainda na sua cópia, abra **Actions** e clique no botão que libera os workflows.
4. No Claude Code, conecte o seu GitHub, abra a sua cópia e peça: "Leia o CLAUDE.md e prepare esta cópia para ser minha".
5. Quando ele terminar, abra **Actions**, **Gerar instalador**, **Run workflow**. Em alguns minutos, a página da execução mostra o instalador para baixar.
6. Instale por cima do que você já tem. Suas provas e respostas continuam.

Daí em diante, peça mudanças ao Claude em português comum. Quando ele publicar, o app se atualiza sozinho. Só repita os passos 5 e 6 se o Claude avisar que a mudança precisa de instalador novo.

A sua cópia é pública. Não coloque nela provas, respostas nem dados pessoais.

## Para desenvolver

```
npm ci
npm test
npm start        # abre o app de computador
npm run web      # gera docs/, a versão do navegador
npm run dist     # gera o instalador do Windows (precisa do makensis)
```

- `src/leitor.js`: lê provas e gabaritos em PDF
- `src/classificador.js`: sugere matéria e microtema por palavras-chave
- `src/tela/`: telas, correção e desempenho
- `src/inicio.js`, `src/atualizar.js`: escolhem e baixam a versão do app de computador
- `web/`: o que muda no navegador
- `pacotes/`: questões inéditas escritas por IA, para soltar no app

## Para publicar uma versão

Aumente `version` em `package.json`, rode `npm run web` e envie para `main`. O site muda na hora e o app de computador se atualiza sozinho. Só é preciso um instalador novo quando mudam o Electron, o pdf.js, `src/inicio.js` ou o que ele usa. Nesse caso, aumente `BASE` em `src/base.js`.

## Limites

- Testado com provas da FGV e do Cebraspe.
- Não lê PDF escaneado.
- As questões inéditas são de IA. Confira a base legal citada em cada uma.
