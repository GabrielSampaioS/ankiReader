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

## Código

- `public/`: página, estilos e `app.js` (coordena biblioteca e leitor).
- `src/books/`: ficha do livro (`book-details.mjs` puro, `book-form.js` diálogo).
- `src/reader/`: PDF.js, geração de capa e cálculos puros.
- `src/storage/database.js`: conexão, transações e **migrações** do IndexedDB.
- `src/storage/book-storage.js`: operações de livros.
- `server/server.js`: servidor estático local.

O banco se chama `anki-reader`; não renomear, senão os livros existentes somem.
Para mudar o esquema, acrescente uma função ao final de `MIGRATIONS` e um teste
de migração. Nunca edite uma migração publicada. Binários (PDF, capas, pôsteres)
são Blobs em stores próprias, nunca Base64 nem dentro do registro de metadados.

## Etapas

1. **Fundação** (feita): persistência, biblioteca de PDFs, capas, progresso.
2. **Livros:** cadastro manual, metadados (autor, título, editora, ano), status
   (quero ler, lendo, concluído, abandonado, pausado), datas, avaliação, resenha,
   citações e anotações. *Feito: cadastro, metadados, status e datas.*
3. **Filmes:** cadastro (títulos original e traduzido, diretor, ano), pôsteres,
   status (quero assistir, assistindo, assistido), histórico de datas, avaliação,
   resenha, cenas e citações, listas.
4. **Diário:** registros com data e título, relacionados a obras do acervo.
5. **Expansão:** música, listas que misturam categorias, estatísticas,
   retrospectivas anuais (memória visual, não cobrança), pesquisa, backup e
   restauração, PWA.
