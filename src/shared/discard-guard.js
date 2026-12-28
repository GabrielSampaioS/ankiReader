/**
 * Impede que Esc ou "Cancelar" descartem um texto sem confirmação.
 * Devolve `mayClose()` e `close()` (perguntam se houver alterações) e
 * `reset()` (nada a perder).
 */
export function guardDialog(dialog, form) {
  let dirty = false;

  const mayClose = () => !dirty || confirm("Descartar o que não foi salvo?");

  form.addEventListener("input", () => {
    dirty = true;
  });

  dialog.addEventListener("cancel", (event) => {
    // Fechar o seletor de arquivos também dispara "cancel" e chega até aqui.
    if (event.target === dialog && !mayClose()) event.preventDefault();
  });

  return {
    mayClose,
    close() {
      if (mayClose()) dialog.close();
    },
    reset() {
      dirty = false;
    },
  };
}
