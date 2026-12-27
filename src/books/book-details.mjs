// Ficha do livro: campos, status e validação. Funções puras (sem DOM),
// testáveis com `node --test`.

export const STATUS_LABELS = {
  want: "Quero ler",
  reading: "Lendo",
  finished: "Concluído",
  paused: "Pausado",
  abandoned: "Abandonado",
};

/** Título inicial de um PDF importado: o nome do arquivo sem a extensão. */
export function titleFromFileName(name) {
  return name.replace(/\.pdf$/i, "").trim() || name;
}

/** Data local como "AAAA-MM-DD", o formato de <input type="date">. */
export function toDateString(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Converte os textos do formulário nos valores gravados. Vazio vira null.
 * Lança um erro com mensagem para o usuário se algo for inválido.
 */
export function normalizeDetails(input) {
  const text = (value) => String(value ?? "").trim() || null;

  const details = {
    title: text(input.title),
    author: text(input.author),
    publisher: text(input.publisher),
    year: text(input.year) === null ? null : Number(input.year),
    status: input.status,
    startedAt: text(input.startedAt),
    finishedAt: text(input.finishedAt),
  };

  if (!details.title) throw new Error("Informe o título do livro.");

  if (details.year !== null && !Number.isInteger(details.year)) {
    throw new Error("Informe um ano válido.");
  }

  if (!Object.hasOwn(STATUS_LABELS, details.status)) {
    throw new Error("Escolha um status de leitura.");
  }

  // "AAAA-MM-DD" pode ser comparado como texto.
  if (
    details.startedAt &&
    details.finishedAt &&
    details.finishedAt < details.startedAt
  ) {
    throw new Error("A conclusão não pode ser anterior ao início.");
  }

  return details;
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
