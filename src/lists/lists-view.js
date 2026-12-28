// Listas e coleções, que podem misturar livros, filmes e álbuns.

import { STORES } from "/src/storage/database.js";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  getRecords,
} from "/src/storage/record-storage.js";
import { getItems } from "/src/storage/item-storage.js";
import { createItemCard } from "/src/catalog/item-card.js";
import { el, button, createBlobUrls } from "/src/shared/dom.js";
import { UserError } from "/src/shared/user-error.mjs";

export function createListsView({ dialog, onOpenItem, onSaved }) {
  const container = document.getElementById("lists");
  const emptyMessage = document.getElementById("lists-empty");
  const urls = createBlobUrls();

  document.getElementById("list-add").addEventListener("click", () => open());

  async function show() {
    const [lists, items] = await Promise.all([getRecords(STORES.lists), getItems()]);
    const itemById = new Map(items.map((item) => [item.id, item]));

    emptyMessage.classList.toggle("hidden", lists.length > 0);
    urls.clear();
    container.replaceChildren(...lists.map((list) => createList(list, itemById)));
  }

  function createList(list, itemById) {
    const items = list.itemIds.map((id) => itemById.get(id)).filter(Boolean);

    return el(
      "section",
      { className: "collection" },
      el(
        "div",
        { className: "section-heading" },
        el("h3", {}, `${list.title} (${items.length})`),
        button("Editar", () => open(list), { "aria-label": `Editar ${list.title}` })
      ),
      list.description ? el("p", { className: "note-text" }, list.description) : null,
      items.length
        ? el(
            "ul",
            { className: "book-grid compact" },
            ...items.map((item) => createItemCard(item, urls, { open: onOpenItem }))
          )
        : el("p", { className: "muted" }, "Lista vazia. Use “Editar” para escolher as obras.")
    );
  }

  async function open(list = null) {
    const items = await getItems();

    dialog.open({
      title: list ? "Editar lista" : "Nova lista",
      fields: [
        { name: "title", label: "Nome", kind: "text", wide: true },
        { name: "description", label: "Descrição (opcional)", kind: "textarea", rows: 2, wide: true },
        { name: "itemIds", label: "Obras", kind: "items", items, wide: true },
      ],
      values: list ?? {},
      async onSave({ title, description, itemIds }) {
        const data = { title: title.trim(), description: description.trim(), itemIds };
        if (!data.title) throw new UserError("Dê um nome à lista.");

        if (list) await updateRecord(STORES.lists, list.id, data);
        else await createRecord(STORES.lists, data);
        await onSaved();
      },
      remove: list && {
        label: "Excluir lista",
        message: `Excluir a lista “${list.title}”? As obras continuam no acervo.`,
        async run() {
          await deleteRecord(STORES.lists, list.id);
          await onSaved();
        },
      },
    });
  }

  return { show };
}
