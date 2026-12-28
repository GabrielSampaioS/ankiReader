import test from "node:test";
import assert from "node:assert/strict";
import { searchDetails } from "../../src/catalog/details-search.mjs";

// Respostas reduzidas ao que o app usa, no formato de cada serviço.
const reply = (data) => ({ ok: true, json: async () => data });

test("livros: edição em português, gêneros traduzidos e capa com alternativa", async () => {
  let asked;
  const [book] = await searchDetails("book", { title: "O Hobbit", author: "Tolkien" }, async (url) => {
    asked = new URL(url);
    return reply({
      docs: [{
        title: "The Hobbit", author_name: ["J.R.R. Tolkien"], first_publish_year: 1937, cover_i: 1,
        subject: ["Fantasy", "Arkenstone", "Fantasy fiction", "Fiction"],
        editions: { docs: [{ title: "O Hobbit", publisher: ["HarperCollins"], cover_i: 2 }] },
      }],
    });
  });

  assert.equal(asked.searchParams.get("q"), "O Hobbit Tolkien");
  assert.match(asked.searchParams.get("fields"), /^key,/);
  assert.deepEqual(book, {
    details: { title: "O Hobbit", author: "J.R.R. Tolkien", publisher: "HarperCollins", year: 1937, genres: ["Fantasia"] },
    images: ["https://covers.openlibrary.org/b/id/2-L.jpg", "https://covers.openlibrary.org/b/id/2-M.jpg"],
    thumbnail: "https://covers.openlibrary.org/b/id/2-M.jpg",
  });
});

test("livros: título digitado no original não vira a tradução; campos ausentes não quebram", async () => {
  const docs = [
    { title: "Só título", cover_i: -1 },
    { title: "The Hobbit", cover_i: 1, editions: { docs: [{ title: "O Hobbit", publisher: ["X"], cover_i: 2 }] } },
  ];
  const [hobbit, bare] = await searchDetails("book", { title: "the hobbit" }, async () => reply({ docs }));

  assert.equal(hobbit.details.title, "The Hobbit");
  assert.equal(hobbit.details.publisher, undefined);
  assert.deepEqual(bare.images, []);
  assert.deepEqual(await searchDetails("book", { title: "x" }, async () => reply({})), []);
});

const claim = (value) => ({ mainsnak: { datavalue: { value } } });
const label = (value, language = "pt") => ({ labels: { [language]: { language, value } } });

const ENTITIES = {
  Q1: {
    ...label("Cidade de Deus"),
    claims: {
      P57: [claim({ id: "Q10" }), claim({ id: "Q11" })],
      P136: [claim({ id: "Q20" }), { mainsnak: { snaktype: "novalue" } }],
      P577: [claim({ time: "+2003-01-17T00:00:00Z" }), claim({ time: "+2002-05-18T00:00:00Z" })],
      P1476: [claim({ text: "Cidade de Deus", language: "pt" })],
    },
    sitelinks: { enwiki: { title: "City of God (2002 film)" } },
  },
  Q2: { ...label("Stalker", "en"), claims: {}, sitelinks: {} },
  Q3: { labels: {}, claims: {} }, // sem nome em nenhum dos idiomas
  Q10: label("Fernando Meirelles"),
  Q11: label("Kátia Lund"),
  Q20: label("filme sobre crimes"),
};

function wikimedia({ posters = true } = {}) {
  return async (address) => {
    const url = new URL(address);
    const params = url.searchParams;
    if (url.hostname === "en.wikipedia.org") {
      if (!posters) throw new Error("fora do ar");
      return reply({ query: { pages: [{ title: "City of God (2002 film)", thumbnail: { source: "https://x/p.jpg" } }] } });
    }
    if (params.get("list") === "search") {
      assert.match(params.get("srsearch"), /haswbstatement:P31=Q11424/);
      return reply({ query: { search: [{ title: "Q2" }, { title: "Q3" }, { title: "Q1" }] } });
    }
    const ids = params.get("ids").split("|");
    return reply({ entities: Object.fromEntries(ids.map((id) => [id, ENTITIES[id]])) });
  };
}

test("filmes: junta direção, gêneros, estreia mais antiga e pôster", async () => {
  const films = await searchDetails("movie", { title: "cidade de deus" }, wikimedia());

  assert.deepEqual(films[0], {
    details: {
      title: "Cidade de Deus", originalTitle: "Cidade de Deus",
      director: "Fernando Meirelles, Kátia Lund", year: 2002, genres: ["crimes"],
    },
    images: ["https://x/p.jpg"],
    thumbnail: "https://x/p.jpg",
  });
  assert.deepEqual(films.map((film) => film.details.title), ["Cidade de Deus", "Stalker"]);
  assert.equal(films[1].details.year, undefined);
});

test("filmes: sem o pôster os dados continuam vindo", async () => {
  const [film] = await searchDetails("movie", { title: "Cidade de Deus" }, wikimedia({ posters: false }));
  assert.equal(film.details.year, 2002);
  assert.deepEqual(film.images, []);
});

const group = (id, year, count, changes = {}) => ({
  id, score: 100, count, title: "Clube da Esquina", "first-release-date": year, ...changes,
});

test("álbuns: mais edições primeiro, artistas unidos e consulta escapada", async () => {
  let query;
  const albums = await searchDetails("album", { title: "Clube (1972)", artist: "Milton" }, async (url) => {
    query = new URL(url).searchParams.get("query");
    return reply({
      "release-groups": [
        group("tributo", "2008", 1),
        group("original", "1972", 13, {
          "artist-credit": [{ name: "Milton Nascimento", joinphrase: " & " }, { name: "Lô Borges" }],
          tags: [{ name: "ruim", count: 0 }, { name: "folk", count: 1 }, { name: "mpb", count: 5 }],
        }),
      ],
    });
  });

  assert.equal(query, "releasegroup:(Clube \\(1972\\)) AND artist:(Milton) AND primarytype:(album OR ep)");
  assert.deepEqual(albums[0].details, {
    title: "Clube da Esquina", artist: "Milton Nascimento & Lô Borges", year: 1972, genres: ["mpb", "folk"],
  });
  assert.equal(albums[0].images[0], "https://coverartarchive.org/release-group/original/front-500");
});

test("o ano digitado escolhe entre obras de mesmo nome", async () => {
  const fetchFn = async () => reply({ "release-groups": [group("a", "1972", 13), group("b", "2008", 1)] });
  const [first] = await searchDetails("album", { title: "Clube da Esquina", year: "2008" }, fetchFn);
  assert.equal(first.details.year, 2008);
});

test("serviço cheio: tenta mais uma vez; se continuar, falha", async () => {
  let calls = 0;
  const busyOnce = async () => (++calls === 1 ? { ok: false, status: 503 } : reply({ docs: [{ title: "X" }] }));
  assert.equal((await searchDetails("book", { title: "X" }, busyOnce)).length, 1);

  await assert.rejects(searchDetails("book", { title: "X" }, async () => ({ ok: false, status: 429 })), /429/);
});
