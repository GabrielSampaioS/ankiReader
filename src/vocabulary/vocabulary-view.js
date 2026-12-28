// Vocabulário: palavras guardadas durante a leitura, com a frase original.

import { STORES } from "/src/storage/database.js";
import { updateRecord, deleteRecord, getRecords } from "/src/storage/record-storage.js";
import { getItems } from "/src/storage/item-storage.js";
import { buildCard, buildImportFile } from "/src/anki/card.mjs";
import { downloadText } from "/src/shared/download.js";
import { dictionaryLinks } from "./dictionaries.mjs";
import { el, button } from "/src/shared/dom.js";
import { UserError } from "/src/shared/user-error.mjs";

export function createVocabularyView({ dialog, onSaved }) {
  const list = document.getElementById("word-list");
  const emptyMessage = document.getElementById("words-empty");
  const exportButton = document.getElementById("words-export");
  let words = [];

  exportButton.addEventListener("click", () => {
    const cards = words.map((word) =>
      buildCard({ selected: word.front, back: word.back, context: word.context })
    );
    downloadText(buildImportFile(cards), "vocabulario-anki.txt");
  });

  async function show() {
    const [records, books] = await Promise.all([
      getRecords(STORES.words),
      getItems(["book"]),
    ]);
    const titleById = new Map(books.map((book) => [book.id, book.title]));

    words = records;
    emptyMessage.classList.toggle("hidden", words.length > 0);
    exportButton.classList.toggle("hidden", words.length === 0);
    list.replaceChildren(...words.map((word) => createWord(word, titleById.get(word.itemId))));
  }

  function createWord(word, bookTitle) {
    return el(
      "li",
      { className: "note" },
      el("h3", { className: "word-front", lang: "en" }, word.front),
      word.back ? el("p", { className: "word-back" }, word.back) : null,
      word.context ? el("p", { className: "note-text", lang: "en" }, word.context) : null,
      el("p", { className: "note-meta" }, [bookTitle, `p. ${word.page}`].filter(Boolean).join(" · ")),
      el(
        "div",
        { className: "note-actions" },
        button("Editar", () => open(word), { "aria-label": `Editar ${word.front}` }),
        ...createDictionaryLinks(word.front)
      )
    );
  }

  function open(word) {
    dialog.open({
      title: "Palavra",
      fields: [
        { name: "front", label: "Palavra ou expressão", kind: "text", wide: true },
        { name: "back", label: "Significado ou tradução", kind: "textarea", rows: 3, wide: true },
        { name: "context", label: "Frase original", kind: "textarea", rows: 3, wide: true },
      ],
      values: word,
      async onSave({ front, back, context }) {
        const data = { front: front.trim(), back: back.trim(), context: context.trim() };
        if (!data.front) throw new UserError("Informe a palavra.");
        await updateRecord(STORES.words, word.id, data);
        await onSaved();
      },
      remove: {
        label: "Excluir palavra",
        message: `Excluir “${word.front}” do vocabulário? Não é possível desfazer.`,
        async run() {
          await deleteRecord(STORES.words, word.id);
          await onSaved();
        },
      },
    });
  }

  return { show };
}

/** Links externos: nada é consultado até o usuário tocar em um deles. */
export function createDictionaryLinks(text) {
  return dictionaryLinks(text).map(({ label, url }) =>
    el("a", { href: url, target: "_blank", rel: "noreferrer", className: "small-button" }, label)
  );
}
