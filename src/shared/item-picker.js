// Escolha de obras de qualquer tipo, com filtro por texto.

import { el } from "./dom.js";
import { TYPES } from "/src/catalog/types.mjs";

const normalize = (text) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function createItemPicker(items, selectedIds) {
  // Mantém a ordem em que as obras foram incluídas.
  const selected = new Set(selectedIds);

  const rows = items.map((item) => {
    const { singular, creator } = TYPES[item.type];
    const details = [singular, item[creator]].filter(Boolean).join(" · ");

    const checkbox = el("input", {
      type: "checkbox",
      checked: selected.has(item.id),
      onchange: () =>
        checkbox.checked ? selected.add(item.id) : selected.delete(item.id),
    });

    return {
      text: normalize(`${item.title} ${details}`),
      node: el(
        "label",
        { className: "picker-row" },
        checkbox,
        el("span", {}, item.title, el("small", {}, ` ${details}`))
      ),
    };
  });

  const filter = el("input", {
    type: "search",
    placeholder: "Filtrar obras",
    "aria-label": "Filtrar obras",
    oninput(event) {
      event.stopPropagation(); // filtrar não é alterar o registro
      const query = normalize(filter.value);
      for (const row of rows) row.node.hidden = !row.text.includes(query);
    },
    onkeydown(event) {
      if (event.key === "Enter") event.preventDefault(); // não envia o formulário
    },
  });

  const node = items.length
    ? el("div", { className: "picker" }, filter, el("div", { className: "picker-list" }, ...rows.map((row) => row.node)))
    : el("p", { className: "muted" }, "Nenhuma obra cadastrada ainda.");

  return { node, read: () => [...selected] };
}
