const { test, expect } = require("@playwright/test");

// Página de uma coleção: obra em foco, filtro por texto e observação de margem.

const names = (page) => page.locator("#book-list .book-name");
const featured = (page) => page.locator("#book-list .featured .book-name");

/** Cadastra as obras na ordem dada; `notes` vão da mais antiga à mais recente. */
async function seed(page, route, type, works) {
  await page.goto("/");
  await page.evaluate(
    async ({ type, works }) => {
      const { createItem } = await import("/src/storage/item-storage.js");
      const { createRecord } = await import("/src/storage/record-storage.js");
      const { normalizeDetails } = await import("/src/catalog/item-details.mjs");
      const tick = () => new Promise((resolve) => setTimeout(resolve, 3)); // createdAt distintos

      for (const { notes = [], ...details } of works) {
        const { id } = await createItem(type, normalizeDetails(type, details));
        for (const note of notes) {
          await tick();
          await createRecord("notes", { itemId: id, place: null, ...note });
        }
        await tick();
      }
    },
    { type, works }
  );
  await page.goto(`/#${route}`);
  await page.reload();
  await expect(names(page)).toHaveCount(works.length);
}

const BOOKS = [
  { title: "Grande Sertão: Veredas", author: "João Guimarães Rosa", status: "reading" },
  { title: "Dom Casmurro", author: "Machado de Assis", status: "reading" },
  { title: "Ensaios", author: "Montaigne", status: "finished" },
];

test("a leitura em andamento mais recente fica em foco, sem se repetir na grade", async ({ page }) => {
  await seed(page, "livros", "book", BOOKS);
  await expect(featured(page)).toHaveText(["Dom Casmurro"]);
  await expect(names(page)).toHaveText(["Dom Casmurro", "Ensaios", "Grande Sertão: Veredas"]);

  // Ordenar ou filtrar mostra só a grade, na ordem pedida.
  await page.locator("#sort-select").selectOption("title");
  await expect(featured(page)).toHaveCount(0);
  await expect(names(page)).toHaveText(["Dom Casmurro", "Ensaios", "Grande Sertão: Veredas"]);
  await page.locator("#sort-select").selectOption("recent");
  await page.getByRole("button", { name: "Lendo (2)" }).click();
  await expect(featured(page)).toHaveCount(0);
  await expect(names(page)).toHaveText(["Dom Casmurro", "Grande Sertão: Veredas"]);
});

test("as ações da obra em foco abrem a ficha e as notas dela", async ({ page }) => {
  await seed(page, "filmes", "movie", [{ title: "Ran", status: "watching" }, { title: "Stalker", status: "want" }]);
  await expect(featured(page)).toHaveText(["Ran"]);

  await page.locator(".featured").getByRole("button", { name: "Notas de Ran" }).click();
  await expect(page.locator("#notes-heading")).toContainText("Ran");
  await page.locator("#notes-close").click();
  await page.locator(".featured").getByRole("button", { name: "Ficha de Ran" }).click();
  await expect(page.locator('#record-form [name="title"]')).toHaveValue("Ran");
});

test("filtro por título ou autor, junto com o status e sem perder o foco", async ({ page }) => {
  await seed(page, "livros", "book", BOOKS);
  const filter = page.getByLabel("Filtrar por título ou autor");

  await filter.pressSequentially("sertao");
  await expect(names(page)).toHaveText(["Grande Sertão: Veredas"]);
  await expect(filter).toBeFocused();
  await filter.fill("ASSIS");
  await expect(names(page)).toHaveText(["Dom Casmurro"]);

  await page.getByRole("button", { name: "Concluído (1)" }).click();
  await expect(names(page)).toHaveCount(0);
  await expect(page.locator("#no-match-message")).toHaveText("Nenhum livro encontrado.");

  // O filtro não segue para outra coleção nem esconde uma obra nova.
  await page.locator('#main-nav a[href="#filmes"]').click();
  await expect(page.locator("#catalog-heading")).toHaveText("Meus filmes");
  await page.locator('#main-nav a[href="#livros"]').click();
  await expect(names(page)).toHaveCount(3);
  await expect(filter).toHaveValue("");

  await filter.fill("montaigne");
  await page.locator("#add-button").click();
  await page.locator('#record-form [name="title"]').fill("Livro novo");
  await page.locator("#form-save").click();
  await expect(names(page)).toHaveCount(4);
});

test("a obra mostra a nota mais recente como observação de margem", async ({ page }) => {
  await seed(page, "livros", "book", [
    { title: "Ensaios", status: "want", notes: [{ kind: "note", text: "antiga" }, { kind: "quote", text: "Que sais-je?" }] },
    { title: "Sem nota", status: "want" },
  ]);
  await expect(page.locator(".book-note")).toHaveText(["“Que sais-je?”"]);

  await page.getByRole("button", { name: "Notas de Sem nota" }).click();
  await page.locator('#notes-form [name="text"]').fill("agora tem");
  await page.locator("#notes-save").click();
  await page.locator("#notes-close").click();
  await expect(page.locator(".book-note")).toHaveText(["agora tem", "“Que sais-je?”"]);
});

test("as fontes vêm do próprio app", async ({ page }) => {
  await page.goto("/");
  const missing = await page.evaluate(async () => {
    const failed = [];
    for (const face of document.fonts) await face.load().catch(() => failed.push(face.family));
    return { failed, total: document.fonts.size };
  });
  expect(missing).toEqual({ failed: [], total: 7 });
});
