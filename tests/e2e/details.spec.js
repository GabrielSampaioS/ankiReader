const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf } = require("../helpers/e2e-helpers");

// Preencher a ficha com dados da web. Os serviços são simulados.

const field = (page, name) => page.locator(`#record-form [name="${name}"]`);
const search = (page) => page.getByRole("button", { name: "Buscar dados na web" }).click();
const status = (page) => page.locator(".lookup .cover-status");
const results = (page) => page.locator(".lookup-result");
const headers = { "access-control-allow-origin": "*" };
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const DOCS = [
  {
    title: "Dom Casmurro", author_name: ["Machado de Assis"], first_publish_year: 1899, cover_i: 7,
    subject: ["Historical fiction"], editions: { docs: [{ title: "Dom Casmurro", publisher: ["L&PM"] }] },
  },
  { title: "Dom Casmurro em quadrinhos", author_name: ["Outro Autor"], first_publish_year: 2012 },
];

/** Simula a Open Library e devolve a lista de consultas feitas. */
async function mockBooks(page, { cover = true } = {}) {
  const queries = [];
  await page.route(/openlibrary\.org/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/search.json") {
      queries.push(url.searchParams.get("q"));
      return route.fulfill({ headers, json: { docs: DOCS } });
    }
    return cover ? route.fulfill({ headers, contentType: "image/png", body: PNG }) : route.abort();
  });
  return queries;
}

test.beforeEach(({ page }) => page.goto("/"));

test("só com o título, a obra escolhida preenche a ficha e a capa", async ({ page }) => {
  const queries = await mockBooks(page);
  await page.locator("#add-button").click();
  await search(page);
  await expect(status(page)).toHaveText("Escreva o título para buscar.");
  await field(page, "title").fill("dom casmurro");
  expect(queries).toEqual([]); // digitar não consulta nada

  await search(page);
  await expect(results(page)).toHaveCount(2);
  await results(page).first().click();
  await expect(field(page, "author")).toHaveValue("Machado de Assis");
  await expect(field(page, "publisher")).toHaveValue("L&PM");
  await expect(field(page, "genres")).toHaveValue("Ficção histórica");
  await expect(page.locator(".cover-preview")).toBeVisible();

  await page.locator("#form-save").click();
  await expect(page.locator(".book-author")).toHaveText("Machado de Assis, 1899");
  await expect(page.locator(".book-cover-image")).toBeVisible();
  expect(queries).toEqual(["dom casmurro"]);
});

test("não apaga o que você escreveu, mas troca o que veio de outra busca", async ({ page }) => {
  const queries = await mockBooks(page);
  await page.locator("#add-button").click();
  await field(page, "title").fill("dom casmurro");
  await field(page, "publisher").fill("Minha edição");
  await search(page);
  await results(page).first().click();
  await expect(field(page, "publisher")).toHaveValue("Minha edição");
  await expect(status(page)).toContainText("Mantive o que você já tinha em: Editora.");

  await search(page);
  await results(page).nth(1).click();
  await expect(field(page, "title")).toHaveValue("Dom Casmurro em quadrinhos");
  await expect(field(page, "author")).toHaveValue("Outro Autor");
  await expect(field(page, "genres")).toHaveValue(""); // era da outra obra
  await expect(field(page, "publisher")).toHaveValue("Minha edição");
  await expect(page.locator(".cover-preview")).toBeHidden(); // idem
  // O autor preenchido pela primeira busca não limita a segunda.
  expect(queries.slice(0, 2)).toEqual(["dom casmurro", "Dom Casmurro"]);
});

test("em um PDF já importado, completa a ficha e mantém a capa e o progresso", async ({ page }) => {
  await mockBooks(page);
  await importPdf(page, pdfFile("casmurro-v2.pdf"));
  const coverBytes = () =>
    page.locator(".book-cover-image").evaluate(async (img) => (await (await fetch(img.src)).blob()).size);
  const before = await coverBytes();

  await page.getByRole("button", { name: "Ficha de casmurro-v2" }).click();
  await search(page);
  await results(page).first().click();
  await page.locator("#form-save").click();

  await expect(page.locator(".book-name")).toHaveText(["Dom Casmurro"]);
  await expect(page.locator(".book-meta")).toHaveText("Página atual: 1");
  expect(await coverBytes()).toBe(before);
});

test("se a capa não puder ser baixada, oferece outras e a ficha salva mesmo assim", async ({ page }) => {
  await mockBooks(page, { cover: false });
  await page.locator("#add-button").click();
  await field(page, "title").fill("dom casmurro");
  await search(page);
  await results(page).first().click();
  await expect(page.locator(".cover-options .cover-status")).toHaveText("Toque em uma capa para usar.");
  await page.locator("#form-save").click();
  await expect(page.locator(".book-author")).toHaveText("Machado de Assis, 1899");
});

test("álbum: busca, preenche e salva", async ({ page }) => {
  await page.route(/coverartarchive\.org/, (route) => route.fulfill({ headers, contentType: "image/png", body: PNG }));
  await page.route(/musicbrainz\.org/, (route) =>
    route.fulfill({
      headers,
      json: { "release-groups": [{ id: "g", score: 100, count: 1, title: "Kind of Blue", "first-release-date": "1959-08-17", "artist-credit": [{ name: "Miles Davis" }] }] },
    })
  );
  await page.locator('#main-nav a[href="#musica"]').click();
  await page.locator("#add-button").click();
  await field(page, "title").fill("kind of blue");
  await search(page);
  await results(page).click();
  await page.locator("#form-save").click();
  await expect(page.locator(".book-author")).toHaveText("Miles Davis, 1959");
});

test("sem internet, avisa e a ficha continua utilizável", async ({ page }) => {
  await page.route(/wikidata\.org/, (route) => route.abort());
  await page.locator('#main-nav a[href="#filmes"]').click();
  await page.locator("#add-button").click();
  await field(page, "title").fill("Ran");
  await search(page);
  await expect(status(page)).toHaveText("Não foi possível buscar agora. Você pode preencher à mão.");
  await page.locator("#form-save").click();
  await expect(page.locator(".book-name")).toHaveText(["Ran"]);
});
