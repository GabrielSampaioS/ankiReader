/** Texto para comparar em filtros: sem acentos nem maiúsculas. */
export function foldText(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
