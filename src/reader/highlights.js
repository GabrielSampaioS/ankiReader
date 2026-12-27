// Destaca na página os trechos guardados como citação. Usa a CSS Custom
// Highlight API: não altera a camada de texto, então a seleção continua igual.
// Navegadores sem a API mostram a página sem destaques.

import { buildPageText } from "./selection-context.js";

const HIGHLIGHT_NAME = "saved-quote";

export function highlightQuotes(layer, quotes) {
  if (!globalThis.Highlight || !CSS.highlights) return;

  const page = buildPageText(layer);
  const ranges = quotes.map((quote) => findRange(page, quote)).filter(Boolean);

  if (ranges.length) CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
  else CSS.highlights.delete(HIGHLIGHT_NAME);
}

function findRange({ text, offsets }, quote) {
  // A citação tem espaços simples; na página pode haver quebras no lugar.
  const pattern = quote
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  const match = pattern && new RegExp(pattern).exec(text);
  if (!match) return null;

  const start = locate(offsets, match.index);
  const last = locate(offsets, match.index + match[0].length - 1);
  if (!start || !last) return null;

  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
}

// Nó de texto que contém a posição do texto corrido.
function locate(offsets, position) {
  for (const [node, start] of offsets) {
    if (position >= start && position < start + node.nodeValue.length) {
      return { node, offset: position - start };
    }
  }
  return null;
}
