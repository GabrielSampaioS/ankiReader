import test from "node:test";
import assert from "node:assert/strict";
import { normalizeNote } from "../../src/notes/note.mjs";

test("normalizeNote apara o texto e mantém parágrafos", () => {
  assert.deepEqual(normalizeNote("book", { kind: "quote", text: " a\n\nb ", place: " 12 " }), {
    kind: "quote", text: "a\n\nb", place: "12",
  });
  assert.equal(normalizeNote("book", { kind: "note", text: "a" }).place, null);
});

test("em livros o lugar é um número de página; em filmes é livre", () => {
  for (const place of ["0", "-1", "1.5", "abc"]) {
    assert.throws(() => normalizeNote("book", { kind: "note", text: "a", place }), /página/);
  }
  assert.equal(normalizeNote("movie", { kind: "scene", text: "a", place: "1:12:30" }).place, "1:12:30");
});

test("normalizeNote recusa texto vazio e tipo que não é da obra", () => {
  assert.throws(() => normalizeNote("book", { kind: "note", text: "  " }), /texto/);
  assert.throws(() => normalizeNote("book", { kind: "scene", text: "a" }), /tipo/);
});
