// Coleção de um tipo de obra: filtro por status, ordenação e grade de capas.

import { TYPES } from "./types.mjs";
import { SORTS } from "./item-details.mjs";
import { createItemCard } from "./item-card.js";
import { getItems } from "/src/storage/item-storage.js";
import { el, createBlobUrls } from "/src/shared/dom.js";

export function createCatalogView({ actions }) {
  const $ = (id) => document.getElementById(id);
  const urls = createBlobUrls();

  let type = "book";
  let status = null; // null = todos
  let sort = "recent";

  $("sort-select").append(
    ...Object.entries(SORTS).map(([key, { label }]) => new Option(label, key))
  );
  $("sort-select").addEventListener("change", (event) => {
    sort = event.target.value;
    render();
  });

  function show(newType) {
    if (newType !== type) status = null;
    type = newType;
    return render();
  }

  async function render() {
    const config = TYPES[type];
    const items = await getItems([type]);
    if (config !== TYPES[type]) return; // o usuário já mudou de coleção

    const visible = items
      .filter((item) => !status || item.status === status)
      .sort(SORTS[sort].compare);

    $("catalog-heading").textContent = config.heading;
    $("catalog-caption").textContent = config.caption;
    $("add-button").textContent = `Adicionar ${config.singular}`;
    $("import-label").classList.toggle("hidden", type !== "book");
    $("empty-import").classList.toggle("hidden", type !== "book");
    $("empty-heading").textContent = `Nenhum ${config.singular} por aqui`;
    $("empty-hint").textContent = config.emptyHint;

    $("empty-message").classList.toggle("hidden", items.length > 0);
    $("catalog-controls").classList.toggle("hidden", items.length === 0);
    $("no-match-message").classList.toggle(
      "hidden",
      items.length === 0 || visible.length > 0
    );
    $("no-match-message").textContent = `Nenhum ${config.singular} com este status.`;

    renderFilter(items, config.statuses);

    urls.clear();
    $("book-list").replaceChildren(
      ...visible.map((item) => createItemCard(item, urls, actions))
    );
  }

  function renderFilter(items, statuses) {
    const options = [[null, "Todos"], ...Object.entries(statuses)];

    $("status-filter").replaceChildren(
      ...options.map(([key, label]) => {
        const total = items.filter((item) => !key || item.status === key).length;

        return el(
          "button",
          {
            type: "button",
            className: "filter-option",
            "aria-pressed": String(status === key),
            onclick: async () => {
              status = key;
              await render();
              // O filtro foi recriado: devolve o foco para quem usa teclado.
              $("status-filter").querySelector('[aria-pressed="true"]')?.focus();
            },
          },
          `${label} (${total})`
        );
      })
    );
  }

  return {
    show,
    get type() {
      return type;
    },
    /** Uma obra nova precisa aparecer, qualquer que seja o filtro. */
    clearFilter() {
      status = null;
    },
  };
}
