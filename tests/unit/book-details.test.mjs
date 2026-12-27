import test from "node:test";
import assert from "node:assert/strict";
import {
  titleFromFileName,
  toDateString,
  normalizeDetails,
  withProgress,
} from "../../src/books/book-details.mjs";

const input = (changes = {}) => ({
  title: "Dom Casmurro", author: "", publisher: "", year: "",
  status: "want", startedAt: "", finishedAt: "", ...changes,
});

test("titleFromFileName tira só a extensão final", () => {
  assert.equal(titleFromFileName("The Hobbit.PDF"), "The Hobbit");
  assert.equal(titleFromFileName("a.pdf.b.pdf"), "a.pdf.b");
  assert.equal(titleFromFileName(".pdf"), ".pdf");
});

test("toDateString usa a data local, não a UTC", () => {
  assert.equal(toDateString(new Date(2027, 0, 5, 23, 59)), "2027-01-05");
  assert.equal(toDateString(new Date(2027, 0, 5, 0, 1)), "2027-01-05");
});

test("normalizeDetails apara textos e grava vazios como null", () => {
  assert.deepEqual(
    normalizeDetails(input({ title: "  Dom Casmurro ", author: "  ", year: " 1899 " })),
    {
      title: "Dom Casmurro", author: null, publisher: null, year: 1899,
      status: "want", startedAt: null, finishedAt: null,
    }
  );
});

test("normalizeDetails recusa dados inválidos", () => {
  assert.throws(() => normalizeDetails(input({ title: "  " })), /título/);
  assert.throws(() => normalizeDetails(input({ year: "abc" })), /ano/);
  assert.throws(() => normalizeDetails(input({ year: "18.5" })), /ano/);
  assert.throws(() => normalizeDetails(input({ status: "toString" })), /status/);
  assert.throws(
    () => normalizeDetails(input({ startedAt: "2027-02-01", finishedAt: "2027-01-31" })),
    /conclusão/
  );
});

test("withProgress inicia a leitura só ao passar da página 1 em 'Quero ler'", () => {
  const book = { status: "want", startedAt: null, currentPage: 1 };

  assert.deepEqual(withProgress(book, 1, "2027-01-02"), book);
  assert.deepEqual(withProgress(book, 2, "2027-01-02"), {
    status: "reading", startedAt: "2027-01-02", currentPage: 2,
  });
  assert.equal(withProgress({ ...book, status: "finished" }, 5).status, "finished");
  assert.equal(
    withProgress({ ...book, startedAt: "2020-01-01" }, 2, "2027-01-02").startedAt,
    "2020-01-01"
  );
});
