// Conexão com o IndexedDB e migrações do esquema.
// O nome do banco é mantido para não perder livros já importados.

const DB_NAME = "anki-reader";

export const STORES = {
  books: "books", // metadados, keyPath "id"
  files: "files", // PDF (Blob), chave = id do livro
  covers: "covers", // capa reduzida (Blob), chave = id do livro
};

// MIGRATIONS[n] leva o banco da versão n para a n + 1.
// Nunca altere uma migração já publicada: acrescente outra ao final.
const MIGRATIONS = [
  function createBooks(db) {
    db.createObjectStore(STORES.books, { keyPath: "id" });
  },

  // Tira os binários do registro do livro: salvar o progresso não precisa
  // mais regravar o PDF inteiro.
  function splitBinaries(db, transaction) {
    const files = db.createObjectStore(STORES.files);
    const covers = db.createObjectStore(STORES.covers);

    transaction.objectStore(STORES.books).openCursor().onsuccess = (event) => {
      const cursor = event.target.result;
      if (!cursor) return;

      const { file, cover, ...book } = cursor.value;
      if (file) files.put(file, book.id);
      if (cover) covers.put(cover, book.id);
      cursor.update(book);
      cursor.continue();
    };
  },
];

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, MIGRATIONS.length);

    request.onupgradeneeded = (event) => {
      for (const migrate of MIGRATIONS.slice(event.oldVersion)) {
        migrate(request.result, request.transaction);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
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

    const result = await work((name) => transaction.objectStore(name));
    await done;
    return result;
  } finally {
    db.close();
  }
}
