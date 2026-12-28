# Testes

## Rodar

Uma vez:

```bash
npm install
npx playwright install chromium
```

Sempre que mudar algo:

```bash
npm test
```

Durante o trabalho, um arquivo ou um teste só:

```bash
npx playwright test notes
npx playwright test -g "vocabulário"
```

O GitHub roda tudo a cada push (`.github/workflows/tests.yml`). Vermelho ali
significa que a mudança quebrou algo: corrija antes de juntar à `main`.

## Ao mudar o app

| Mudança | O que fazer nos testes |
|---|---|
| Corrigir um bug | Primeiro um teste que falha por causa dele; depois a correção |
| Tela ou recurso novo | Teste do caminho principal e, se gravar dados, recarregue a página nele |
| Seção nova no menu | Acrescente em `SECTIONS` (`guarantees.spec.js`) |
| Mudar o banco | Nova migração e um retrato da versão anterior em `migrations.spec.js` |
| Um teste antigo falhou | Entenda por quê. Só mude o teste se o comportamento mudou de propósito |

## O que existe

- `tests/unit/` — lógica pura, com `node:test`, sem dependências:
  - `reader-math.test.mjs`: limite de página, escala de ajuste, zonas de borda
  - `sentence.test.mjs`: frase de contexto de uma seleção (abreviações, iniciais, trechos longos)
  - `item-details.test.mjs`: fichas das obras, ordenação, datas e diário
  - `note.test.mjs`: citações e anotações
  - `details-search.test.mjs`: dados de livros, filmes e álbuns vindos da web
  - `cover-search.test.mjs`: consulta e leitura dos serviços de capas
  - `share*.test.mjs`: `npm run share`, com um cloudflared falso
  - `card.test.mjs`: frente/verso do cartão, payload do compartilhamento, arquivo de importação
- `tests/e2e/` — Chromium real + servidor real (Playwright):
  - `storage.spec.js`: IndexedDB (`saveBook`, `getBook`, `getAllBooks`, `updateCurrentPage`) e migração do banco
  - `books.spec.js`: cadastro, edição, capa, filtro, confirmação ao fechar, exclusão
  - `covers.spec.js`: capa por busca, imagem colada e página do PDF (serviços externos simulados)
  - `notes.spec.js`: citações e anotações, inclusive a partir do leitor, e destaques
  - `migrations.spec.js`: bancos de todas as versões anteriores chegam à atual sem perder dados
  - `failures.spec.js`: erros ao gravar não perdem o texto nem deixam dados pela metade
  - `guarantees.spec.js`: nada sai para a internet, HTML digitado é só texto, layout sem transbordar
  - `details.spec.js`: preencher a ficha pela web, sem apagar o que foi escrito
  - `catalog.spec.js`: obra em foco, filtro por texto, observação de margem e fontes locais
  - `collection.spec.js`: filmes, música, diário, listas e vocabulário
  - `library.spec.js`: importar, listar, abrir, voltar, erros
  - `reader.spec.js`: navegação, bordas, progresso, ajuste à tela, sem rolagem, resize, alta densidade
  - `rapid-navigation.spec.js`: trocas de página simultâneas (renderização duplicada)
  - `server.spec.js`: arquivos servidos e MIME de JavaScript
  - `text-selection.spec.js`: camada de texto alinhada à página; seleção por duplo clique e arraste
  - `anki-card.spec.js`: painel do cartão (frente, frase, verso), envio por compartilhamento e arquivo `.txt`
  - `tablet.spec.js`: emulação de Galaxy Tab (toque, rotação). Não substitui teste no aparelho real.

Regra: toda mudança nova vem com teste; rode `npm test` antes de enviar.

## O que os testes do Anki NÃO garantem

- O Web Share é simulado (`navigator.share` falso): o teste confere o que seria enviado
  (`title` → frente, `text` → verso), não o que o AnkiDroid faz ao receber.
- Validar no Galaxy Tab, com o app servido por HTTPS: a lista de compartilhamento aparece,
  o AnkiDroid está nela e a frente/verso chegam nos campos certos.
- A importação do arquivo `.txt` no AnkiDroid também precisa ser conferida no aparelho.
