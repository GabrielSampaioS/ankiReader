// Diário: registros com data, título e obras relacionadas.

import { STORES } from "/src/storage/database.js";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  getRecords,
} from "/src/storage/record-storage.js";
import { getItems } from "/src/storage/item-storage.js";
import { JOURNAL_KINDS, normalizeEntry, sortEntries } from "./entry.mjs";
import { el, button } from "/src/shared/dom.js";
import { formatDate, formatMonth, toDateString } from "/src/shared/dates.mjs";

export function createJournalView({ dialog, onOpenItem, onSaved }) {
  const list = document.getElementById("journal-list");
  const emptyMessage = document.getElementById("journal-empty");

  document.getElementById("journal-add").addEventListener("click", () => open());

  async function show() {
    const [entries, items] = await Promise.all([getRecords(STORES.journal), getItems()]);
    const itemById = new Map(items.map((item) => [item.id, item]));

    emptyMessage.classList.toggle("hidden", entries.length > 0);

    const nodes = [];
    let month = null;

    for (const entry of sortEntries(entries)) {
      if (formatMonth(entry.date) !== month) {
        month = formatMonth(entry.date);
        nodes.push(el("h3", { className: "journal-month" }, month));
      }
      nodes.push(createEntry(entry, itemById));
    }

    list.replaceChildren(...nodes);
  }

  function createEntry(entry, itemById) {
    const related = entry.itemIds.map((id) => itemById.get(id)).filter(Boolean);

    return el(
      "article",
      { className: "journal-entry" },
      el("p", { className: "note-meta" }, `${formatDate(entry.date)} · ${JOURNAL_KINDS[entry.kind]}`),
      el("h4", {}, entry.title),
      entry.text ? el("p", { className: "note-text" }, entry.text) : null,
      related.length
        ? el(
            "div",
            { className: "related" },
            ...related.map((item) =>
              button(item.title, () => onOpenItem(item), { className: "filter-option" })
            )
          )
        : null,
      button("Editar", () => open(entry), { "aria-label": `Editar ${entry.title}` })
    );
  }

  async function open(entry = null) {
    const items = await getItems();

    dialog.open({
      title: entry ? "Registro do diário" : "Novo registro",
      fields: [
        { name: "title", label: "Título", kind: "text", wide: true },
        { name: "date", label: "Data", kind: "date" },
        { name: "kind", label: "Tipo", kind: "select", options: Object.entries(JOURNAL_KINDS) },
        { name: "text", label: "Texto", kind: "textarea", rows: 9, wide: true },
        { name: "itemIds", label: "Obras relacionadas", kind: "items", items, wide: true },
      ],
      values: entry ?? { date: toDateString() },
      async onSave(values) {
        const data = normalizeEntry(values);
        if (entry) await updateRecord(STORES.journal, entry.id, data);
        else await createRecord(STORES.journal, data);
        await onSaved();
      },
      remove: entry && {
        label: "Excluir registro",
        message: `Excluir “${entry.title}”? Não é possível desfazer.`,
        async run() {
          await deleteRecord(STORES.journal, entry.id);
          await onSaved();
        },
      },
    });
  }

  return { show };
}
