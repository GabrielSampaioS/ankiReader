// Operações comuns aos registros simples: notas, diário, listas, vocabulário.

import {
  STORES,
  generateId,
  requestToPromise,
  withTransaction,
} from "./database.js";

const PREFIXES = {
  [STORES.notes]: "note",
  [STORES.journal]: "entry",
  [STORES.lists]: "list",
  [STORES.words]: "word",
};

export async function createRecord(storeName, data) {
  const record = {
    ...data,
    id: generateId(PREFIXES[storeName]),
    createdAt: Date.now(),
  };

  await withTransaction([storeName], "readwrite", (store) => {
    store(storeName).add(record);
  });

  return record;
}

export function updateRecord(storeName, id, changes) {
  return withTransaction([storeName], "readwrite", async (store) => {
    const current = await requestToPromise(store(storeName).get(id));
    if (!current) throw new Error(`Registro não encontrado: ${id}`);

    const updated = { ...current, ...changes };
    store(storeName).put(updated);
    return updated;
  });
}

export function deleteRecord(storeName, id) {
  return withTransaction([storeName], "readwrite", (store) => {
    store(storeName).delete(id);
  });
}

/** Todos os registros, do mais recente para o mais antigo. */
export async function getRecords(storeName) {
  const records = await withTransaction([storeName], "readonly", (store) =>
    requestToPromise(store(storeName).getAll())
  );
  return records.sort((a, b) => b.createdAt - a.createdAt);
}

/** Citações e anotações de uma obra, da mais recente para a mais antiga. */
export async function getNotes(itemId) {
  const notes = await withTransaction([STORES.notes], "readonly", (store) =>
    requestToPromise(store(STORES.notes).index("itemId").getAll(itemId))
  );
  return notes.sort((a, b) => b.createdAt - a.createdAt);
}
