const { test, expect } = require("@playwright/test");
const {
  pdfFile,
  importPdf,
  openFirstBook,
  expectRenderedPage,
  collectErrors,
} = require("../helpers/e2e-helpers");

const dialog = (page) => page.locator("#book-dialog");
const field = (page, name) => page.locator(`#book-form [name="${name}"]`);
const save = (page) => page.locator("#book-form-save").click();

async function addBook(page, values) {
  await page.locator("#add-button").click();
  for (const [name, value] of Object.entries(values)) {
    if (name === "status") await field(page, name).selectOption(value);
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
  };
  await addBook(page, values);
  await page.reload();

  await expect(page.locator(".book-name")).toHaveText("Dom Casmurro");
  await expect(page.locator(".book-author")).toHaveText("Machado de Assis");
  await expect(page.locator(".book-status")).toHaveText("Concluído");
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
  await expect(page.locator("#book-form-error")).toHaveText("Informe o título do livro.");

  await field(page, "title").fill("X");
  await field(page, "startedAt").fill("2026-02-01");
  await field(page, "finishedAt").fill("2026-01-01");
  await save(page);
  await expect(page.locator("#book-form-error")).toContainText("conclusão");

  await page.locator("#book-form-cancel").click();
  await expect(page.locator("#book-list li")).toHaveCount(0);

  // Um novo cadastro começa limpo.
  await page.locator("#add-button").click();
  await expect(field(page, "title")).toHaveValue("");
  await expect(page.locator("#book-form-error")).toHaveText("");
});

test("editar a ficha de um PDF preserva arquivo, capa e progresso", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf", { pages: 3 }));
  await openFirstBook(page);
  await page.locator("#next-button").click();
  await expectRenderedPage(expect, page, 2);
  await page.locator("#back-button").click();

  // Virar a página iniciou a leitura.
  await expect(page.locator(".book-status")).toHaveText("Lendo");

  await page.locator(".book-details").click();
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
  await save(page);
  await expect(page.locator("#book-form-error")).toContainText("capa");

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
