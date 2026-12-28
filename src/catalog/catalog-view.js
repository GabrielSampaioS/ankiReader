// Coleção de um tipo de obra: filtros, ordenação, obra em foco e grade de capas.

import { TYPES } from "./types.mjs";
import { SORTS, matchesText } from "./item-details.mjs";
import { createItemCard } from "./item-card.js";
import { getItems } from "/src/storage/item-storage.js";
import { getRecords } from "/src/storage/record-storage.js";
import { STORES } from "/src/storage/database.js";
import { el, createBlobUrls } from "/src/shared/dom.js";

export function createCatalogView({ actions }) {
  const $ = (id) => document.getElementById(id);
  const urls = createBlobUrls();

  let type = "book";
  let status = null; // null = todos
  let text = "";
  let sort = "recent";
  let items = [];
  let noteById = new Map(); // a nota mais recente de cada obra

  $("sort-select").append(
    ...Object.entries(SORTS).map(([key, { label }]) => new Option(label, key))
  );
  $("sort-select").addEventListener("change", (event) => {
    sort = event.target.value;
    draw();
  });
  $("text-filter").addEventListener("input", (event) => {
    text = event.target.value;
    draw();
  });

  function show(newType) {
    if (newType !== type) clearFilter();
    type = newType;
    return load();
  }

  async function load() {
    const loadedType = type;
    const [loaded, notes] = await Promise.all([getItems([type]), getRecords(STORES.notes)]);
    if (loadedType !== type) return; // o usuário já mudou de coleção

    items = loaded;
    // Da mais antiga para a mais recente: a última de cada obra prevalece.
    noteById = new Map(notes.reverse().map((note) => [note.itemId, note]));
    urls.clear();
    draw();
  }

  /** Uma obra nova precisa aparecer, qualquer que seja o filtro. */
  function clearFilter() {
    status = null;
    text = "";
    $("text-filter").value = "";
  }

  /** Obra em andamento mais recente. Ao filtrar ou reordenar, vale só a grade. */
  function findFeatured() {
    if (status || text.trim() || sort !== "recent") return undefined;
    return items.find((item) => item.status === TYPES[type].inProgress);
  }

  function draw() {
    const config = TYPES[type];
    const featured = findFeatured();
    const visible = items
      .filter((item) => (!status || item.status === status) && matchesText(item, text))
      .sort(SORTS[sort].compare);
    const ordered = featured
      ? [featured, ...visible.filter((item) => item !== featured)]
      : visible;

    const creator = config.fields.find((field) => field.name === config.creator);
    const filterLabel = `Filtrar por título ou ${creator.label.toLowerCase()}`;
    $("text-filter").placeholder = filterLabel;
    $("text-filter").setAttribute("aria-label", filterLabel);

    $("catalog-heading").textContent = config.heading;
    $("catalog-caption").textContent = config.caption;
    $("add-button").textContent = `Adicionar ${config.singular}`;
    // Só livros têm outra ação principal: importar um PDF.
    $("add-button").className = type === "book" ? "secondary" : "primary";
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
    $("no-match-message").textContent = text.trim()
      ? `Nenhum ${config.singular} encontrado.`
      : `Nenhum ${config.singular} com este status.`;

    renderFilter(config.statuses);

    $("book-list").replaceChildren(
      ...ordered.map((item) =>
        createItemCard(item, urls, actions, {
          note: noteById.get(item.id),
          featured: item === featured,
        })
      )
    );
  }

  function renderFilter(statuses) {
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
            onclick: () => {
              status = key;
              draw();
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
    clearFilter,
  };
}
