// Livros com PDF: importação, abertura e progresso de leitura.

import { STORES, generateId, requestToPromise, withTransaction } from "./database.js";
import { getItems } from "./item-storage.js";
import {
  normalizeDetails,
  titleFromFileName,
  withProgress,
} from "../catalog/item-details.mjs";

const BOOK_STORES = [STORES.books, STORES.files, STORES.covers];

/** Importa um PDF. `name` guarda o nome original do arquivo. */
export async function saveBook(file, cover) {
  const title = titleFromFileName(file.name);
  const book = {
    id: generateId("book"),
    name: file.name,
    ...normalizeDetails("book", { title, status: "want" }),
    currentPage: 1,
    createdAt: Date.now(),
  };

  await withTransaction(BOOK_STORES, "readwrite", (store) => {
    store(STORES.books).add(book);
    store(STORES.files).add(file, book.id);
    if (cover) store(STORES.covers).add(cover, book.id);
  });

  return { ...book, file, cover };
}

/** Livro completo, com o PDF (`file`) e a capa (`cover`). */
export function getBook(id) {
  return withTransaction(BOOK_STORES, "readonly", async (store) => {
    const [book, file, cover] = await Promise.all(
      BOOK_STORES.map((name) => requestToPromise(store(name).get(id)))
    );
    return book ? { ...book, file, cover } : null;
  });
}

export function getAllBooks() {
  return getItems(["book"]);
}

/** Grava o progresso. Mexe só nos metadados; o PDF não é regravado. */
export function updateCurrentPage(id, page) {
  return withTransaction([STORES.books], "readwrite", async (store) => {
    const book = await requestToPromise(store(STORES.books).get(id));
    if (!book) throw new Error(`Livro não encontrado: ${id}`);

    const updated = withProgress(book, page);
    store(STORES.books).put(updated);
    return updated;
  });
}
