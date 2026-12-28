// Preenche a ficha com dados da web, a partir do título digitado.

import { TYPES } from "./types.mjs";
import { searchDetails, sourceName } from "./details-search.mjs";
import { el, button } from "/src/shared/dom.js";

const toText = (value) => (Array.isArray(value) ? value.join(", ") : String(value ?? ""));

/** `onPick(images)` recebe os endereços da capa da obra escolhida. */
export function createDetailsLookup(type, { onPick }) {
  const { creator, fields } = TYPES[type];
  const filled = new Map(); // campo → valor posto por uma busca anterior
  let request = 0;

  const status = el("p", { className: "cover-status", role: "status" });
  const results = el("div", { className: "lookup-results" });
  const inputs = () => node.closest("form").elements;

  async function search() {
    const typed = Object.fromEntries(
      ["title", creator, "year"].map((name) => {
        const value = inputs()[name].value.trim();
        // O que veio de outra busca não deve limitar a nova.
        return [name, name !== "title" && value === filled.get(name) ? "" : value];
      })
    );
    if (!typed.title) {
      status.textContent = "Escreva o título para buscar.";
      inputs().title.focus();
      return;
    }

    const current = ++request;
    results.replaceChildren();
    status.textContent = "Buscando...";

    let found = [];
    let message;
    try {
      found = await searchDetails(type, typed);
      message = found.length
        ? `Toque na obra certa. Fonte: ${sourceName(type)}.`
        : "Nada encontrado. Confira o título ou preencha à mão.";
    } catch (error) {
      console.warn("Busca de dados falhou:", error);
      message = "Não foi possível buscar agora. Você pode preencher à mão.";
    }
    if (current !== request) return;

    status.textContent = message;
    results.replaceChildren(...found.map(createResult));
  }

  function createResult(result) {
    const { details, thumbnail } = result;
    const info = [details[creator], details.year, details.publisher].filter(Boolean).join(" · ");

    return el(
      "button",
      { type: "button", className: "lookup-result", onclick: () => pick(result) },
      el(
        "span",
        { className: "lookup-cover" },
        thumbnail
          ? el("img", {
              src: thumbnail,
              alt: "",
              loading: "lazy",
              referrerPolicy: "no-referrer",
              onerror: (event) => event.target.remove(),
            })
          : null
      ),
      el("span", {}, el("strong", {}, details.title), el("small", {}, info))
    );
  }

  function pick({ details, images }) {
    const kept = [];

    for (const { name, label } of fields) {
      const value = toText(details[name]);
      const input = inputs()[name];
      const isOurs = name === "title" || !input?.value || input.value === filled.get(name);

      if (isOurs && (value || filled.has(name))) {
        input.value = value;
        filled.set(name, value);
      } else if (value && input.value !== value) {
        kept.push(label);
      }
    }

    results.replaceChildren();
    status.textContent =
      "Ficha preenchida. Confira e salve." +
      (kept.length ? ` Mantive o que você já tinha em: ${kept.join(", ")}.` : "");
    node.dispatchEvent(new Event("input", { bubbles: true })); // há o que salvar
    onPick(images);
  }

  const node = el("div", { className: "lookup" }, button("Buscar dados na web", search), status, results);

  return { node, read: () => undefined };
}
