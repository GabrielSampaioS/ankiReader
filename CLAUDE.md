# Acervo Pessoal

Aplicação web **pessoal, privada e local-first** para registrar livros, filmes,
músicas, ideias e aprendizados. Nasceu como "Anki Reader" (leitor de PDF em
inglês com cartões para o Anki); o leitor agora é um módulo do acervo.

**Princípio central:** não apenas registrar o que foi consumido, mas preservar o
que essas experiências significaram. Não é rede social, SaaS nem dashboard.

## Regras do projeto

- Sem backend de negócio, API REST, banco remoto ou nuvem como requisito. O
  Express só entrega arquivos estáticos.
- Tudo que é principal funciona offline. Integrações externas são opcionais e
  nenhum dado pessoal sai do dispositivo automaticamente.
- HTML, CSS e JavaScript com ES Modules. Não adicionar dependências nem
  abstrações sem necessidade real.
- Não reescrever partes funcionais sem motivo; não adiantar etapas futuras.
- Pensar em preservação e exportação dos dados: o navegador não sincroniza
  computador e tablet.
- Interface editorial, minimalista, com as capas em destaque; desktop e tablet
  (Galaxy Tab com S Pen). Textos da interface e comentários em português.
- Ao propor uma alteração, explicar: problema, motivo da solução, arquivos,
  impacto na arquitetura e como testar.
- Toda mudança vem com teste (ver `TESTING.md`).

## Visual

Arquivo cultural: papel claro, tinta carbono, vermelho cinábrio só no que é ativo
ou importante. Filetes de 1px em vez de sombras, cantos vivos (2px). Fraunces nos
títulos, Lora nos textos longos, Lato nos controles, IBM Plex Mono em datas e
status, Caveat só na observação de margem (a nota mais recente da obra). No topo
de livros e filmes, a obra em andamento mais recente fica em foco, salvo se houver
filtro ou outra ordenação. Sem códigos de catálogo, por decisão do autor.

## Código

- `public/`: página, estilos e `app.js` (rotas por `#hash` e leitor).
- `src/catalog/`: livros, filmes e álbuns. `types.mjs` descreve cada tipo (campos,
  status, notas); fichas, filtros e armazenamento seguem essa configuração. Um
  campo ou tipo novo entra ali (tipo novo também exige store e rota no menu).
- `src/notes/`: citações e anotações de uma obra.
- `src/journal/`, `src/lists/`, `src/vocabulary/`: diário, listas, vocabulário.
- `src/reader/`: PDF.js, capas, seleção de texto e destaques. `src/anki/`: cartão.
- `public/style.css`: identidade visual, com cores e fontes em `:root`. As fontes
  ficam em `public/fonts/`; nunca usar CDN.
- `src/shared/`: formulário em diálogo, seletor de obras, datas, DOM.
- `src/storage/`: `database.js` (conexão, transações, **migrações**),
  `item-storage.js` (obras), `book-storage.js` (PDF e progresso),
  `record-storage.js` (notas, diário, listas, vocabulário).
- `server/server.js`: servidor estático local. `server/share.js`: o mesmo app por um
  túnel temporário da Cloudflare (opcional, `npm run share`).

Arquivos `.mjs` são regras puras, testadas com `node --test`. Textos do usuário
entram na página com `textContent`/`el()`, nunca como HTML. Erros que o usuário
deve ler usam `UserError`.

O banco se chama `anki-reader`; não renomear, senão os livros existentes somem.
Para mudar o esquema, acrescente uma função ao final de `MIGRATIONS` e um teste
de migração. Nunca edite uma migração publicada. Binários (PDF, capas, pôsteres)
são Blobs em stores próprias, nunca Base64 nem dentro do registro de metadados.

## Etapas

Feitas: fundação, livros, leitor (seleção, destaques, vocabulário, cartão do
Anki), filmes, música, diário e listas.

Adiadas a pedido do autor (não iniciar sem ele pedir): estatísticas e
retrospectivas anuais (memória visual, não cobrança), pesquisa geral
(existe só o filtro por título ou autor dentro de uma coleção), backup e
restauração, uso offline (PWA).

A web só é usada quando o usuário pede: dados da obra (`details-search.mjs`: Open
Library, Wikidata, MusicBrainz) e capas (`cover-search.mjs`). A busca preenche a
ficha aberta, nunca grava sozinha nem apaga o que o usuário escreveu.

Não existe cache de páginas do PDF.
