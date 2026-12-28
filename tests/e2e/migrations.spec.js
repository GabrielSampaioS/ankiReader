const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf, seedDatabase, dumpDatabase } = require("../helpers/e2e-helpers");

// Quem já usa o app tem um banco de alguma versão anterior. Ao criar uma
// migração, acrescente aqui um banco da versão que deixou de ser a atual.
// Não mude os que já existem: eles são retratos do que está nos navegadores.

const V1_BOOK = { id: "book-1", name: "antigo.pdf", currentPage: 3, createdAt: 10 };
const BINARIES = {
  files: { records: [["book-1", { blob: "pdf" }]] },
  covers: { records: [["book-1", { blob: "capa" }]] },
};
const V3_BOOK = {
  ...V1_BOOK,
  title: "Título meu", author: "Autora", publisher: null, year: 1899,
  status: "paused", startedAt: "2026-01-02", finishedAt: null,
};

const OLD_DATABASES = {
  1: {
    books: {
      keyPath: "id",
      records: [{ ...V1_BOOK, file: { blob: "pdf" }, cover: { blob: "capa" } }],
    },
  },
  2: { books: { keyPath: "id", records: [V1_BOOK] }, ...BINARIES },
  3: { books: { keyPath: "id", records: [V3_BOOK] }, ...BINARIES },
};

const EXPECTED = {
  1: { title: "antigo", status: "reading", author: null },
  2: { title: "antigo", status: "reading", author: null },
  3: { title: "Título meu", status: "paused", author: "Autora", year: 1899, startedAt: "2026-01-02" },
};

for (const [version, stores] of Object.entries(OLD_DATABASES)) {
  test(`banco da versão ${version} chega à atual igual a um novo, sem perder dados`, async ({ page, browser }) => {
    await seedDatabase(page, Number(version), stores);
    await page.goto("/");
    await expect(page.locator(".book-name")).toHaveText(EXPECTED[version].title);
    const migrated = await dumpDatabase(page);

    // Um banco criado do zero, em outro navegador, é a referência.
    const other = await browser.newContext();
    const fresh = await other.newPage();
    await fresh.goto("/");
    await importPdf(fresh, pdfFile("novo.pdf"));
    const reference = await dumpDatabase(fresh);
    await other.close();

    expect(migrated.version).toBe(reference.version);
    expect(migrated.schema).toEqual(reference.schema);

    const [book] = migrated.records.books;
    expect(Object.keys(book).sort()).toEqual(Object.keys(reference.records.books[0]).sort());
    expect(book).toMatchObject({
      id: "book-1", name: "antigo.pdf", currentPage: 3, createdAt: 10, ...EXPECTED[version],
    });

    const content = await page.evaluate(async () => {
      const { getBook } = await import("/src/storage/book-storage.js");
      const { file, cover } = await getBook("book-1");
      return [await file.text(), await cover.text()];
    });
    expect(content).toEqual(["pdf", "capa"]);
  });
}

test("a versão atual do banco tem teste para todas as anteriores", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#empty-message")).toBeVisible();
  const { version } = await dumpDatabase(page);

  const tested = Object.keys(OLD_DATABASES).map(Number);
  expect(tested, "acrescente a versão anterior em OLD_DATABASES").toEqual(
    Array.from({ length: version - 1 }, (_, i) => i + 1)
  );
});
