const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf, openFirstBook, collectErrors } = require("../helpers/e2e-helpers");

// Filmes, música, diário, listas e vocabulário.

const field = (page, name) => page.locator(`#record-form [name="${name}"]`);
const go = (page, label) =>
  page.locator("#main-nav").getByRole("link", { name: label }).click();

async function save(page) {
  await page.locator("#form-save").click();
  await expect(page.locator("#form-dialog")).toBeHidden();
}

async function add(page, section, values) {
  await go(page, section);
  await page.locator("#add-button").click();
  for (const [name, value] of Object.entries(values)) {
    if (name === "status") await field(page, name).selectOption(value);
    else await field(page, name).fill(value);
  }
  await save(page);
}

let errors;
test.beforeEach(async ({ page }) => {
  errors = collectErrors(page);
  await page.goto("/");
});
test.afterEach(() => expect(errors).toEqual([]));

test("filme guarda várias datas de exibição e cenas com o momento", async ({ page }) => {
  await go(page, "Filmes");
  await expect(page.locator("#import-label")).toBeHidden(); // PDF é só de livros

  await page.locator("#add-button").click();
  await field(page, "title").fill("Os Sete Samurais");
  await field(page, "originalTitle").fill("Shichinin no Samurai");
  await field(page, "director").fill("Akira Kurosawa");
  await field(page, "status").selectOption("watched");
  await field(page, "viewings").first().fill("2026-05-02");
  await page.getByRole("button", { name: "+ Outra data" }).click();
  await field(page, "viewings").nth(1).fill("2019-08-10");
  await save(page);

  await page.reload(); // a seção e os dados se mantêm
  await expect(page.locator(".book-name")).toHaveText("Os Sete Samurais");
  await expect(page.locator(".book-status")).toHaveText("Assistido");
  await expect(page.locator(".book-meta")).toHaveText("Visto em 02/05/2026");

  await page.locator(".book-open").click();
  await expect(field(page, "originalTitle")).toHaveValue("Shichinin no Samurai");
  await expect(field(page, "viewings").nth(0)).toHaveValue("2019-08-10");
  await expect(field(page, "viewings").nth(1)).toHaveValue("2026-05-02");
  await page.locator("#form-cancel").click();

  await page.getByRole("button", { name: "Notas de" }).click();
  await page.locator('#notes-form [name="kind"]').selectOption("scene");
  await page.locator('#notes-form [name="text"]').fill("A chuva no fim");
  await page.locator('#notes-form [name="place"]').fill("3:10:00");
  await page.locator("#notes-save").click();
  await expect(page.locator(".note-meta")).toContainText("Cena · 3:10:00");
});

test("cada seção mostra só o seu tipo", async ({ page }) => {
  await add(page, "Livros", { title: "Um livro" });
  await add(page, "Filmes", { title: "Um filme" });
  await add(page, "Música", { title: "Um álbum", artist: "Alguém", status: "listened" });

  await expect(page.locator(".book-name")).toHaveText(["Um álbum"]);
  await expect(page.locator(".book-status")).toHaveText("Ouvido");
  await go(page, "Filmes");
  await expect(page.locator(".book-name")).toHaveText(["Um filme"]);
  await go(page, "Livros");
  await expect(page.locator(".book-name")).toHaveText(["Um livro"]);
});

test("ordenar por título", async ({ page }) => {
  await add(page, "Filmes", { title: "Alfa" });
  await add(page, "Filmes", { title: "Zeta" });
  await expect(page.locator(".book-name")).toHaveText(["Zeta", "Alfa"]);
  await page.locator("#sort-select").selectOption("title");
  await expect(page.locator(".book-name")).toHaveText(["Alfa", "Zeta"]);
});

test("diário: registro ligado a uma obra, nos dois sentidos", async ({ page }) => {
  await add(page, "Livros", { title: "Ensaios" });

  await go(page, "Diário");
  await expect(page.locator("#journal-empty")).toBeVisible();
  await page.locator("#journal-add").click();
  await expect(field(page, "date")).not.toHaveValue(""); // hoje

  await field(page, "title").fill("Sobre a dúvida");
  await field(page, "date").fill("2026-03-04");
  await field(page, "text").fill("Primeiro.\n\nSegundo.");
  await page.locator(".picker-row", { hasText: "Ensaios" }).click();
  await save(page);

  await expect(page.locator(".journal-month")).toHaveText("março de 2026");
  await expect(page.locator(".journal-entry h4")).toHaveText("Sobre a dúvida");

  await page.locator(".related button", { hasText: "Ensaios" }).click();
  await expect(field(page, "title")).toHaveValue("Ensaios");
  await page.locator("#form-cancel").click();

  await go(page, "Livros");
  await page.getByRole("button", { name: "Notas de Ensaios" }).click();
  await expect(page.locator("#notes-journal")).toContainText("Sobre a dúvida");
  await page.locator("#notes-close").click();

  await go(page, "Diário");
  await page.getByRole("button", { name: "Editar Sobre a dúvida" }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator("#journal-empty")).toBeVisible();
});

test("lista mistura tipos, filtra sem acento e perde a obra excluída", async ({ page }) => {
  await add(page, "Livros", { title: "Memórias Póstumas" });
  await add(page, "Filmes", { title: "Ran" });

  await go(page, "Listas");
  await page.locator("#list-add").click();
  await field(page, "title").fill("Mudaram minha perspectiva");
  await page.locator(".picker input[type=search]").fill("memorias");
  await expect(page.locator(".picker-row:visible")).toHaveCount(1);
  await page.locator(".picker-row:visible").click();
  await page.locator(".picker input[type=search]").fill("");
  await page.locator(".picker-row", { hasText: "Ran" }).click();
  await save(page);

  await expect(page.locator(".collection h3").first()).toHaveText("Mudaram minha perspectiva (2)");
  await expect(page.locator(".collection .book-name")).toHaveText(["Memórias Póstumas", "Ran"]);

  await page.locator(".collection .book-open").last().click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator(".collection h3").first()).toHaveText("Mudaram minha perspectiva (1)");
});

test("vocabulário: guardar do leitor, completar e baixar para o Anki", async ({ page }) => {
  const text = [{ str: "The quick brown fox jumps.", x: 150, y: 500 }];
  await importPdf(page, pdfFile("livro.pdf", { pages: 2, text }));
  await openFirstBook(page);
  await page.locator("#text-layer span", { hasText: "quick" }).dblclick();
  await expect(page.locator("#card-panel")).toBeVisible();

  const word = await page.locator("#card-front").inputValue();
  expect("The quick brown fox jumps.").toContain(word);
  await expect(page.locator("#card-dictionaries a").first()).toHaveAttribute(
    "href",
    new RegExp(`^https://en\\.wiktionary\\.org/.*${word}$`)
  );

  await page.locator("#card-save").click();
  await expect(page.locator("#card-status")).toHaveText("Guardado no vocabulário.");
  await page.locator("#back-button").click();

  await go(page, "Vocabulário");
  await expect(page.locator(".word-front")).toHaveText(word);
  await expect(page.locator("#word-list .note-text")).toHaveText("The quick brown fox jumps.");
  await expect(page.locator("#word-list .note-meta")).toHaveText("livro · p. 1");

  await page.getByRole("button", { name: `Editar ${word}` }).click();
  await field(page, "back").fill("minha tradução");
  await save(page);
  await expect(page.locator(".word-back")).toHaveText("minha tradução");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#words-export").click(),
  ]);
  const content = require("fs").readFileSync(await download.path(), "utf8");
  expect(content).toContain(word);
  expect(content).toContain("minha tradução");
});

test("o botão voltar do navegador sai do leitor", async ({ page }) => {
  await go(page, "Filmes");
  await go(page, "Livros");
  await importPdf(page, pdfFile("livro.pdf"));
  await openFirstBook(page);
  await page.goBack();
  await expect(page.locator("#reader")).toBeHidden();
  await expect(page.locator("#catalog-heading")).toHaveText("Meus filmes");
});

test("lista: nome obrigatório, edição e exclusão que mantém as obras", async ({ page }) => {
  await add(page, "Filmes", { title: "Ran" });
  await go(page, "Listas");
  await page.locator("#list-add").click();
  await page.locator("#form-save").click();
  await expect(page.locator("#form-error")).toHaveText("Dê um nome à lista.");
  await field(page, "title").fill("Favoritos");
  await save(page);
  await expect(page.locator(".collection")).toContainText("Lista vazia");

  await page.getByRole("button", { name: "Editar Favoritos" }).click();
  await field(page, "title").fill("Meus favoritos");
  await page.locator(".picker-row", { hasText: "Ran" }).click();
  await save(page);
  await expect(page.locator(".collection h3").first()).toHaveText("Meus favoritos (1)");

  await page.getByRole("button", { name: "Editar Meus favoritos" }).click();
  await expect(page.locator(".picker-row input")).toBeChecked();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator("#lists-empty")).toBeVisible();

  await go(page, "Filmes");
  await expect(page.locator(".book-name")).toHaveText(["Ran"]);
});

test("diário: editar mantém as obras ligadas e reordena pela data", async ({ page }) => {
  await add(page, "Livros", { title: "Ensaios" });
  await go(page, "Diário");
  for (const [title, date] of [["Antigo", "2025-01-01"], ["Novo", "2026-01-01"]]) {
    await page.locator("#journal-add").click();
    await field(page, "title").fill(title);
    await field(page, "date").fill(date);
    await page.locator(".picker-row", { hasText: "Ensaios" }).click();
    await save(page);
  }
  await expect(page.locator(".journal-entry h4")).toHaveText(["Novo", "Antigo"]);

  await page.getByRole("button", { name: "Editar Antigo" }).click();
  await field(page, "date").fill("2027-05-05");
  await save(page);
  await expect(page.locator(".journal-entry h4")).toHaveText(["Antigo", "Novo"]);
  await expect(page.locator(".related button")).toHaveText(["Ensaios", "Ensaios"]);
});

test("palavra pode ser excluída e o vocabulário sobrevive à exclusão do livro", async ({ page }) => {
  await add(page, "Livros", { title: "Livro" });
  await page.evaluate(async () => {
    const { getAllBooks } = await import("/src/storage/book-storage.js");
    const { createRecord } = await import("/src/storage/record-storage.js");
    const [{ id }] = await getAllBooks();
    for (const front of ["fox", "dog"]) {
      await createRecord("words", { front, back: "", context: "", itemId: id, page: 4 });
    }
  });

  await page.getByRole("button", { name: "Ficha de Livro" }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator("#empty-message")).toBeVisible();

  await go(page, "Vocabulário");
  await expect(page.locator(".word-front")).toHaveCount(2);
  await expect(page.locator(".note-meta").first()).toHaveText("p. 4"); // sem o título

  await page.getByRole("button", { name: "Editar fox" }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator(".word-front")).toHaveText(["dog"]);
});
