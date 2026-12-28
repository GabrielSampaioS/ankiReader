/**
 * Cria um elemento. `props` aceita propriedades do DOM, `dataset`, atributos
 * `aria-*`/`role` e eventos (`onclick`). Textos entram como texto, nunca HTML.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (name === "dataset") Object.assign(node.dataset, value);
    else if (name === "role" || name.startsWith("aria-")) {
      node.setAttribute(name, value);
    } else node[name] = value;
  }

  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

export function button(label, onclick, props = {}) {
  return el("button", { type: "button", className: "small-button", onclick, ...props }, label);
}

/** URLs de Blobs de uma tela. `clear()` libera a memória antes de recarregar. */
export function createBlobUrls() {
  const urls = new Map();

  return {
    // O mesmo Blob mantém a URL, para a imagem não piscar ao redesenhar.
    create(blob) {
      if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob));
      return urls.get(blob);
    },
    clear() {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    },
  };
}
