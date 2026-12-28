const { test, expect } = require("@playwright/test");
const { pdfFile, importPdf } = require("../helpers/e2e-helpers");

// Os serviços externos são simulados: nada sai para a internet.

const field = (page, name) => page.locator(`#record-form [name="${name}"]`);
const option = (page, name) => page.locator("#form-dialog").getByRole("button", { name });
const status = (page) => page.locator(".cover-options .cover-status");
const CORS = { "access-control-allow-origin": "*" };

/** PNG de uma cor só, criado no navegador. */
async function png(page, color) {
  const data = await page.evaluate((color) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 90 });
    const context = canvas.getContext("2d");
    context.fillStyle = color;
    context.fillRect(0, 0, 60, 90);
    return canvas.toDataURL("image/png").split(",")[1];
  }, color);
  return Buffer.from(data, "base64");
}

/** Cor aproximada (JPEG) da capa mostrada na biblioteca. */
function savedColor(page) {
  return page.locator(".book-cover-image").evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d");
    context.drawImage(img, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b].map((v) => (v > 127 ? 1 : 0)).join("");
  });
}

async function save(page) {
  await page.locator("#form-save").click();
  await expect(page.locator("#form-dialog")).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("buscar na web: só consulta a pedido, e a capa tocada é salva", async ({ page }) => {
  const image = await png(page, "#00f");
  const asked = [];
  await page.route(/openlibrary\.org/, (route) => {
    const url = route.request().url();
    asked.push(url);
    return url.includes("search.json")
      ? route.fulfill({ headers: CORS, json: { docs: [{ title: "Dom Casmurro", cover_i: 7 }] } })
      : route.fulfill({ headers: CORS, contentType: "image/png", body: image });
  });

  await page.locator("#add-button").click();
  await option(page, "Buscar na web").click();
  await expect(status(page)).toHaveText("Preencha o título para buscar.");
  await field(page, "title").fill("Dom Casmurro");
  expect(asked).toEqual([]);

  await option(page, "Buscar na web").click();
  await option(page, "Usar capa: Dom Casmurro").click();
  await save(page); // espera a capa que ainda está carregando
  expect(await savedColor(page)).toBe("001");
});

test("imagem que o site não deixa baixar explica o que fazer", async ({ page }) => {
  await page.route(/openlibrary\.org/, (route) =>
    route.request().url().includes("search.json")
      ? route.fulfill({ headers: CORS, json: { docs: [{ title: "X", cover_i: 7 }] } })
      : route.fulfill({
          headers: { "access-control-allow-origin": "https://outro.example" },
          contentType: "image/png",
          body: "",
        })
  );
  await page.locator("#add-button").click();
  await field(page, "title").fill("X");
  await option(page, "Buscar na web").click();
  await option(page, "Usar capa: X").click();
  await expect(status(page)).toContainText("Colar imagem");
});

test("se a capa grande falha, usa a menor", async ({ page }) => {
  const image = await png(page, "#00f");
  await page.route(/openlibrary\.org/, (route) => {
    const url = route.request().url();
    if (url.includes("search.json")) {
      return route.fulfill({ headers: CORS, json: { docs: [{ title: "X", cover_i: 7 }] } });
    }
    if (url.endsWith("-L.jpg")) return route.abort();
    return route.fulfill({ headers: CORS, contentType: "image/png", body: image });
  });
  await page.locator("#add-button").click();
  await field(page, "title").fill("X");
  await option(page, "Buscar na web").click();
  await option(page, "Usar capa: X").click();
  await save(page);
  expect(await savedColor(page)).toBe("001");
});

test("sem internet a ficha continua utilizável", async ({ page }) => {
  await page.route(/wikipedia\.org/, (route) => route.abort());
  await page.locator("#main-nav").getByRole("link", { name: "Filmes" }).click();
  await page.locator("#add-button").click();
  await field(page, "title").fill("Ran");
  await option(page, "Buscar na web").click();
  await expect(status(page)).toContainText("Verifique a conexão");
  await expect(page.getByRole("link", { name: /Google Imagens/ })).toBeVisible();
  await save(page);
  await expect(page.locator(".book-name")).toHaveText("Ran");
});

test("Ctrl+V com imagem vira capa; com texto cola no campo", async ({ page }) => {
  const image = (await png(page, "#0f0")).toString("base64");
  await page.locator("#add-button").click();
  await field(page, "title").fill("Colado");

  const prevented = await page.evaluate((base64) => {
    const paste = (fill) => {
      const clipboardData = new DataTransfer();
      fill(clipboardData);
      const event = new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true });
      document.activeElement.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return [
      paste((data) => data.setData("text/plain", "um texto")),
      paste((data) => data.items.add(new File([bytes], "i.png", { type: "image/png" }))),
    ];
  }, image);
  expect(prevented).toEqual([false, true]);

  await expect(status(page)).toContainText("Capa escolhida");
  await save(page);
  expect(await savedColor(page)).toBe("010");
});

test("botão Colar imagem usa a imagem copiada", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const image = (await png(page, "#00f")).toString("base64");
  await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": new Blob([bytes], { type: "image/png" }) }),
    ]);
  }, image);

  await page.locator("#add-button").click();
  await field(page, "title").fill("Copiado");
  await option(page, "Colar imagem").click();
  await expect(status(page)).toContainText("Capa escolhida");
  await save(page);
  expect(await savedColor(page)).toBe("001");
});

test("outra página do PDF pode virar a capa", async ({ page }) => {
  await importPdf(page, pdfFile("livro.pdf", { pages: 3 }));
  expect(await savedColor(page)).toBe("100"); // página 1: vermelha

  await page.getByRole("button", { name: "Ficha de livro" }).click();
  await field(page, "coverPage").fill("9");
  await option(page, "Usar página").click();
  await expect(status(page)).toHaveText("Escolha uma página de 1 a 3.");

  await field(page, "coverPage").fill("2");
  await field(page, "coverPage").press("Enter");
  await expect(status(page)).toContainText("Capa escolhida");
  await save(page);
  expect(await savedColor(page)).toBe("010"); // página 2: verde
});
