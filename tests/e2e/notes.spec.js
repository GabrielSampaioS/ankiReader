const { test, expect } = require("@playwright/test");
const {
  pdfFile,
  importPdf,
  openFirstBook,
  expectRenderedPage,
} = require("../helpers/e2e-helpers");

const LINE = [{ str: "The quick brown fox", x: 150, y: 500 }];
const field = (page, name) => page.locator(`#notes-form [name="${name}"]`);
const notes = (page) => page.locator("#notes-list .note-text");
const openNotes = (page) => page.getByRole("button", { name: "Notas de" }).click();

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("adicionar, editar e excluir registros, que sobrevivem ao recarregar", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf"));
  await openNotes(page);
  await expect(page.locator("#notes-empty")).toBeVisible();

  await field(page, "text").fill("Primeira <b>ideia</b>");
  await page.locator("#notes-save").click();
  await expect(notes(page)).toHaveText(["Primeira <b>ideia</b>"]); // texto puro

  await field(page, "kind").selectOption("quote");
  await field(page, "text").fill("Uma frase");
  await field(page, "place").fill("7");
  await page.locator("#notes-save").click();
  await expect(notes(page)).toHaveText(["Uma frase", "Primeira <b>ideia</b>"]);
  await expect(page.locator(".note-meta").first()).toContainText("Citação · p. 7");

  await page.reload();
  await openNotes(page);

  await page.locator(".note").first().getByRole("button", { name: "Editar" }).click();
  await field(page, "text").fill("Frase corrigida");
  await page.locator("#notes-save").click();
  await expect(notes(page)).toHaveText(["Frase corrigida", "Primeira <b>ideia</b>"]);

  page.once("dialog", (d) => d.accept());
  await page.locator(".note").last().getByRole("button", { name: "Excluir" }).click();
  await expect(notes(page)).toHaveText(["Frase corrigida"]);
});

test("cada livro mostra só os próprios registros", async ({ page }) => {
  await importPdf(page, pdfFile("um.pdf"));
  await importPdf(page, pdfFile("dois.pdf"));

  await page.getByRole("button", { name: "Notas de um" }).click();
  await field(page, "text").fill("do um");
  await page.locator("#notes-save").click();
  await expect(notes(page)).toHaveText(["do um"]);
  await page.locator("#notes-close").click();

  await page.getByRole("button", { name: "Notas de dois" }).click();
  await expect(page.locator("#notes-empty")).toBeVisible();
  await expect(notes(page)).toHaveCount(0);
});

test("no leitor, Anotar traz o trecho selecionado e a página", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf", { pages: 3, text: LINE }));
  await openFirstBook(page);
  await page.locator("#next-button").click();
  await expect(page.locator("#page-input")).toHaveValue("2");

  const line = page.locator("#text-layer span", { hasText: "quick" });
  await line.click({ clickCount: 3 });
  await page.locator("#annotate-button").click();

  await expect(field(page, "kind")).toHaveValue("quote");
  await expect(field(page, "text")).toHaveValue("The quick brown fox");
  await expect(field(page, "place")).toHaveValue("2");

  await page.locator("#notes-save").click();
  await expect(notes(page)).toHaveText(["The quick brown fox"]);

  // A citação aparece destacada só na página dela.
  const highlighted = () =>
    page.evaluate(() =>
      [...(CSS.highlights.get("saved-quote") ?? [])].map((range) => range.toString())
    );
  await expect.poll(highlighted).toEqual(["The quick brown fox"]);

  // As setas não viram a página por trás do diálogo.
  await page.locator("#notes-save").focus();
  await page.keyboard.press("ArrowRight");
  await page.locator("#notes-close").click();
  await expect(page.locator("#page-input")).toHaveValue("2");

  await page.locator("#next-button").click();
  await expect.poll(highlighted).toEqual([]);
  await page.locator("#prev-button").click();
  await expect.poll(highlighted).toEqual(["The quick brown fox"]);
});

test("sem seleção, Anotar abre uma anotação vazia na página atual", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf", { pages: 3 }));
  await openFirstBook(page);
  await expectRenderedPage(expect, page, 1);
  await page.locator("#annotate-button").click();

  await expect(field(page, "kind")).toHaveValue("note");
  await expect(field(page, "text")).toHaveValue("");
  await expect(field(page, "place")).toHaveValue("1");
});
