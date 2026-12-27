// Citações e anotações de uma obra (diálogo): escrever, editar e excluir.

import { normalizeNote } from "./note.mjs";
import { TYPES } from "/src/catalog/types.mjs";
import { STORES } from "/src/storage/database.js";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  getRecords,
  getNotes,
} from "/src/storage/record-storage.js";
import { el, button } from "/src/shared/dom.js";
import { formatDate } from "/src/shared/dates.mjs";
import { UserError } from "/src/shared/user-error.mjs";
import { guardDialog } from "/src/shared/discard-guard.js";

export function createNotesDialog({ onSaved = () => {} } = {}) {
  const dialog = document.getElementById("notes-dialog");
  const form = document.getElementById("notes-form");
  const heading = document.getElementById("notes-heading");
  const list = document.getElementById("notes-list");
  const emptyMessage = document.getElementById("notes-empty");
  const errorMessage = document.getElementById("notes-error");
  const saveButton = document.getElementById("notes-save");
  const fields = form.elements;
  const placeLabel = document.getElementById("notes-place-label");
  const journal = document.getElementById("notes-journal");
  const guard = guardDialog(dialog, form);

  let item = null;
  let editingId = null;
  let defaults = {};

  /** `initial` preenche a primeira anotação (ex.: trecho e página do leitor). */
  async function open(target, { kind = "note", text = "", place = "" } = {}) {
    const { noteKinds, placeLabel: label } = TYPES[target.type];

    item = target;
    defaults = { kind, place };
    heading.textContent = target.title;
    placeLabel.textContent = label;
    fields.kind.replaceChildren(
      ...Object.entries(noteKinds).map(([value, name]) => new Option(name, value))
    );
    // Não mostra as notas da obra anterior enquanto carrega as desta.
    list.replaceChildren();
    journal.replaceChildren();
    emptyMessage.hidden = true;

    fill({ kind, text, place });
    if (!dialog.open) dialog.showModal();
    fields.text.focus();

    try {
      await renderList();
    } catch (error) {
      console.error("Erro ao carregar anotações:", error);
      errorMessage.textContent = "Não foi possível carregar as anotações.";
    }
  }

  function fill({ id = null, kind, text = "", place }) {
    editingId = id;
    fields.kind.value = kind;
    fields.text.value = text;
    fields.place.value = place ?? "";
    errorMessage.textContent = "";
    saveButton.textContent = id ? "Salvar alteração" : "Adicionar";
    guard.reset();
  }

  async function renderList() {
    const target = item;
    const [notes, entries] = await Promise.all([
      getNotes(target.id),
      getRecords(STORES.journal),
    ]);
    if (target !== item) return;

    const related = entries.filter((entry) => entry.itemIds.includes(target.id));

    emptyMessage.hidden = notes.length > 0;
    list.replaceChildren(...notes.map(createItem));
    journal.replaceChildren(
      ...(related.length ? [el("h3", {}, "No diário")] : []),
      ...related.map((entry) =>
        el("p", { className: "note-meta" }, `${formatDate(entry.date)} · ${entry.title}`)
      )
    );
  }

  function createItem(note) {
    const { noteKinds, placePrefix } = TYPES[item.type];
    const meta = [
      noteKinds[note.kind],
      note.place && placePrefix + note.place,
      new Date(note.createdAt).toLocaleDateString("pt-BR"),
    ];

    return el(
      "li",
      { className: `note note-${note.kind}` },
      el(note.kind === "quote" ? "blockquote" : "p", { className: "note-text" }, note.text),
      el("p", { className: "note-meta" }, meta.filter(Boolean).join(" · ")),
      el(
        "div",
        { className: "note-actions" },
        button("Editar", () => edit(note)),
        button("Excluir", () => remove(note))
      )
    );
  }

  function edit(note) {
    if (!guard.mayClose()) return;
    fill(note);
    fields.text.focus();
  }

  async function remove(note) {
    if (!confirm("Excluir este registro? Não é possível desfazer.")) return;

    try {
      await deleteRecord(STORES.notes, note.id);
      // Era o registro em edição: não há mais o que alterar.
      if (editingId === note.id) fill(defaults);
      await renderList();
      onSaved();
    } catch (error) {
      console.error("Erro ao excluir anotação:", error);
      errorMessage.textContent = "Não foi possível excluir.";
    }
  }

  async function save(event) {
    event.preventDefault();
    errorMessage.textContent = "";

    let note;
    try {
      note = normalizeNote(item.type, {
        kind: fields.kind.value,
        text: fields.text.value,
        place: fields.place.value,
      });
    } catch (error) {
      if (!(error instanceof UserError)) throw error;
      errorMessage.textContent = error.message;
      return;
    }

    saveButton.disabled = true;

    try {
      if (editingId) await updateRecord(STORES.notes, editingId, note);
      else await createRecord(STORES.notes, { ...note, itemId: item.id });

      fill(defaults);
      await renderList();
      onSaved();
    } catch (error) {
      console.error("Erro ao salvar anotação:", error);
      errorMessage.textContent = "Não foi possível salvar.";
    } finally {
      saveButton.disabled = false;
    }
  }

  form.addEventListener("submit", save);
  document.getElementById("notes-close").addEventListener("click", guard.close);

  return { open };
}
