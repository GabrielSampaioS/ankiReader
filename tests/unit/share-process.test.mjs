import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve("server/share.js");

function run(PATH) {
  return new Promise((resolve) => {
    // Caminho do Node explícito: o PATH do teste não o contém.
    const child = spawn(process.execPath, [SCRIPT], { env: { ...process.env, PATH } });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("exit", (code) => resolve({ code, output }));
  });
}

test("share sem cloudflared explica como instalar", async () => {
  const { code, output } = await run("");
  assert.equal(code, 1);
  assert.match(output, /cloudflared não está instalado/);
});

test(
  "share publica o app e mostra o link",
  { skip: process.platform === "win32" && "o cloudflared falso é um script Unix" },
  async (t) => {
    const dir = mkdtempSync(path.join(tmpdir(), "acervo-share-"));
    t.after(() => rmSync(dir, { recursive: true }));

    // Só mostra o link se o endereço local recebido entregar mesmo o app.
    writeFileSync(
      path.join(dir, "cloudflared"),
      `#!${process.execPath}
const url = process.argv[process.argv.indexOf("--url") + 1];
fetch(url).then((r) => r.text()).then((html) => {
  if (html.includes("Acervo Pessoal")) console.error("https://um-dois.trycloudflare.com");
});
`,
      { mode: 0o755 }
    );

    const { output } = await run(dir);
    assert.match(output, /Envie este link:\s+https:\/\/um-dois\.trycloudflare\.com/);
  }
);
