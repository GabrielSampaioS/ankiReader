const { makePdf, PAGE_COLORS_RGB } = require("./make-pdf");

/** Arquivo pronto para page.setInputFiles(). */
function pdfFile(name = "livro.pdf", options) {
  return {
    name,
    mimeType: "application/pdf",
    buffer: makePdf(options),
  };
}

/** Importa um PDF pela interface e espera ele aparecer na biblioteca. */
async function importPdf(page, file) {
  await page.locator("#file-input").setInputFiles(file);
  await page
    .locator("#book-list .book-name", { hasText: file.name.replace(/\.pdf$/, "") })
    .first()
    .waitFor();
}

/** Abre o primeiro livro da biblioteca e espera a primeira renderização. */
async function openFirstBook(page) {
  await page.locator("#book-list li button").first().click();
  await page.locator("#reader").waitFor({ state: "visible" });
  await waitForRender(page);
}

/** Espera o canvas ter sido desenhado (dimensões > 0). */
async function waitForRender(page) {
  await page.waitForFunction(() => {
    const c = document.getElementById("page-canvas");
    return c && c.width > 0 && c.height > 0;
  });
}

/** Cor (RGB) do pixel central do canvas. */
function centerPixel(page) {
  return page.evaluate(() => {
    const c = document.getElementById("page-canvas");
    const ctx = c.getContext("2d");
    const { data } = ctx.getImageData(
      Math.floor(c.width / 2),
      Math.floor(c.height / 2),
      1,
      1
    );
    return [data[0], data[1], data[2]];
  });
}

/**
 * Espera a página N (1-based) estar desenhada, identificando-a pela cor.
 * Usa polling porque a renderização é assíncrona.
 */
async function expectRenderedPage(expect, page, n) {
  await expect
    .poll(() => centerPixel(page), {
      message: `esperava a página ${n} renderizada`,
      timeout: 10_000,
    })
    .toEqual(PAGE_COLORS_RGB[n - 1]);
}

/** Lê o registro de um livro diretamente do IndexedDB (fora da UI). */
function readStoredBooks(page) {
  return page.evaluate(async () => {
    const { getAllBooks, getBook } = await import("/src/storage/book-storage.js");
    const list = await getAllBooks();
    const books = await Promise.all(list.map((b) => getBook(b.id)));
    return books.map((b) => ({
      id: b.id,
      name: b.name,
      currentPage: b.currentPage,
      cover: b.cover,
      isBlob: b.file instanceof Blob,
      size: b.file.size,
    }));
  });
}

/**
 * Cria o banco como uma versão antiga do app o deixaria, antes de o app abrir.
 * `stores`: { nome: { keyPath?, records: [valor] ou [[chave, valor]] } }.
 * Um valor { blob: "texto" } vira um Blob.
 */
async function seedDatabase(page, version, stores) {
  await page.goto("/style.css"); // mesma origem, sem executar o app
  await page.evaluate(
    ({ version, stores }) =>
      new Promise((resolve, reject) => {
        const revive = (value) => {
          if (value?.blob !== undefined) return new Blob([value.blob]);
          if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
          return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v)]));
        };

        const request = indexedDB.open("anki-reader", version);
        request.onerror = () => reject(request.error);
        request.onupgradeneeded = () => {
          for (const [name, { keyPath, records }] of Object.entries(stores)) {
            const store = request.result.createObjectStore(name, keyPath ? { keyPath } : {});
            for (const record of records) {
              if (keyPath) store.add(revive(record));
              else store.add(revive(record[1]), record[0]);
            }
          }
        };
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
      }),
    { version, stores }
  );
}

/** Todos os registros do banco, por store, e os índices de cada uma. */
function dumpDatabase(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("anki-reader");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction([...db.objectStoreNames]);
          const records = {};
          const schema = {};

          for (const name of db.objectStoreNames) {
            const store = transaction.objectStore(name);
            schema[name] = { keyPath: store.keyPath, indexes: [...store.indexNames] };
            store.getAll().onsuccess = (event) => {
              records[name] = event.target.result.map((r) => (r instanceof Blob ? "blob" : r));
            };
          }
          transaction.oncomplete = () => {
            db.close();
            resolve({ version: db.version, schema, records });
          };
        };
      })
  );
}

/** Falha o teste se a página emitir erro de JavaScript ou console.error. */
function collectErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

module.exports = {
  pdfFile,
  importPdf,
  openFirstBook,
  waitForRender,
  centerPixel,
  expectRenderedPage,
  readStoredBooks,
  seedDatabase,
  dumpDatabase,
  collectErrors,
};
