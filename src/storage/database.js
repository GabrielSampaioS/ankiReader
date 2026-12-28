// Conexão com o IndexedDB e migrações do esquema.
// O nome do banco é mantido para não perder livros já importados.

const DB_NAME = "anki-reader";

export const STORES = {
  books: "books", // metadados, keyPath "id"
  movies: "movies",
  albums: "albums",
  files: "files", // PDF (Blob), chave = id do livro
  covers: "covers", // capa reduzida (Blob), chave = id da obra
  notes: "notes", // citações e anotações, keyPath "id", índice "itemId"
  journal: "journal", // diário; `itemIds` liga às obras
  lists: "lists", // coleções; `itemIds` em ordem de inclusão
  words: "words", // vocabulário encontrado nas leituras
};

// MIGRATIONS[n] leva o banco da versão n para a n + 1.
// Nunca altere uma migração já publicada: acrescente outra ao final.
// Cada uma chama `done` ao terminar; só então a próxima começa. Se rodassem
// juntas, uma leria registros que a anterior ainda não converteu.
const MIGRATIONS = [
  function createBooks(db, transaction, done) {
    db.createObjectStore(STORES.books, { keyPath: "id" });
    done();
  },

  // Tira os binários do registro do livro: salvar o progresso não precisa
  // mais regravar o PDF inteiro.
  function splitBinaries(db, transaction, done) {
    const files = db.createObjectStore(STORES.files);
    const covers = db.createObjectStore(STORES.covers);

    const convert = ({ file, cover, ...book }) => {
      if (file) files.put(file, book.id);
      if (cover) covers.put(cover, book.id);
      return book;
    };

    updateEach(transaction.objectStore(STORES.books), convert, done);
  },

  // Ficha do livro. Quem já passou da primeira página está lendo; a data de
  // início é desconhecida e fica vazia.
  function addBookDetails(db, transaction, done) {
    const convert = (book) => ({
      ...book,
      title: book.name.replace(/\.pdf$/i, "").trim() || book.name,
      author: null,
      publisher: null,
      year: null,
      status: book.currentPage > 1 ? "reading" : "want",
      startedAt: null,
      finishedAt: null,
    });

    updateEach(transaction.objectStore(STORES.books), convert, done);
  },

  // Filmes, álbuns, notas, diário, listas e vocabulário.
  function expandCatalog(db, transaction, done) {
    for (const name of ["movies", "albums", "journal", "lists", "words"]) {
      db.createObjectStore(name, { keyPath: "id" });
    }
    db.createObjectStore("notes", { keyPath: "id" }).createIndex("itemId", "itemId");

    const convert = (book) => ({ ...book, genres: [], rating: null, review: null });
    updateEach(transaction.objectStore(STORES.books), convert, done);
  },
];

function updateEach(store, convert, done) {
  store.openCursor().onsuccess = (event) => {
    const cursor = event.target.result;
    if (!cursor) return done();

    cursor.update(convert(cursor.value));
    cursor.continue();
  };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, MIGRATIONS.length);

    request.onupgradeneeded = (event) => {
      const run = (version) => {
        MIGRATIONS[version]?.(request.result, request.transaction, () =>
          run(version + 1)
        );
      };
      run(event.oldVersion);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function generateId(prefix) {
  // crypto.randomUUID só existe em contexto seguro (https/localhost).
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/**
 * Executa `work` em uma única transação e só resolve depois da gravação.
 * `work` recebe uma função que devolve a store pelo nome. Dentro dele, aguarde
 * apenas requisições do IndexedDB: outra espera encerraria a transação.
 */
export async function withTransaction(storeNames, mode, work) {
  const db = await openDatabase();

  try {
    const transaction = db.transaction(storeNames, mode);
    const done = transactionDone(transaction);
    // Se `work` falhar antes, a rejeição de `done` não fica sem tratamento.
    done.catch(() => {});

    let result;
    try {
      result = await work((name) => transaction.objectStore(name));
    } catch (error) {
      // Sem isso, o que `work` já tinha pedido seria gravado pela metade.
      try {
        transaction.abort();
      } catch {} // já encerrada pelo próprio banco
      throw error;
    }

    await done;
    return result;
  } finally {
    db.close();
  }
}
