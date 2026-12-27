// Citações e anotações ligadas a uma obra. Funções puras (sem DOM).

import { TYPES } from "../catalog/types.mjs";
import { UserError } from "../shared/user-error.mjs";

/**
 * Valida o formulário. `place` é onde o trecho está: página (livro), momento
 * (filme) ou faixa (álbum).
 */
export function normalizeNote(type, { kind, text, place }) {
  const cleanText = String(text ?? "").trim();
  const cleanPlace = String(place ?? "").trim();

  if (!Object.hasOwn(TYPES[type].noteKinds, kind)) {
    throw new UserError("Escolha o tipo.");
  }
  if (!cleanText) throw new UserError("Escreva o texto.");

  if (type === "book" && cleanPlace && !/^[1-9]\d*$/.test(cleanPlace)) {
    throw new UserError("Informe um número de página válido.");
  }

  return { kind, text: cleanText, place: cleanPlace || null };
}
