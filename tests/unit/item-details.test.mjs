import test from "node:test";
import assert from "node:assert/strict";
import {
  titleFromFileName,
  normalizeDetails,
  withProgress,
  SORTS,
  matchesText,
} from "../../src/catalog/item-details.mjs";
import { formatRating } from "../../src/catalog/types.mjs";
import { normalizeEntry, sortEntries } from "../../src/journal/entry.mjs";
import { toDateString, formatDate, formatMonth } from "../../src/shared/dates.mjs";

const book = (changes = {}) =>
  normalizeDetails("book", { title: "Dom Casmurro", status: "want", ...changes });

test("titleFromFileName tira só a extensão final", () => {
  assert.equal(titleFromFileName("The Hobbit.PDF"), "The Hobbit");
  assert.equal(titleFromFileName("a.pdf.b.pdf"), "a.pdf.b");
  assert.equal(titleFromFileName(".pdf"), ".pdf");
});

test("datas usam o dia local e não mudam com o fuso", () => {
  assert.equal(toDateString(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
  assert.equal(toDateString(new Date(2027, 0, 5, 0, 1)), "2027-01-05");
  assert.equal(formatDate("2027-01-05"), "05/01/2027");
  assert.equal(formatMonth("2027-01-01"), "janeiro de 2027");
});

test("normalizeDetails apara textos e grava vazios como null", () => {
  assert.deepEqual(book({ title: "  Dom Casmurro ", author: "  ", year: " 1899 " }), {
    title: "Dom Casmurro", author: null, publisher: null, year: 1899, genres: [],
    startedAt: null, finishedAt: null, status: "want", rating: null, review: null,
  });
});

test("gêneros e datas de exibição perdem vazios e repetições", () => {
  const movie = normalizeDetails("movie", {
    title: "Ran", status: "watched", genres: " Drama, guerra ,,drama",
    viewings: ["2026-05-01", "", "2020-01-01", "2026-05-01"],
  });
  assert.deepEqual(movie.genres, ["Drama", "guerra"]);
  assert.deepEqual(movie.viewings, ["2020-01-01", "2026-05-01"]);
});

test("normalizeDetails recusa dados inválidos", () => {
  assert.throws(() => book({ title: "  " }), /título/);
  for (const year of ["abc", "18.5", "12345", "1e3"]) {
    assert.throws(() => book({ year }), /ano/);
  }
  assert.equal(book({ year: "-700" }).year, -700); // antes de Cristo
  for (const rating of ["5.5", "0", "x"]) assert.throws(() => book({ rating }), /nota/);
  assert.throws(() => book({ status: "toString" }), /status/);
  assert.throws(() => book({ status: "watched" }), /status/); // status de filme
  assert.throws(() => book({ startedAt: "2027-02-01", finishedAt: "2027-01-31" }), /conclusão/);
});

test("withProgress inicia a leitura só ao passar da página 1 em 'Quero ler'", () => {
  const start = { status: "want", startedAt: null, currentPage: 1 };

  assert.deepEqual(withProgress(start, 1, "2027-01-02"), start);
  assert.deepEqual(withProgress(start, 2, "2027-01-02"), {
    status: "reading", startedAt: "2027-01-02", currentPage: 2,
  });
  assert.equal(withProgress({ ...start, status: "finished" }, 5).status, "finished");
  assert.equal(
    withProgress({ ...start, startedAt: "2020-01-01" }, 2, "2027-01-02").startedAt,
    "2020-01-01"
  );
});

test("formatRating mostra estrelas e meia estrela", () => {
  assert.equal(formatRating(5), "★★★★★");
  assert.equal(formatRating(3.5), "★★★½");
  assert.equal(formatRating(0.5), "½");
});

test("ordenações deixam no fim as obras sem o dado", () => {
  const items = [
    { title: "Érico", year: null, rating: null },
    { title: "Zeta", year: 1990, rating: 3 },
    { title: "Alfa", year: 2020, rating: 5 },
    { title: "Beta", year: null, rating: null },
  ];
  const order = (key) => [...items].sort(SORTS[key].compare).map((i) => i.title);

  assert.deepEqual(order("title"), ["Alfa", "Beta", "Érico", "Zeta"]);
  assert.deepEqual(order("rating"), ["Alfa", "Zeta", "Érico", "Beta"]);
  assert.deepEqual(order("year"), ["Alfa", "Zeta", "Érico", "Beta"]);
});

test("diário exige título e data e ordena por data, depois por criação", () => {
  const entry = { title: "A", date: "2027-01-01", kind: "idea", text: " x " };
  assert.equal(normalizeEntry(entry).text, "x");
  assert.throws(() => normalizeEntry({ ...entry, title: " " }), /título/);
  assert.throws(() => normalizeEntry({ ...entry, date: "" }), /data/);
  assert.throws(() => normalizeEntry({ ...entry, kind: "x" }), /tipo/);

  const sorted = sortEntries([
    { id: 1, date: "2026-01-01", createdAt: 9 },
    { id: 2, date: "2027-01-01", createdAt: 1 },
    { id: 3, date: "2027-01-01", createdAt: 2 },
  ]);
  assert.deepEqual(sorted.map((e) => e.id), [3, 2, 1]);
});

test("filtro por texto procura no título, no título original e no autor", () => {
  const film = { type: "movie", title: "Amor à Flor da Pele", originalTitle: "花樣年華", director: "Wong Kar-wai", review: "chuva" };
  for (const text of ["", "  ", "AMOR A FLOR", "花樣", "kar-wai "]) assert.ok(matchesText(film, text), text);
  for (const text of ["chuva", "null", "undefined"]) assert.ok(!matchesText(film, text), text);
  assert.ok(!matchesText({ type: "book", title: "Sem autor", author: null }, "null"));
});
