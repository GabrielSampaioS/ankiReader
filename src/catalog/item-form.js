// Ficha de uma obra: cadastro e edição.

import { TYPES, RATINGS, formatRating } from "./types.mjs";
import { normalizeDetails } from "./item-details.mjs";
import { createItem, updateItem, deleteItem } from "/src/storage/item-storage.js";
import { resizeCover } from "/src/reader/cover-generator.js";
import { UserError } from "/src/shared/user-error.mjs";
import { toDateString } from "/src/shared/dates.mjs";

export function createItemForm({ dialog, onSaved, onDeleted }) {
  /** Abre a ficha de uma obra ou, sem `item`, um cadastro novo. */
  function open(type, item = null) {
    const { singular, fields, statuses, statusDates } = TYPES[type];

    dialog.open({
      title: item ? `Ficha do ${singular}` : `Adicionar ${singular}`,
      fields: [
        ...fields,
        { name: "status", label: "Status", kind: "select", options: Object.entries(statuses) },
        {
          name: "rating",
          label: "Avaliação",
          kind: "select",
          options: [["", "Sem nota"], ...RATINGS.map((r) => [r, formatRating(r)])],
        },
        {
          name: "review",
          label: `Resenha: o que este ${singular} significou para você`,
          kind: "textarea",
          wide: true,
        },
        { name: "cover", label: "Imagem da capa (opcional)", kind: "image", wide: true },
      ],
      values: item ?? {},

      // Ao mudar o status de uma obra já cadastrada, sugere a data de hoje. Em
      // um cadastro novo não: muitas vezes é algo lido ou visto há anos.
      onChange(name, form) {
        if (!item || name !== "status") return;

        const dateField = statusDates[form.elements.status.value];
        if (!dateField) return;

        const inputs = [...form.querySelectorAll(`[name="${dateField}"]`)];
        if (inputs.every((input) => !input.value)) inputs[0].value = toDateString();
      },

      async onSave({ cover: image, ...values }) {
        const details = normalizeDetails(type, values);
        const cover = image ? await readCover(image) : undefined;

        if (item) await updateItem(type, item.id, details, cover);
        else await createItem(type, details, cover);

        await onSaved({ isNew: !item });
      },

      remove: item && {
        label: `Excluir ${singular}`,
        message:
          `Excluir “${item.title}”? A ficha, a capa, a resenha, as citações e as ` +
          `anotações${item.hasFile ? " e o PDF" : ""} serão apagados. ` +
          "Não é possível desfazer.",
        async run() {
          await deleteItem(type, item.id);
          await onDeleted();
        },
      },
    });
  }

  return { open };
}

async function readCover(image) {
  try {
    return await resizeCover(image);
  } catch {
    throw new UserError("Não foi possível ler a imagem da capa.");
  }
}
