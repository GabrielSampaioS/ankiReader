// Cartão de uma obra: capa, título e dados principais.

import { TYPES, formatRating } from "./types.mjs";
import { el, button } from "/src/shared/dom.js";
import { formatDate } from "/src/shared/dates.mjs";

/** `actions` são funções que recebem a obra: { open, edit?, notes? }. */
export function createItemCard(item, urls, actions) {
  const { creator, statuses, singular } = TYPES[item.type];
  const lastViewing = item.viewings?.at(-1);

  const cover = el(
    "div",
    { className: `book-cover cover-${item.type}` },
    item.cover
      ? el("img", {
          className: "book-cover-image",
          alt: `Capa de ${item.title}`,
          src: urls.create(item.cover),
        })
      : el("div", { className: "book-cover-placeholder" }, el("p", { className: "cover-label" }, item.title))
  );

  const line = (className, text) => (text ? el("p", { className }, text) : null);

  const info = el(
    "div",
    { className: "book-info" },
    el("h3", { className: "book-name" }, item.title),
    line("book-author", [item[creator], item.year].filter((v) => v !== null).join(", ")),
    line("book-status", statuses[item.status]),
    item.rating
      ? el(
          "p",
          {
            className: "book-rating",
            role: "img",
            "aria-label": `Nota ${String(item.rating).replace(".", ",")} de 5`,
          },
          formatRating(item.rating)
        )
      : null,
    line("book-meta", item.hasFile && `Página atual: ${item.currentPage}`),
    line("book-meta", lastViewing && `Visto em ${formatDate(lastViewing)}`)
  );

  const card = el(
    "li",
    { className: "book-card" },
    el(
      "button",
      {
        type: "button",
        className: "book-open",
        "aria-label": `Abrir ${item.title} (${singular})`,
        onclick: () => actions.open(item),
      },
      cover,
      info
    )
  );

  const extra = [
    ["Ficha", actions.edit],
    ["Notas", actions.notes],
  ].filter(([, run]) => run);

  if (extra.length) {
    card.append(
      el(
        "div",
        { className: "book-actions" },
        ...extra.map(([label, run]) =>
          button(label, () => run(item), { "aria-label": `${label} de ${item.title}` })
        )
      )
    );
  }

  return card;
}
