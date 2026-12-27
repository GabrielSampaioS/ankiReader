// Publica o app em um endereço HTTPS temporário, pelo túnel da Cloudflare.
// Só os arquivos do app passam pelo túnel: o acervo fica no navegador de cada um.

const { spawn } = require("child_process");
const app = require("./server");

/** Endereço público na saída do cloudflared, ou null. */
function findTunnelUrl(output) {
  // "api.trycloudflare.com" aparece em mensagens de erro; não é o túnel.
  const match = output.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
  return match ? match[0] : null;
}

function share() {
  // Porta livre qualquer, só nesta máquina: convive com o `npm start`.
  const server = app.listen(0, "127.0.0.1", (error) => {
    if (error) throw error;
    openTunnel(server.address().port);
  });
}

function openTunnel(port) {
  console.log("Abrindo o túnel da Cloudflare...");

  const tunnel = spawn("cloudflared", [
    "tunnel",
    "--url",
    `http://127.0.0.1:${port}`,
  ]);

  let output = "";
  let url = null;

  function read(chunk) {
    if (url) return;

    output += chunk;
    url = findTunnelUrl(output);
    if (!url) return;

    console.log(`\nEnvie este link:\n\n  ${url}\n`);
    console.log("Pode levar alguns segundos para abrir. Quem entrar começa com um acervo vazio;");
    console.log("o seu não é compartilhado. Deixe esta janela aberta; Ctrl+C encerra.");
  }

  tunnel.stdout.on("data", read);
  tunnel.stderr.on("data", read);

  tunnel.on("error", (error) => {
    if (error.code === "ENOENT") {
      console.error(
        "\nO cloudflared não está instalado. Instale e abra um novo terminal:\n\n" +
          "  Windows: winget install --id Cloudflare.cloudflared\n" +
          "  macOS:   brew install cloudflared\n" +
          "  Linux:   veja “Compartilhar pela internet” no README.md\n"
      );
    } else {
      console.error("Não foi possível iniciar o cloudflared:", error.message);
    }
    process.exit(1);
  });

  tunnel.on("exit", (code) => {
    if (!url) console.error(`${output}\nO túnel não abriu.`);
    else console.log("Túnel encerrado.");
    process.exit(code ?? 0);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => tunnel.kill());
  }
}

if (require.main === module) share();

module.exports = { findTunnelUrl };
