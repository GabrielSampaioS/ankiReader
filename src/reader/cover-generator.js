
import * as pdfjsLib from "/vendor/pdfjs/pdf.mjs";
import { UserError } from "/src/shared/user-error.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "/vendor/pdfjs/pdf.worker.mjs";

const MAX_COVER_WIDTH = 600;

function toJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Não foi possível gerar a capa."));
      },
      "image/jpeg",
      0.75
    );
  });
}

/** Reduz uma imagem escolhida pelo usuário para servir de capa. */
export async function resizeCover(imageFile) {
  const image = await createImageBitmap(imageFile);
  const scale = Math.min(1, MAX_COVER_WIDTH / image.width);

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));

  const context = canvas.getContext("2d");
  // JPEG não tem transparência; sem fundo, ela viraria preto.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return toJpeg(canvas);
}

/** Capa a partir de uma página do PDF; na importação, a primeira. */
export async function generateCover(file, pageNumber = 1) {
  const data = new Uint8Array(await file.arrayBuffer());

  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;

  const canvas = document.createElement("canvas");

  try {
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) {
      throw new UserError(`Escolha uma página de 1 a ${pdf.numPages}.`);
    }

    const page = await pdf.getPage(pageNumber);

    // Renderização em resolução reduzida.
    const viewport = page.getViewport({ scale: 0.8 });

    const context = canvas.getContext("2d");

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({
      canvasContext: context,
      viewport,
    }).promise;

    return await toJpeg(canvas);
  } finally {
    canvas.width = 0;
    canvas.height = 0;

    await loadingTask.destroy();
  }
}
