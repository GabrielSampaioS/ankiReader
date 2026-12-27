// Formulário em diálogo, montado a partir de uma lista de campos. Serve à
// ficha das obras, ao diário, às listas e ao vocabulário.

import { el, button } from "./dom.js";
import { guardDialog } from "./discard-guard.js";
import { UserError } from "./user-error.mjs";
import { createItemPicker } from "./item-picker.js";

// Cada tipo de campo devolve o elemento e como ler o valor.
const CONTROLS = {
  text: (field, value) => inputControl({ type: "text", value: value ?? "" }, field),
  year: (field, value) =>
    inputControl({ type: "text", inputMode: "numeric", value: value ?? "" }, field),
  genres: (field, value) =>
    inputControl({ type: "text", value: (value ?? []).join(", ") }, field),
  date: (field, value) => inputControl({ type: "date", value: value ?? "" }, field),

  textarea(field, value) {
    const node = el("textarea", { name: field.name, rows: field.rows ?? 5, value: value ?? "" });
    return { node, read: () => node.value };
  },

  select(field, value) {
    const node = el(
      "select",
      { name: field.name },
      ...field.options.map(([key, label]) => new Option(label, key))
    );
    node.value = String(value ?? field.options[0][0]);
    return { node, read: () => node.value };
  },

  image(field) {
    const node = el("input", { type: "file", name: field.name, accept: "image/*" });
    return { node, read: () => node.files[0] ?? null };
  },

  dates(field, value) {
    const inputs = el("div", { className: "date-list" });
    const add = (date = "") =>
      inputs.append(
        el("input", { type: "date", name: field.name, value: date, "aria-label": field.label })
      );

    (value?.length ? value : [""]).forEach((date) => add(date));

    return {
      node: el("div", {}, inputs, button("+ Outra data", () => add())),
      read: () => [...inputs.children].map((input) => input.value),
    };
  },

  items(field, value) {
    const picker = createItemPicker(field.items, value ?? []);
    return { node: picker.node, read: picker.read };
  },
};

function inputControl(props, field) {
  const node = el("input", { name: field.name, autocomplete: "off", ...props });
  return { node, read: () => node.value };
}

// Vários controles: o rótulo não pode ser um <label> único.
const GROUP_KINDS = new Set(["dates", "items"]);

export function createFormDialog() {
  const dialog = document.getElementById("form-dialog");
  const form = document.getElementById("record-form");
  const heading = document.getElementById("form-heading");
  const fieldsBox = document.getElementById("form-fields");
  const errorMessage = document.getElementById("form-error");
  const saveButton = document.getElementById("form-save");
  const deleteButton = document.getElementById("form-delete");
  const guard = guardDialog(dialog, form);

  let current = null;
  let controls = {};

  /**
   * @param {object} options
   * @param {string} options.title
   * @param {object[]} options.fields { name, label, kind, wide?, ... }
   * @param {object} [options.values]
   * @param {(values: object) => Promise} options.onSave UserError vira mensagem
   * @param {{ label, message, run }} [options.remove] botão de excluir
   * @param {(name: string, form: HTMLFormElement) => void} [options.onChange]
   */
  function open(options) {
    current = options;
    controls = {};
    heading.textContent = options.title;
    errorMessage.textContent = "";
    deleteButton.hidden = !options.remove;
    deleteButton.textContent = options.remove?.label ?? "";

    fieldsBox.replaceChildren(
      ...options.fields.map((field) => {
        const control = CONTROLS[field.kind](field, options.values?.[field.name]);
        controls[field.name] = control;

        const isGroup = GROUP_KINDS.has(field.kind);
        return el(
          isGroup ? "div" : "label",
          {
            className: `field${field.wide ? " wide" : ""}`,
            role: isGroup ? "group" : null,
            "aria-label": isGroup ? field.label : null,
          },
          el("span", { className: "field-label" }, field.label),
          control.node
        );
      })
    );

    guard.reset();
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  // Executa uma ação com o botão travado, para não gravar duas vezes.
  async function run(action, failure) {
    errorMessage.textContent = "";
    saveButton.disabled = true;

    try {
      await action();
    } catch (error) {
      if (!(error instanceof UserError)) console.error(failure, error);
      errorMessage.textContent = error instanceof UserError ? error.message : failure;
    } finally {
      saveButton.disabled = false;
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (saveButton.disabled) return;

    run(async () => {
      const values = Object.fromEntries(
        Object.entries(controls).map(([name, control]) => [name, control.read()])
      );
      await current.onSave(values);
      dialog.close();
    }, "Não foi possível salvar.");
  });

  deleteButton.addEventListener("click", () => {
    if (!confirm(current.remove.message)) return;

    run(async () => {
      await current.remove.run();
      dialog.close();
    }, "Não foi possível excluir.");
  });

  form.addEventListener("change", (event) => current.onChange?.(event.target.name, form));
  document.getElementById("form-cancel").addEventListener("click", guard.close);

  return { open };
}
