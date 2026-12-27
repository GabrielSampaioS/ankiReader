const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf, dumpDatabase, seedDatabase } = require("../helpers/e2e-helpers");

// Quando algo dá errado, o usuário não pode perder o que escreveu nem ficar
// com dados pela metade.

const field = (page, name) => page.locator(`#record-form [name="${name}"]`);

/** Faz as gravações em uma store falharem, como um disco cheio ou corrompido. */
function breakStore(page, name) {
  return page.evaluate((name) => {
    for (const method of ["add", "put", "delete"]) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function (...args) {
        if (this.name === name && window.brokenStore) throw new Error("falha simulada");
        return original.apply(this, args);
      };
    }
    window.brokenStore = true;
  }, name);
}
const repairStore = (page) => page.evaluate(() => (window.brokenStore = false));

test("falha no meio da gravação não deixa um livro pela metade", async ({ page }) => {
  await page.goto("/");
  await breakStore(page, "covers");

  page.once("dialog", (d) => d.accept()); // aviso de importação
  await Promise.all([
    page.waitForEvent("dialog"),
    page.locator("#file-input").setInputFiles(pdfFile("livro.pdf")),
  ]);

  const { records } = await dumpDatabase(page);
  expect(records.books).toEqual([]);
  expect(records.files).toEqual([]);
});

test("falha ao excluir mantém o livro inteiro", async ({ page }) => {
  await page.goto("/");
  await importPdf(page, pdfFile("livro.pdf"));
  await breakStore(page, "files");

  await page.getByRole("button", { name: "Ficha de" }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator("#form-error")).toHaveText("Não foi possível excluir.");

  const { records } = await dumpDatabase(page);
  expect(records.books).toHaveLength(1);
  expect(records.files).toHaveLength(1);
  expect(records.covers).toHaveLength(1);
});

test("se salvar falha, a ficha continua aberta com o texto e dá para tentar de novo", async ({ page }) => {
  await page.goto("/");
  await page.locator("#add-button").click();
  await field(page, "title").fill("Livro");
  await field(page, "review").fill("Uma resenha longa");

  await breakStore(page, "books");
  await page.locator("#form-save").click();
  await expect(page.locator("#form-error")).toHaveText("Não foi possível salvar.");
  await expect(field(page, "review")).toHaveValue("Uma resenha longa");

  await repairStore(page);
  await page.locator("#form-save").click();
  await expect(page.locator(".book-name")).toHaveText(["Livro"]);
});

test("se guardar uma nota falha, o texto continua no campo", async ({ page }) => {
  await page.goto("/");
  await importPdf(page, pdfFile("livro.pdf"));
  await breakStore(page, "notes");
  await page.getByRole("button", { name: "Notas de" }).click();
  const text = page.locator('#notes-form [name="text"]');
  await text.fill("Não me perca");
  await page.locator("#notes-save").click();
  await expect(page.locator("#notes-error")).toHaveText("Não foi possível salvar.");
  await expect(text).toHaveValue("Não me perca");
});

test("PDF guardado que não abre avisa e volta para a biblioteca", async ({ page }) => {
  await seedDatabase(page, 2, {
    books: { keyPath: "id", records: [{ id: "book-1", name: "ruim.pdf", currentPage: 1, createdAt: 1 }] },
    files: { records: [["book-1", { blob: "isto não é um pdf" }]] },
    covers: { records: [] },
  });
  await page.goto("/");

  const [warning] = await Promise.all([
    page.waitForEvent("dialog").then(async (d) => {
      const message = d.message();
      await d.accept();
      return message;
    }),
    page.locator(".book-open").click(),
  ]);
  expect(warning).toContain("Não foi possível abrir");
  await expect(page.locator("#reader")).toBeHidden();
  await expect(page.locator(".book-name")).toHaveText("ruim");
});
