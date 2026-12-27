import test from "node:test";
import assert from "node:assert/strict";
import { searchCovers, imageSearchUrl } from "../../src/catalog/cover-search.mjs";

const reply = (data) => ({ ok: true, json: async () => data });

test("livros: usa título e autor e ignora resultados sem capa", async () => {
  let asked;
  const covers = await searchCovers("book", { title: "Dom & Co", author: "Machado" }, async (url) => {
    asked = new URL(url);
    return reply({ docs: [{ title: "Sem capa" }, { title: "Dom", first_publish_year: 1899, cover_i: 7 }] });
  });

  assert.equal(asked.hostname, "openlibrary.org");
  assert.equal(asked.searchParams.get("q"), "Dom & Co Machado");
  assert.deepEqual(covers, [{
    label: "Dom (1899)",
    thumbnail: "https://covers.openlibrary.org/b/id/7-M.jpg",
    image: "https://covers.openlibrary.org/b/id/7-L.jpg",
  }]);
});

test("filmes: junta as duas Wikipédias sem repetir e tolera uma fora do ar", async () => {
  const page = (index, title) => ({ index, title, thumbnail: { source: `https://x/${title}.jpg` } });
  const queries = [];
  const item = { title: "Os Sete Samurais", originalTitle: "Shichinin", year: "1954" };

  const both = await searchCovers("movie", item, async (url) => {
    queries.push(new URL(url).searchParams.get("gsrsearch"));
    return reply({ query: { pages: [page(2, "B"), page(1, "A"), { index: 3, title: "sem" }] } });
  });
  assert.deepEqual(queries, ["Shichinin 1954 film", "Os Sete Samurais 1954 filme"]);
  assert.deepEqual(both.map((c) => c.label), ["A", "B"]);

  const one = await searchCovers("movie", item, async (url) => {
    if (url.includes("//en.")) throw new Error("fora do ar");
    return reply({}); // nenhum resultado
  });
  assert.deepEqual(one, []);
});

test("se todos os serviços falham, a busca falha", async () => {
  await assert.rejects(searchCovers("album", { title: "X" }, async () => ({ ok: false, status: 503 })), /503/);
});

test("imageSearchUrl codifica o texto", () => {
  assert.match(imageSearchUrl("movie", { title: "A & B", director: "C" }), /q=A%20%26%20B%20C%20p%C3%B4ster%20filme$/);
});
