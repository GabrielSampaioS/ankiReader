// Obras do acervo (livros, filmes, álbuns). O que é próprio de livros com PDF
// fica em book-storage.js.

import {
  STORES,
  generateId,
  requestToPromise,
  withTransaction,
} from "./database.js";
import { TYPES } from "../catalog/types.mjs";

/** Cadastra uma obra. `details` vem de normalizeDetails(). */
export async function createItem(type, details, cover) {
  const { store: name } = TYPES[type];
  const item = { id: generateId(type), ...details, createdAt: Date.now() };

  await withTransaction([name, STORES.covers], "readwrite", (store) => {
    store(name).add(item);
    if (cover) store(STORES.covers).add(cover, item.id);
  });

  return item;
}

/** Altera a ficha, preservando o resto do registro. Sem `cover`, mantém a capa. */
export function updateItem(type, id, details, cover) {
  const { store: name } = TYPES[type];

  return withTransaction([name, STORES.covers], "readwrite", async (store) => {
    const current = await requestToPromise(store(name).get(id));
    if (!current) throw new Error(`Obra não encontrada: ${id}`);

    const updated = { ...current, ...details };
    store(name).put(updated);
    if (cover) store(STORES.covers).put(cover, id);
    return updated;
  });
}

/** Obras com `type`, capa e `hasFile` (sem o PDF), da mais recente à mais antiga. */
export async function getItems(types = Object.keys(TYPES)) {
  const names = types.map((type) => TYPES[type].store);

  const items = await withTransaction(
    [...names, STORES.covers, STORES.files],
    "readonly",
    async (store) => {
      const [ids, covers, fileIds, ...groups] = await Promise.all([
        requestToPromise(store(STORES.covers).getAllKeys()),
        requestToPromise(store(STORES.covers).getAll()),
        requestToPromise(store(STORES.files).getAllKeys()),
        ...names.map((name) => requestToPromise(store(name).getAll())),
      ]);

      const coverById = new Map(ids.map((id, i) => [id, covers[i]]));
      const withFile = new Set(fileIds);

      return groups.flatMap((group, i) =>
        group.map((item) => ({
          ...item,
          type: types[i],
          cover: coverById.get(item.id),
          hasFile: withFile.has(item.id),
        }))
      );
    }
  );

  return items.sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Exclui a obra com PDF, capa, citações e anotações, e a retira das listas e
 * do diário. Os textos do diário e o vocabulário são preservados.
 */
export function deleteItem(type, id) {
  const { store: name } = TYPES[type];
  const { covers, files, notes, journal, lists } = STORES;

  return withTransaction(
    [name, covers, files, notes, journal, lists],
    "readwrite",
    async (store) => {
      const [noteIds, ...linked] = await Promise.all([
        requestToPromise(store(notes).index("itemId").getAllKeys(id)),
        requestToPromise(store(journal).getAll()),
        requestToPromise(store(lists).getAll()),
      ]);

      for (const noteId of noteIds) store(notes).delete(noteId);
      for (const target of [name, covers, files]) store(target).delete(id);

      [journal, lists].forEach((target, i) => {
        for (const record of linked[i]) {
          if (!record.itemIds.includes(id)) continue;
          const itemIds = record.itemIds.filter((itemId) => itemId !== id);
          store(target).put({ ...record, itemIds });
        }
      });
    }
  );
}
