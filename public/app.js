
import {
  saveBook,
  getBook,
  getAllBooks,
  updateCurrentPage,
} from "/src/storage/book-storage.js";
import { generateCover } from "/src/reader/cover-generator.js";
import { PdfViewer } from "/src/reader/pdf-viewer.js";
import { resolveEdgeAction } from "/src/reader/reader-math.mjs";
import { STATUS_LABELS } from "/src/books/book-details.mjs";
import { createBookForm } from "/src/books/book-form.js";
import { createCardPanel } from "/src/anki/card-panel.js";

// ---------- Configurações ----------

const EDGE_ZONE = 0.25;

// ---------- Elementos da interface ----------

const elements = {
  fileInput: document.getElementById("file-input"),
  appHeader: document.getElementById("app-header"),
  bookList: document.getElementById("book-list"),
  addButton: document.getElementById("add-button"),
  statusFilter: document.getElementById("status-filter"),
  noMatchMessage: document.getElementById("no-match-message"),
  emptyMessage: document.getElementById("empty-message"),
  libraryView: document.getElementById("library-view"),
  reader: document.getElementById("reader"),
  readerTitle: document.getElementById("reader-title"),
  stage: document.getElementById("stage"),
  canvas: document.getElementById("page-canvas"),
  pageInput: document.getElementById("page-input"),
  pageTotal: document.getElementById("page-total"),
  prevButton: document.getElementById("prev-button"),
  nextButton: document.getElementById("next-button"),
  backButton: document.getElementById("back-button"),
  leftZone: document.getElementById("left-zone"),
  rightZone: document.getElementById("right-zone"),
};

// ---------- Estado da aplicação ----------

const state = {
  currentBookId: null,
  refitFrame: null,
  coverUrls: [],
  statusFilter: null, // null = todos
};

// ---------- Visualizador PDF ----------

const viewer = new PdfViewer({
  container: elements.stage,
  canvas: elements.canvas,
  onLoad: updatePageControls,
  onPageChange: handlePageChange,
});

// ---------- Ficha do livro ----------

const bookForm = createBookForm({
  onSaved: async ({ isNew }) => {
    if (isNew) {
      state.statusFilter = null; // o livro novo precisa aparecer
      requestPersistentStorage();
    }
    await renderLibrary();
  },
});

// ---------- Painel do cartão do Anki ----------

const cardPanel = createCardPanel({
  textLayer: document.getElementById("text-layer"),
  isReaderActive: () => state.currentBookId !== null,
});

// ---------- Biblioteca ----------

async function renderLibrary() {
  const books = await getAllBooks();

  elements.bookList.innerHTML = "";
  // Sem isso, as capas antigas ficariam na memória a cada atualização.
  state.coverUrls.forEach((url) => URL.revokeObjectURL(url));
  state.coverUrls = [];

  elements.emptyMessage.classList.toggle("hidden", books.length > 0);

  renderStatusFilter(books);

  const visible = books.filter(
    (book) => !state.statusFilter || book.status === state.statusFilter
  );
  elements.noMatchMessage.classList.toggle(
    "hidden",
    books.length === 0 || visible.length > 0
  );

  for (const book of visible) {
    const item = createBookItem(book);
    elements.bookList.append(item);
  }
}

function renderStatusFilter(books) {
  elements.statusFilter.classList.toggle("hidden", books.length === 0);

  const options = [[null, "Todos"], ...Object.entries(STATUS_LABELS)];

  elements.statusFilter.replaceChildren(
    ...options.map(([status, label]) => {
      const total = status
        ? books.filter((book) => book.status === status).length
        : books.length;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "filter-option";
      button.textContent = `${label} (${total})`;
      button.setAttribute("aria-pressed", String(state.statusFilter === status));
      button.addEventListener("click", async () => {
        state.statusFilter = status;
        await renderLibrary();
        // A lista foi recriada: devolve o foco para quem usa teclado.
        elements.statusFilter.querySelector('[aria-pressed="true"]').focus();
      });
      return button;
    })
  );
}

function createTextLine(className, text) {
  const line = document.createElement("p");
  line.className = className;
  line.textContent = text;
  return line;
}

function createBookItem(book) {
  const item = document.createElement("li");
  item.className = "book-card";

  const openButton = document.createElement("button");
  openButton.className = "book-open";
  openButton.type = "button";
  openButton.setAttribute("aria-label", `Abrir ${book.title}`);

  const cover = document.createElement("div");
  cover.className = "book-cover";

  const coverImage = document.createElement("img");
  coverImage.className = "book-cover-image";
  coverImage.alt = `Capa de ${book.title}`;

  if (book.cover) {
    coverImage.src = URL.createObjectURL(book.cover);
    state.coverUrls.push(coverImage.src);
  } else {
    const placeholder = document.createElement("div");
    placeholder.className = "book-cover-placeholder";
    placeholder.append(createTextLine("cover-label", book.title));
    cover.append(placeholder);
  }

  const info = document.createElement("div");
  info.className = "book-info";

  const name = document.createElement("h3");
  name.className = "book-name";
  name.textContent = book.title;

  if (book.cover) {
    cover.append(coverImage);
  }

  info.append(name);
  if (book.author) info.append(createTextLine("book-author", book.author));
  info.append(createTextLine("book-status", STATUS_LABELS[book.status]));
  if (book.hasFile) {
    info.append(createTextLine("book-meta", `Página atual: ${book.currentPage}`));
  }
  openButton.append(cover, info);

  // Sem PDF não há o que ler: a capa abre a ficha.
  openButton.addEventListener("click", () =>
    book.hasFile ? openBook(book.id) : bookForm.open(book)
  );

  const detailsButton = document.createElement("button");
  detailsButton.className = "book-details";
  detailsButton.type = "button";
  detailsButton.textContent = "Ficha";
  detailsButton.setAttribute("aria-label", `Ficha de ${book.title}`);
  detailsButton.addEventListener("click", () => bookForm.open(book));

  item.append(openButton, detailsButton);

  return item;
}


// ---------- Importação de arquivos ----------

async function handleFileImport() {
  const file = elements.fileInput.files[0];

  if (!file) return;

  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    alert("Selecione um arquivo PDF.");
    elements.fileInput.value = "";
    return;
  }

  try {
    const cover = await generateCover(file);
    await saveBook(file, cover);
    state.statusFilter = null; // o livro novo precisa aparecer
    requestPersistentStorage();
    await renderLibrary();
  } catch (error) {
    console.error("Erro ao salvar PDF:", error);
    alert("Não foi possível importar este arquivo.");
  } finally {
    elements.fileInput.value = "";
  }
}

// Pede ao navegador para não apagar o acervo quando faltar espaço em disco.
// Ele pode recusar; o app funciona do mesmo jeito.
function requestPersistentStorage() {
  navigator.storage?.persist?.().catch(() => {});
}

// ---------- Leitor ----------

async function openBook(id) {
  const book = await getBook(id);

  if (!book) {
    alert("Este livro não foi encontrado.");
    return;
  }

  state.currentBookId = book.id;
  elements.readerTitle.textContent = book.title;

  showReader();

  try {
    await viewer.load(book.file, book.currentPage);
  } catch (error) {
    console.error("Erro ao abrir PDF:", error);
    alert("Não foi possível abrir este PDF.");
    await closeBook();
  }
}

function showReader() {
  document.body.classList.add("reading");

  elements.appHeader.classList.add("hidden");
  elements.libraryView.classList.add("hidden");
  elements.reader.classList.remove("hidden");
}

async function closeBook() {
  try {
    await viewer.destroy();
  } catch (error) {
    console.error("Erro ao liberar visualizador:", error);
  }

  state.currentBookId = null;
  cardPanel.close();

  elements.reader.classList.add("hidden");
  document.body.classList.remove("reading");

  elements.appHeader.classList.remove("hidden");
  elements.libraryView.classList.remove("hidden");

  await renderLibrary();
}

// ---------- Progresso de leitura ----------

function handlePageChange(page, total) {
  updatePageControls(page, total);

  // Trocar de página limpa a seleção; o cartão em edição não faz mais sentido.
  cardPanel.close();

  if (!state.currentBookId) return;

  updateCurrentPage(state.currentBookId, page).catch((error) => {
    console.error("Erro ao salvar progresso:", error);
  });
}

function updatePageControls(page, total) {
  elements.pageInput.value = page;
  elements.pageInput.max = total;
  elements.pageTotal.textContent = `/ ${total}`;

  elements.prevButton.disabled = page <= 1;
  elements.nextButton.disabled = page >= total;
}

// ---------- Navegação entre páginas ----------

function goToPreviousPage() {
  viewer.prev();
}

function goToNextPage() {
  viewer.next();
}

function handlePageInput() {
  viewer.goTo(elements.pageInput.value);
}

function handleStageClick(event) {
  // Evita navegação quando o clique foi em um controle interativo.
  if (event.target.closest("button, input, a, select, textarea")) {
    return;
  }

  // Terminar de selecionar um texto também dispara "click": não vira página.
  if (window.getSelection()?.toString()) {
    return;
  }

  const rect = elements.stage.getBoundingClientRect();

  const action = resolveEdgeAction({
    clientX: event.clientX,
    left: rect.left,
    width: rect.width,
    zone: EDGE_ZONE,
  });

  if (action === "prev") viewer.prev();
  if (action === "next") viewer.next();
}

function handleKeyboardNavigation(event) {
  if (!state.currentBookId) return;

  // Não interfere na digitação de campos.
  if (
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement
  ) {
    return;
  }

  if (event.key === "ArrowLeft" || event.key === "PageUp") {
    event.preventDefault();
    viewer.prev();
  }

  if (event.key === "ArrowRight" || event.key === "PageDown") {
    event.preventDefault();
    viewer.next();
  }
}

// ---------- Redimensionamento ----------

function handleStageResize() {
  if (!state.currentBookId) return;

  cancelAnimationFrame(state.refitFrame);

  state.refitFrame = requestAnimationFrame(() => {
    viewer.refit();
  });
}

const resizeObserver = new ResizeObserver(handleStageResize);
resizeObserver.observe(elements.stage);

// ---------- Eventos ----------

function registerEvents() {
  elements.fileInput.addEventListener("change", handleFileImport);

  elements.addButton.addEventListener("click", () => bookForm.open());

  elements.prevButton.addEventListener("click", goToPreviousPage);
  elements.nextButton.addEventListener("click", goToNextPage);
  elements.pageInput.addEventListener("change", handlePageInput);
  elements.backButton.addEventListener("click", closeBook);

  elements.stage.addEventListener("click", handleStageClick);

  // Toque e mouse atravessam as zonas (ver .edge no CSS) e são tratados pelo
  // palco. Estes eventos atendem teclado e leitores de tela.
  elements.leftZone.addEventListener("click", goToPreviousPage);
  elements.rightZone.addEventListener("click", goToNextPage);

  document.addEventListener("keydown", handleKeyboardNavigation);
}

// ---------- Inicialização ----------

async function init() {
  registerEvents();

  try {
    await renderLibrary();
  } catch (error) {
    console.error("Erro ao carregar biblioteca:", error);
    alert("Não foi possível carregar sua biblioteca.");
  }
}

init();
