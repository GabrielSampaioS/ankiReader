/** Data local como "AAAA-MM-DD", o formato de <input type="date">. */
export function toDateString(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** "2026-02-03" vira "03/02/2026". Sem Date, para o fuso não mudar o dia. */
export function formatDate(value) {
  return value.split("-").reverse().join("/");
}

/** "2026-02-03" vira "fevereiro de 2026". */
export function formatMonth(value) {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}
