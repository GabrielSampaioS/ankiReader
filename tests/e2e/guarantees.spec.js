const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf, openFirstBook, collectErrors } = require("../helpers/e2e-helpers");

// Promessas do projeto que qualquer mudança futura deve manter.

const SECTIONS = ["livros", "filmes", "musica", "diario", "listas", "vocabulario"];
const HTML = '<img src=x onerror="window.hacked=1">';

/** Um pouco de tudo no acervo, com textos longos ou perigosos. */
async function fillCollection(page, text) {
  await page.evaluate(async (text) => {
    const { createItem } = await import("/src/storage/item-storage.js");
    const { createRecord } = await import("/src/storage/record-storage.js");
    const { normalizeDetails } = await import("/src/catalog/item-details.mjs");

    const itemIds = [];
    for (const [type, creator] of [["book", "author"], ["movie", "director"], ["album", "artist"]]) {
      const details = normalizeDetails(type, { title: text, [creator]: text, status: "want", review: text });
      const item = await createItem(type, details);
      itemIds.push(item.id);
      await createRecord("notes", { itemId: item.id, kind: "quote", text, place: "1" });
    }
    await createRecord("journal", { title: text, date: "2026-01-01", kind: "idea", text, itemIds });
    await createRecord("lists", { title: text, description: text, itemIds });
    await createRecord("words", { front: text, back: text, context: text, itemId: itemIds[0], page: 1 });
  }, text);
}

async function visit(page, section) {
  await page.goto(`/#${section}`);
  await expect(page.locator(`#main-nav a[href="#${section}"]`)).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".view:not(.hidden) :is(.book-name, .journal-entry, .word-front)").first()).toBeVisible();
}

test("privacidade: usar o app não faz nenhuma requisição para fora", async ({ page, baseURL }) => {
  const outside = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/^(https?|wss?):/.test(url) && !url.startsWith(baseURL)) outside.push(url);
  });

  await page.goto("/");
  await fillCollection(page, "palavra");
  for (const section of SECTIONS) await visit(page, section);

  await page.goto("/#livros");
  const text = [{ str: "The quick brown fox.", x: 150, y: 500 }];
  await importPdf(page, pdfFile("livro.pdf", { pages: 2, text }));
  await page.getByRole("button", { name: "Ficha de livro" }).click();
  await page.locator("#form-cancel").click();
  await openFirstBook(page);
  await page.locator("#text-layer span", { hasText: "quick" }).dblclick();
  await page.locator("#card-save").click();
  await expect(page.locator("#card-status")).toHaveText("Guardado no vocabulário.");
  await page.locator("#next-button").click();
  await page.locator("#back-button").click();

  expect(outside).toEqual([]);
});

test("segurança: textos com HTML aparecem como texto em todas as telas", async ({ page }) => {
  await page.goto("/");
  await fillCollection(page, HTML);

  for (const section of SECTIONS) {
    await visit(page, section);
    await expect(page.locator(".view:not(.hidden)")).toContainText(HTML);
    expect(await page.locator('.view img[src="x"]').count(), section).toBe(0);
  }

  await page.goto("/#livros");
  await page.getByRole("button", { name: "Notas de" }).click();
  await expect(page.locator("#notes-list .note-text")).toHaveText(HTML);
  await expect(page.locator("#notes-journal")).toContainText(HTML);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

for (const [device, viewport] of Object.entries({
  celular: { width: 360, height: 740 },
  "tablet em retrato": { width: 712, height: 1138 },
  computador: { width: 1280, height: 800 },
})) {
  test(`layout: nada transborda na horizontal (${device})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await fillCollection(page, "Umapalavramuitocomprida".repeat(6));

    for (const section of SECTIONS) {
      await visit(page, section);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, section).toBeLessThanOrEqual(viewport.width);
    }

    await page.goto("/#livros");
    for (const [name, dialog] of [["Ficha de", "#form-dialog"], ["Notas de", "#notes-dialog"]]) {
      await page.getByRole("button", { name }).click();
      const overflow = await page.locator(dialog).evaluate((d) => d.scrollWidth - d.clientWidth);
      expect(overflow, dialog).toBeLessThanOrEqual(0);
      await page.locator(`${dialog} .form-actions .secondary`).click();
    }
  });
}

test("endereço desconhecido abre a biblioteca, sem erro", async ({ page }) => {
  const errors = collectErrors(page);
  for (const hash of ["nao-existe", "constructor", ""]) {
    await page.goto("/style.css");
    await page.goto(`/#${hash}`);
    await expect(page.locator("#catalog-heading")).toHaveText("Minha biblioteca");
  }
  expect(errors).toEqual([]);
});
