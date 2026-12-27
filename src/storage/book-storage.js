import { STORES, requestToPromise, withTransaction } from "./database.js";
import {
  titleFromFileName,
  withProgress,
} from "../books/book-details.mjs";

const ALL_STORES = [STORES.books, STORES.files, STORES.covers];

function generateId() {
  // crypto.randomUUID só existe em contexto seguro (https/localhost).
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `book-${globalThis.crypto.randomUUID()}`;
  }

  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Importa um PDF. `name` guarda o nome original do arquivo. */
export async function saveBook(file, cover) {
  const book = {
    id: generateId(),
    name: file.name,
    title: titleFromFileName(file.name),
    author: null,
    publisher: null,
    year: null,
    status: "want",
    startedAt: null,
    finishedAt: null,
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

/** Cadastra um livro sem PDF. `details` vem de normalizeDetails(). */
export async function createBook(details, cover) {
  const book = { id: generateId(), ...details, createdAt: Date.now() };

  await withTransaction([STORES.books, STORES.covers], "readwrite", (store) => {
    store(STORES.books).add(book);
    if (cover) store(STORES.covers).add(cover, book.id);
  });

  return book;
}

/** Altera a ficha, preservando progresso e PDF. Sem `cover`, mantém a capa. */
export function updateBook(id, details, cover) {
  return withTransaction(
    [STORES.books, STORES.covers],
    "readwrite",
    async (store) => {
      const updated = { ...(await requireBook(store, id)), ...details };
      store(STORES.books).put(updated);
      if (cover) store(STORES.covers).put(cover, id);
      return updated;
    }
  );
}

async function requireBook(store, id) {
  const book = await requestToPromise(store(STORES.books).get(id));
  if (!book) throw new Error(`Livro não encontrado: ${id}`);
  return book;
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

/** Livros para a biblioteca: metadados, capa e `hasFile`, sem o PDF. */
export async function getAllBooks() {
  const books = await withTransaction(
    ALL_STORES,
    "readonly",
    async (store) => {
      const [books, ids, covers, fileIds] = await Promise.all([
        requestToPromise(store(STORES.books).getAll()),
        requestToPromise(store(STORES.covers).getAllKeys()),
        requestToPromise(store(STORES.covers).getAll()),
        requestToPromise(store(STORES.files).getAllKeys()),
      ]);

      const coverById = new Map(ids.map((id, i) => [id, covers[i]]));
      const withFile = new Set(fileIds);

      return books.map((book) => ({
        ...book,
        cover: coverById.get(book.id),
        hasFile: withFile.has(book.id),
      }));
    }
  );

  return books.sort((a, b) => b.createdAt - a.createdAt);
}

/** Grava o progresso. Mexe só nos metadados; o PDF não é regravado. */
export function updateCurrentPage(id, page) {
  return withTransaction([STORES.books], "readwrite", async (store) => {
    const updated = withProgress(await requireBook(store, id), page);
    store(STORES.books).put(updated);
    return updated;
  });
}
