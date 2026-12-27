import { saveBook, getBook, updateCurrentPage } from "/src/storage/book-storage.js";
import { createRecord, getNotes } from "/src/storage/record-storage.js";
import { STORES } from "/src/storage/database.js";
import { TYPES } from "/src/catalog/types.mjs";
import { createCatalogView } from "/src/catalog/catalog-view.js";
import { createItemForm } from "/src/catalog/item-form.js";
import { createFormDialog } from "/src/shared/form-dialog.js";
import { createNotesDialog } from "/src/notes/notes-dialog.js";
import { createJournalView } from "/src/journal/journal-view.js";
import { createListsView } from "/src/lists/lists-view.js";
import { createVocabularyView } from "/src/vocabulary/vocabulary-view.js";
import { generateCover } from "/src/reader/cover-generator.js";
import { PdfViewer } from "/src/reader/pdf-viewer.js";
import { highlightQuotes } from "/src/reader/highlights.js";
import { readSelectionContext } from "/src/reader/selection-context.js";
import { resolveEdgeAction } from "/src/reader/reader-math.mjs";
import { createCardPanel } from "/src/anki/card-panel.js";

// ---------- Configurações ----------

const EDGE_ZONE = 0.25;

// ---------- Elementos da interface ----------

const elements = {
  fileInput: document.getElementById("file-input"),
  addButton: document.getElementById("add-button"),
  libraryView: document.getElementById("library-view"),
  nav: document.getElementById("main-nav"),
  reader: document.getElementById("reader"),
  readerTitle: document.getElementById("reader-title"),
  stage: document.getElementById("stage"),
  canvas: document.getElementById("page-canvas"),
  textLayer: document.getElementById("text-layer"),
  pageInput: document.getElementById("page-input"),
  pageTotal: document.getElementById("page-total"),
  prevButton: document.getElementById("prev-button"),
  nextButton: document.getElementById("next-button"),
  backButton: document.getElementById("back-button"),
  annotateButton: document.getElementById("annotate-button"),
  leftZone: document.getElementById("left-zone"),
  rightZone: document.getElementById("right-zone"),
};

// ---------- Estado da aplicação ----------

const state = {
  currentBookId: null,
  selectedText: "",
  refitFrame: null,
};

// ---------- Visualizador PDF ----------

const viewer = new PdfViewer({
  container: elements.stage,
  canvas: elements.canvas,
  onLoad: updatePageControls,
  onPageChange: handlePageChange,
  onRender: refreshHighlights,
});

// ---------- Fichas, notas e telas ----------

const dialog = createFormDialog();

const itemForm = createItemForm({
  dialog,
  onSaved: ({ isNew }) => {
    if (isNew) catalog.clearFilter();
    return handleSaved();
  },
  onDeleted: refreshView,
});

const notesDialog = createNotesDialog({ onSaved: handleSaved });

const catalog = createCatalogView({
  actions: {
    open: openItem,
    edit: (item) => itemForm.open(item.type, item),
    notes: (item) => notesDialog.open(item),
  },
});

const viewOptions = { dialog, onOpenItem: openItem, onSaved: handleSaved };
const journalView = createJournalView(viewOptions);
const listsView = createListsView(viewOptions);
const vocabularyView = createVocabularyView(viewOptions);

// Endereço (#rota) → seção da página e função que a desenha.
const ROUTES = {
  ...Object.fromEntries(
    Object.entries(TYPES).map(([type, { route }]) => [
      route,
      { section: "catalog-view", show: () => catalog.show(type) },
    ])
  ),
  diario: { section: "journal-view", show: journalView.show },
  listas: { section: "lists-view", show: listsView.show },
  vocabulario: { section: "vocabulary-view", show: vocabularyView.show },
};

function currentRoute() {
  const route = location.hash.slice(1);
  return Object.hasOwn(ROUTES, route) ? route : TYPES.book.route;
}

async function refreshView() {
  const route = currentRoute();
  const { section, show } = ROUTES[route];

  for (const view of document.querySelectorAll(".view")) {
    view.classList.toggle("hidden", view.id !== section);
  }

  for (const link of elements.nav.querySelectorAll("a")) {
    if (link.hash === `#${route}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }

  try {
    await show();
  } catch (error) {
    console.error("Erro ao carregar o acervo:", error);
    alert("Não foi possível carregar o acervo.");
  }
}

function handleSaved() {
  requestPersistentStorage();
  // No leitor, a tela por trás é redesenhada ao fechar o livro.
  return state.currentBookId ? refreshHighlights() : refreshView();
}

// Sem PDF não há o que ler: a capa abre a ficha.
function openItem(item) {
  if (item.hasFile) openBook(item.id);
  else itemForm.open(item.type, item);
}

// ---------- Painel do cartão do Anki ----------

const cardPanel = createCardPanel({
  textLayer: elements.textLayer,
  isReaderActive: () => state.currentBookId !== null,
  onSaveWord: async (word) => {
    await createRecord(STORES.words, {
      ...word,
      itemId: state.currentBookId,
      page: viewer.page,
    });
    requestPersistentStorage();
  },
});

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
    catalog.clearFilter(); // o livro novo precisa aparecer
    requestPersistentStorage();
    await refreshView();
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

  elements.libraryView.classList.remove("hidden");

  await refreshView();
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

// ---------- Anotar durante a leitura ----------

// Tocar no botão pode desfazer a seleção; por isso ela é lida antes do clique.
function rememberSelection() {
  state.selectedText = readSelectionContext(elements.textLayer)?.selected ?? "";
}

function annotate() {
  const text = state.selectedText;
  state.selectedText = "";

  notesDialog.open(
    { type: "book", id: state.currentBookId, title: elements.readerTitle.textContent },
    { kind: text ? "quote" : "note", text, place: viewer.page }
  );
}

// Marca na página as citações guardadas deste livro.
async function refreshHighlights() {
  const bookId = state.currentBookId;
  const page = viewer.page;
  if (!bookId) return;

  try {
    const notes = await getNotes(bookId);
    // Enquanto as notas carregavam, o usuário pode ter mudado de página.
    if (bookId !== state.currentBookId || page !== viewer.page) return;

    const quotes = notes.filter(
      (note) => note.kind === "quote" && note.place === String(page)
    );
    highlightQuotes(elements.textLayer, quotes.map((note) => note.text));
  } catch (error) {
    console.error("Erro ao destacar citações:", error);
  }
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
  if (!state.currentBookId || document.querySelector("dialog[open]")) return;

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

  elements.addButton.addEventListener("click", () => itemForm.open(catalog.type));

  elements.prevButton.addEventListener("click", goToPreviousPage);
  elements.nextButton.addEventListener("click", goToNextPage);
  elements.pageInput.addEventListener("change", handlePageInput);
  elements.annotateButton.addEventListener("pointerdown", rememberSelection);
  elements.annotateButton.addEventListener("click", annotate);
  elements.backButton.addEventListener("click", closeBook);

  elements.stage.addEventListener("click", handleStageClick);

  // Toque e mouse atravessam as zonas (ver .edge no CSS) e são tratados pelo
  // palco. Estes eventos atendem teclado e leitores de tela.
  elements.leftZone.addEventListener("click", goToPreviousPage);
  elements.rightZone.addEventListener("click", goToNextPage);

  document.addEventListener("keydown", handleKeyboardNavigation);

  // O botão "voltar" do navegador também sai do leitor.
  window.addEventListener("hashchange", () =>
    state.currentBookId ? closeBook() : refreshView()
  );
}

// ---------- Inicialização ----------

registerEvents();
refreshView();
