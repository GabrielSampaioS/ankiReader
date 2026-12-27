import { STORES, requestToPromise, withTransaction } from "./database.js";

const ALL_STORES = [STORES.books, STORES.files, STORES.covers];

function generateId() {
  // crypto.randomUUID só existe em contexto seguro (https/localhost).
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `book-${globalThis.crypto.randomUUID()}`;
  }

  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function saveBook(file, cover) {
  const book = {
    id: generateId(),
    name: file.name,
    currentPage: 1,
    createdAt: Date.now(),
  };

  await withTransaction(ALL_STORES, "readwrite", (store) => {
    store(STORES.books).add(book);
    store(STORES.files).add(file, book.id);
    if (cover) store(STORES.covers).add(cover, book.id);
  });

  return { ...book, file, cover };
}

/** Livro completo, com o PDF (`file`) e a capa (`cover`). */
export function getBook(id) {
  return withTransaction(ALL_STORES, "readonly", async (store) => {
    const [book, file, cover] = await Promise.all([
      requestToPromise(store(STORES.books).get(id)),
      requestToPromise(store(STORES.files).get(id)),
      requestToPromise(store(STORES.covers).get(id)),
    ]);

    return book ? { ...book, file, cover } : null;
  });
}

/** Livros para a biblioteca: metadados e capa, sem o PDF. */
export async function getAllBooks() {
  const books = await withTransaction(
    [STORES.books, STORES.covers],
    "readonly",
    async (store) => {
      const [books, ids, covers] = await Promise.all([
        requestToPromise(store(STORES.books).getAll()),
        requestToPromise(store(STORES.covers).getAllKeys()),
        requestToPromise(store(STORES.covers).getAll()),
      ]);

      const coverById = new Map(ids.map((id, i) => [id, covers[i]]));
      return books.map((book) => ({ ...book, cover: coverById.get(book.id) }));
    }
  );

  return books.sort((a, b) => b.createdAt - a.createdAt);
}

/** Grava o progresso. Mexe só nos metadados; o PDF não é regravado. */
export function updateCurrentPage(id, page) {
  return withTransaction([STORES.books], "readwrite", async (store) => {
    const books = store(STORES.books);
    const book = await requestToPromise(books.get(id));

    if (!book) throw new Error(`Livro não encontrado: ${id}`);

    book.currentPage = page;
    books.put(book);
    return book;
  });
}
