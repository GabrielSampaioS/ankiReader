// Regras da ficha de uma obra. Funções puras (sem DOM), testáveis com
// `node --test`.

import { TYPES, RATINGS } from "./types.mjs";
import { UserError } from "../shared/user-error.mjs";
import { toDateString } from "../shared/dates.mjs";
import { foldText } from "../shared/text.mjs";

const cleanText = (value) => String(value ?? "").trim() || null;

const PARSERS = {
  text: cleanText,
  date: cleanText,

  year(value) {
    const text = cleanText(value);
    if (text === null) return null;
    if (!/^-?\d{1,4}$/.test(text)) throw new UserError("Informe um ano válido.");
    return Number(text);
  },

  // Datas em ordem, sem vazios nem repetições.
  dates: (value) => [...new Set((value ?? []).filter(Boolean))].sort(),

  genres(value) {
    const byKey = new Map();
    for (const part of String(value ?? "").split(",")) {
      const genre = part.trim();
      const key = genre.toLowerCase();
      if (genre && !byKey.has(key)) byKey.set(key, genre);
    }
    return [...byKey.values()];
  },
};

/**
 * Converte os valores do formulário nos gravados. Vazio vira null (ou lista
 * vazia). Lança UserError se algo for inválido.
 */
export function normalizeDetails(type, input) {
  const { fields, statuses, singular } = TYPES[type];

  const details = Object.fromEntries(
    fields.map(({ name, kind }) => [name, PARSERS[kind](input[name])])
  );

  if (!details.title) throw new UserError(`Informe o título do ${singular}.`);

  if (!Object.hasOwn(statuses, input.status)) {
    throw new UserError("Escolha um status.");
  }

  const rating = cleanText(input.rating) === null ? null : Number(input.rating);
  if (rating !== null && !RATINGS.includes(rating)) {
    throw new UserError("Escolha uma nota válida.");
  }

  // "AAAA-MM-DD" pode ser comparado como texto.
  const { startedAt, finishedAt } = details;
  if (startedAt && finishedAt && finishedAt < startedAt) {
    throw new UserError("A conclusão não pode ser anterior ao início.");
  }

  return { ...details, status: input.status, rating, review: cleanText(input.review) };
}

/** Título inicial de um PDF importado: o nome do arquivo sem a extensão. */
export function titleFromFileName(name) {
  return name.replace(/\.pdf$/i, "").trim() || name;
}

/**
 * Livro depois de chegar a uma página. Passar da primeira página de um livro
 * em "Quero ler" significa que a leitura começou.
 */
export function withProgress(book, page, today = toDateString()) {
  const updated = { ...book, currentPage: page };

  if (book.status === "want" && page > 1) {
    updated.status = "reading";
    updated.startedAt = book.startedAt ?? today;
  }

  return updated;
}

/** A obra tem o texto no título, no título original ou no autor? "sertao" acha "Sertão". */
export function matchesText(item, text) {
  const values = [item.title, item.originalTitle, item[TYPES[item.type].creator]];
  const query = foldText(text).trim();
  return values.some((value) => foldText(value).includes(query));
}

/** Ordenações da coleção. Obras sem o dado ficam no fim. */
export const SORTS = {
  recent: { label: "Adicionados por último", compare: (a, b) => b.createdAt - a.createdAt },
  title: { label: "Título", compare: (a, b) => a.title.localeCompare(b.title, "pt-BR") },
  rating: { label: "Melhor avaliados", compare: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) },
  year: {
    label: "Ano mais recente",
    compare: (a, b) => (b.year ?? -Infinity) - (a.year ?? -Infinity) || 0,
  },
};
