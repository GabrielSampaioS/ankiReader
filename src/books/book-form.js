// Ficha do livro (diálogo): cadastro manual e edição.

import { STATUS_LABELS, normalizeDetails, toDateString } from "./book-details.mjs";
import { createBook, updateBook } from "/src/storage/book-storage.js";
import { resizeCover } from "/src/reader/cover-generator.js";

const FIELDS = [
  "title", "author", "publisher", "year", "status", "startedAt", "finishedAt",
];

export function createBookForm({ onSaved }) {
  const dialog = document.getElementById("book-dialog");
  const form = document.getElementById("book-form");
  const heading = document.getElementById("book-form-heading");
  const errorMessage = document.getElementById("book-form-error");
  const saveButton = document.getElementById("book-form-save");
  const fields = form.elements;

  let editingId = null;

  for (const [value, label] of Object.entries(STATUS_LABELS)) {
    fields.status.append(new Option(label, value));
  }

  /** Abre a ficha de um livro ou, sem argumento, um cadastro novo. */
  function open(book = null) {
    editingId = book?.id ?? null;
    form.reset();
    errorMessage.textContent = "";
    heading.textContent = book ? "Ficha do livro" : "Adicionar livro";

    if (book) {
      for (const name of FIELDS) fields[name].value = book[name] ?? "";
    }

    dialog.showModal();
  }

  // Ao mudar o status de um livro já cadastrado, sugere a data de hoje. Em um
  // cadastro novo não: muitas vezes é um livro lido há anos.
  function suggestDate() {
    if (!editingId) return;

    const field = { reading: "startedAt", finished: "finishedAt" }[
      fields.status.value
    ];
    if (field && !fields[field].value) fields[field].value = toDateString();
  }

  async function save(event) {
    event.preventDefault();
    errorMessage.textContent = "";

    let details;
    let cover;

    try {
      details = normalizeDetails(
        Object.fromEntries(FIELDS.map((name) => [name, fields[name].value]))
      );
    } catch (error) {
      errorMessage.textContent = error.message;
      return;
    }

    saveButton.disabled = true; // evita cadastrar duas vezes

    try {
      const image = fields.cover.files[0];

      if (image) {
        try {
          cover = await resizeCover(image);
        } catch {
          errorMessage.textContent = "Não foi possível ler a imagem da capa.";
          return;
        }
      }

      const isNew = !editingId;
      if (isNew) await createBook(details, cover);
      else await updateBook(editingId, details, cover);

      dialog.close();
      await onSaved({ isNew });
    } catch (error) {
      console.error("Erro ao salvar livro:", error);
      errorMessage.textContent = "Não foi possível salvar o livro.";
    } finally {
      saveButton.disabled = false;
    }
  }

  form.addEventListener("submit", save);
  fields.status.addEventListener("change", suggestDate);
  document
    .getElementById("book-form-cancel")
    .addEventListener("click", () => dialog.close());

  return { open };
}
