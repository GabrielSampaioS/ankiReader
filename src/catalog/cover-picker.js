// Escolha da capa na ficha: arquivo, imagem copiada, busca na web ou uma
// página do PDF. A imagem é reduzida ao ser escolhida e gravada ao salvar.

import { TYPES } from "./types.mjs";
import { searchCovers, downloadImage, imageSearchUrl } from "./cover-search.mjs";
import { getBook } from "/src/storage/book-storage.js";
import { generateCover, resizeCover } from "/src/reader/cover-generator.js";
import { el, button } from "/src/shared/dom.js";
import { UserError } from "/src/shared/user-error.mjs";

const UNREADABLE = "Não foi possível ler essa imagem.";
const BLOCKED =
  "O site não permitiu baixar a imagem. Copie a própria imagem (não o endereço) e use “Colar imagem”.";

export function createCoverPicker(type, item) {
  let cover = null;
  let isSuggestion = false; // veio da busca de dados, não de uma escolha
  let pending = Promise.resolve();
  let request = 0;
  let previewUrl = null;

  const preview = el("img", { className: "cover-preview", alt: "Capa escolhida", hidden: true });
  const status = el("p", { className: "cover-status", role: "status" });
  const results = el("div", { className: "cover-results" });

  function showPreview(blob) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    preview.src = previewUrl;
    preview.hidden = false;
  }

  /** Obtém e prepara uma capa. Se o usuário pedir outra antes, vale a última. */
  function choose(load, failure = UNREADABLE, onFailure) {
    const current = ++request;
    isSuggestion = false;
    status.textContent = "Carregando a imagem...";

    pending = (async () => {
      try {
        const blob = await load();
        if (current !== request) return;
        cover = blob;
        showPreview(blob);
        results.replaceChildren();
        status.textContent = "Capa escolhida. Salve a ficha para guardar.";
        node.dispatchEvent(new Event("input", { bubbles: true })); // há o que salvar
      } catch (error) {
        if (current !== request) return;
        status.textContent = error instanceof UserError ? error.message : failure;
        onFailure?.();
      }
    })();
  }

  const useImage = (blob) => choose(() => resizeCover(blob));

  // Tenta os endereços em ordem: a capa grande pode falhar e a menor, não.
  async function fromUrl(...urls) {
    for (const url of urls) {
      let blob;
      try {
        blob = await downloadImage(url);
      } catch {
        continue;
      }
      return resizeCover(blob);
    }
    throw new UserError(BLOCKED);
  }

  // ---------- Arquivo ----------

  const fileInput = el("input", {
    type: "file",
    name: "cover",
    accept: "image/*",
    "aria-label": "Arquivo de imagem da capa",
    onchange: () => fileInput.files[0] && useImage(fileInput.files[0]),
  });

  // ---------- Imagem copiada ----------

  async function fromClipboard() {
    if (!navigator.clipboard?.read) {
      throw new UserError("Este navegador não permite o botão. Use Ctrl+V nesta janela.");
    }

    let items;
    try {
      items = await navigator.clipboard.read();
    } catch {
      throw new UserError("Sem acesso à área de transferência. Permita ou use Ctrl+V.");
    }

    for (const entry of items) {
      const imageType = entry.types.find((name) => name.startsWith("image/"));
      if (imageType) return resizeCover(await entry.getType(imageType));
    }

    for (const entry of items) {
      if (!entry.types.includes("text/plain")) continue;
      const text = (await (await entry.getType("text/plain")).text()).trim();
      if (/^https?:\/\/\S+$/.test(text)) return fromUrl(text);
    }

    throw new UserError("Não há imagem copiada. Copie uma imagem e tente de novo.");
  }

  // Ctrl+V em qualquer ponto da ficha. Texto continua colando no campo.
  function handlePaste(event) {
    if (!node.isConnected) {
      document.removeEventListener("paste", handlePaste);
      return;
    }
    if (!node.closest("dialog").open) return;

    const image = [...(event.clipboardData?.files ?? [])].find((file) =>
      file.type.startsWith("image/")
    );
    if (!image) return;

    event.preventDefault();
    useImage(image);
  }
  document.addEventListener("paste", handlePaste);

  // ---------- Web ----------

  // Dados digitados na ficha, mesmo que ainda não salvos.
  function currentDetails() {
    const { elements } = node.closest("form");
    return Object.fromEntries(
      ["title", "originalTitle", "year", TYPES[type].creator].map((name) => [
        name,
        elements[name]?.value.trim() ?? "",
      ])
    );
  }

  async function search() {
    const details = currentDetails();
    if (!details.title) {
      status.textContent = "Preencha o título para buscar.";
      return;
    }

    const current = ++request;
    results.replaceChildren();
    status.textContent = "Buscando capas...";

    let covers = [];
    let message;
    try {
      covers = await searchCovers(type, details);
      message = covers.length ? "Toque em uma capa para usar." : "Nenhuma capa encontrada.";
    } catch (error) {
      console.warn("Busca de capas falhou:", error);
      message = "Não foi possível buscar agora. Verifique a conexão.";
    }
    if (current !== request) return;

    status.textContent = message;
    results.replaceChildren(
      ...covers.map((found) =>
        el(
          "button",
          {
            type: "button",
            className: "cover-result",
            title: found.label,
            "aria-label": `Usar capa: ${found.label}`,
            onclick: () => choose(() => fromUrl(found.image, found.thumbnail)),
          },
          el("img", { src: found.thumbnail, alt: "", referrerPolicy: "no-referrer" })
        )
      ),
      el(
        "a",
        {
          className: "small-button",
          href: imageSearchUrl(type, details),
          target: "_blank",
          rel: "noreferrer",
        },
        "Procurar no Google Imagens ↗"
      ),
      el(
        "p",
        { className: "cover-status" },
        "No Google, copie a imagem que quiser, volte aqui e use “Colar imagem”."
      )
    );
  }

  // ---------- Página do PDF ----------

  function createPdfPageOption() {
    const pageInput = el("input", {
      type: "text",
      inputMode: "numeric",
      name: "coverPage",
      value: "1",
      "aria-label": "Página do PDF para usar como capa",
      onkeydown(event) {
        if (event.key !== "Enter") return;
        event.preventDefault(); // não salva a ficha
        usePage();
      },
    });

    const usePage = () =>
      choose(async () => {
        const { file } = await getBook(item.id);
        return generateCover(file, Number(pageInput.value));
      }, "Não foi possível usar essa página.");

    return el(
      "div",
      { className: "cover-page" },
      el("span", {}, "Página do PDF"),
      pageInput,
      button("Usar página", usePage)
    );
  }

  const node = el(
    "div",
    { className: "cover-picker" },
    preview,
    el(
      "div",
      { className: "cover-options" },
      el(
        "div",
        { className: "book-actions" },
        button("Buscar na web", search),
        button("Colar imagem", () => choose(fromClipboard))
      ),
      item?.hasFile ? createPdfPageOption() : null,
      fileInput,
      status
    ),
    results
  );

  /** Capa da obra encontrada na busca de dados. Nunca troca uma já escolhida. */
  function suggest(urls) {
    if (item?.cover || (cover && !isSuggestion)) return;

    cover = null;
    preview.hidden = true;
    if (urls.length) choose(() => fromUrl(...urls), UNREADABLE, search);
    else search();
    isSuggestion = true;
  }

  if (item?.cover) {
    showPreview(item.cover);
    preview.alt = "Capa atual";
  }

  return {
    node,
    suggest,
    /** Nova capa, ou null para manter a atual. Espera a que estiver carregando. */
    async read() {
      await pending;
      return cover;
    },
  };
}
