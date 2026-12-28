const { test, expect } = require("@playwright/test");
const {
  pdfFile,
  importPdf,
  openFirstBook,
  expectRenderedPage,
  collectErrors,
} = require("../helpers/e2e-helpers");

const dialog = (page) => page.locator("#form-dialog");
const field = (page, name) => page.locator(`#record-form [name="${name}"]`);
const save = (page) => page.locator("#form-save").click();

async function addBook(page, values) {
  await page.locator("#add-button").click();
  for (const [name, value] of Object.entries(values)) {
    if (["status", "rating"].includes(name)) await field(page, name).selectOption(value);
    else await field(page, name).fill(value);
  }
  await save(page);
  await expect(dialog(page)).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("cadastra um livro sem PDF e a ficha sobrevive ao recarregar", async ({ page }) => {
  const errors = collectErrors(page);
  const values = {
    title: "Dom Casmurro", author: "Machado de Assis", publisher: "Garnier",
    year: "1899", status: "finished", startedAt: "2026-01-10", finishedAt: "2026-02-03",
    rating: "4.5", review: "Capitu.\n\nReler em dez anos.",
  };
  await addBook(page, values);
  await page.reload();

  await expect(page.locator(".book-name")).toHaveText("Dom Casmurro");
  await expect(page.locator(".book-author")).toHaveText("Machado de Assis, 1899");
  await expect(page.locator(".book-status")).toHaveText("Concluído");
  await expect(page.locator(".book-rating")).toHaveText("★★★★½");
  await expect(page.locator(".book-meta")).toHaveCount(0); // sem PDF, sem página

  // Sem PDF, a capa abre a ficha em vez do leitor.
  await page.locator(".book-open").click();
  await expect(dialog(page)).toBeVisible();
  for (const [name, value] of Object.entries(values)) {
    await expect(field(page, name)).toHaveValue(value);
  }
  expect(errors).toEqual([]);
});

test("título vazio e datas invertidas são recusados sem salvar", async ({ page }) => {
  await page.locator("#add-button").click();
  await save(page);
  await expect(page.locator("#form-error")).toHaveText("Informe o título do livro.");

  await field(page, "title").fill("X");
  await field(page, "startedAt").fill("2026-02-01");
  await field(page, "finishedAt").fill("2026-01-01");
  await save(page);
  await expect(page.locator("#form-error")).toContainText("conclusão");

  page.once("dialog", (d) => d.accept()); // descartar o que foi digitado
  await page.locator("#form-cancel").click();
  await expect(page.locator("#book-list li")).toHaveCount(0);

  // Um novo cadastro começa limpo.
  await page.locator("#add-button").click();
  await expect(field(page, "title")).toHaveValue("");
  await expect(page.locator("#form-error")).toHaveText("");
});

test("editar a ficha de um PDF preserva arquivo, capa e progresso", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf", { pages: 3 }));
  await openFirstBook(page);
  await page.locator("#next-button").click();
  await expectRenderedPage(expect, page, 2);
  await page.locator("#back-button").click();

  // Virar a página iniciou a leitura.
  await expect(page.locator(".book-status")).toHaveText("Lendo");

  await page.getByRole("button", { name: "Ficha de" }).click();
  await expect(field(page, "startedAt")).not.toHaveValue("");
  await field(page, "title").fill("Título certo");
  await field(page, "status").selectOption("finished");
  await expect(field(page, "finishedAt")).not.toHaveValue(""); // sugere hoje
  await save(page);

  await expect(page.locator(".book-name")).toHaveText("Título certo");
  await expect(page.locator(".book-status")).toHaveText("Concluído");
  await expect(page.locator(".book-cover-image")).toBeVisible();

  await openFirstBook(page);
  await expect(page.locator("#reader-title")).toHaveText("Título certo");
  await expectRenderedPage(expect, page, 2);
});

test("a imagem escolhida vira uma capa reduzida; arquivo inválido é recusado", async ({ page }) => {
  await page.locator("#add-button").click();
  await field(page, "title").fill("Com capa");

  await field(page, "cover").setInputFiles({
    name: "x.png", mimeType: "image/png", buffer: Buffer.from("não é imagem"),
  });
  await expect(page.locator(".cover-options .cover-status")).toContainText("Não foi possível ler");

  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1800;
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await field(page, "cover").setInputFiles({
    name: "capa.png", mimeType: "image/png", buffer: Buffer.from(png, "base64"),
  });
  await save(page);

  const image = page.locator(".book-cover-image");
  await expect
    .poll(() => image.evaluate((i) => [i.naturalWidth, i.naturalHeight]))
    .toEqual([600, 900]);
});

test("o filtro mostra só o status escolhido e volta a Todos em um cadastro novo", async ({ page }) => {
  await addBook(page, { title: "A", status: "want" });
  await addBook(page, { title: "B", status: "paused" });

  await page.getByRole("button", { name: "Pausado (1)" }).click();
  await expect(page.locator(".book-name")).toHaveText(["B"]);

  await page.getByRole("button", { name: "Abandonado (0)" }).click();
  await expect(page.locator("#no-match-message")).toBeVisible();
  await expect(page.locator("#empty-message")).toBeHidden();

  await addBook(page, { title: "C" });
  await expect(page.locator(".book-name")).toHaveText(["C", "B", "A"]);
});

test("fechar a ficha com alterações pede confirmação", async ({ page }) => {
  await page.locator("#add-button").click();
  await field(page, "review").fill("Um texto longo");

  page.once("dialog", (d) => d.dismiss());
  await page.locator("#form-cancel").click();
  await expect(field(page, "review")).toHaveValue("Um texto longo");

  page.once("dialog", (d) => d.dismiss());
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.locator("#form-cancel").click();
  await expect(dialog(page)).toBeHidden();
});

test("excluir pede confirmação e apaga só o livro escolhido, com tudo que é dele", async ({ page }) => {
  await addBook(page, { title: "Fica" });
  await importPdf(page, pdfFile("sai.pdf"));
  await page.evaluate(async () => {
    const { getAllBooks } = await import("/src/storage/book-storage.js");
    const { createRecord } = await import("/src/storage/record-storage.js");
    const books = await getAllBooks();
    for (const b of books) {
      await createRecord("notes", { itemId: b.id, kind: "note", text: b.title, place: null });
    }
    const itemIds = books.map((b) => b.id);
    await createRecord("lists", { title: "L", description: "", itemIds });
    await createRecord("journal", { title: "D", date: "2026-01-01", kind: "idea", text: "", itemIds });
  });

  await page.locator("#add-button").click();
  await expect(page.locator("#form-delete")).toBeHidden(); // nada a excluir
  await page.locator("#form-cancel").click();

  await page.getByRole("button", { name: "Ficha de sai" }).click();
  page.once("dialog", (d) => d.dismiss());
  await page.locator("#form-delete").click();
  await expect(dialog(page)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.locator("#form-delete").click();
  await expect(page.locator(".book-name")).toHaveText(["Fica"]);

  const left = await page.evaluate(
    () =>
      new Promise((resolve) => {
        indexedDB.open("anki-reader").onsuccess = ({ target: { result: db } }) => {
          const names = ["books", "files", "covers", "notes", "lists", "journal"];
          const tx = db.transaction(names);
          const out = {};
          for (const n of names) {
            tx.objectStore(n).getAll().onsuccess = (e) => {
              out[n] = e.target.result.map((r) =>
                r.itemIds ? r.itemIds.length : r.title ?? r.text ?? "binário"
              );
            };
          }
          tx.oncomplete = () => {
            db.close();
            resolve(out);
          };
        };
      })
  );
  expect(left).toEqual({ books: ["Fica"], files: [], covers: [], notes: ["Fica"], lists: [1], journal: [1] });
});
