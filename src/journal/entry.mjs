// Regras do diário. Funções puras (sem DOM).

import { UserError } from "../shared/user-error.mjs";

export const JOURNAL_KINDS = {
  thought: "Pensamento livre",
  reflection: "Reflexão sobre uma obra",
  idea: "Ideia",
  discovery: "Descoberta",
  experience: "Experiência ou aprendizado",
  quote: "Frase ou citação",
};

export function normalizeEntry({ title, date, kind, text, itemIds }) {
  const entry = {
    title: String(title ?? "").trim(),
    date: String(date ?? "").trim(),
    kind,
    text: String(text ?? "").trim(),
    itemIds: itemIds ?? [],
  };

  if (!entry.title) throw new UserError("Dê um título ao registro.");
  if (!entry.date) throw new UserError("Informe a data.");
  if (!Object.hasOwn(JOURNAL_KINDS, kind)) throw new UserError("Escolha o tipo.");

  return entry;
}

/** Da data mais recente para a mais antiga; no mesmo dia, o último escrito antes. */
export function sortEntries(entries) {
  return [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt
  );
}
