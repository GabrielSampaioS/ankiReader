// Tipos de obra do acervo. As fichas, os filtros e o armazenamento seguem esta
// configuração: um campo novo entra aqui, não em cada tela.

const YEAR = { name: "year", label: "Ano", kind: "year" };
const GENRES = {
  name: "genres",
  label: "Gêneros (separados por vírgula)",
  kind: "genres",
  wide: true,
};

export const TYPES = {
  book: {
    store: "books",
    route: "livros",
    singular: "livro",
    plural: "livros",
    heading: "Minha biblioteca",
    caption: "Seus livros, seu ritmo de aprendizado.",
    emptyHint: "Importe um PDF ou use “Adicionar livro” para registrar um livro físico.",
    creator: "author",
    fields: [
      { name: "title", label: "Título", kind: "text", wide: true },
      { name: "author", label: "Autor", kind: "text", wide: true },
      { name: "publisher", label: "Editora", kind: "text" },
      { ...YEAR, label: "Ano de publicação" },
      GENRES,
      { name: "startedAt", label: "Início da leitura", kind: "date" },
      { name: "finishedAt", label: "Conclusão", kind: "date" },
    ],
    statuses: {
      want: "Quero ler",
      reading: "Lendo",
      finished: "Concluído",
      paused: "Pausado",
      abandoned: "Abandonado",
    },
    inProgress: "reading", // a obra em foco no topo da coleção
    // Data sugerida (hoje) ao mudar para cada status.
    statusDates: { reading: "startedAt", finished: "finishedAt" },
    noteKinds: { quote: "Citação", note: "Anotação" },
    placeLabel: "Página (opcional)",
    placePrefix: "p. ",
  },

  movie: {
    store: "movies",
    route: "filmes",
    singular: "filme",
    plural: "filmes",
    heading: "Meus filmes",
    caption: "O que você viu e o que ficou de cada filme.",
    emptyHint: "Registre um filme que você viu ou quer ver.",
    creator: "director",
    fields: [
      { name: "title", label: "Título", kind: "text", wide: true },
      { name: "originalTitle", label: "Título original", kind: "text", wide: true },
      { name: "director", label: "Direção", kind: "text" },
      { ...YEAR, label: "Ano de lançamento" },
      GENRES,
      { name: "viewings", label: "Quando assisti", kind: "dates", wide: true },
    ],
    statuses: {
      want: "Quero assistir",
      watching: "Assistindo",
      watched: "Assistido",
    },
    inProgress: "watching",
    statusDates: { watched: "viewings" },
    noteKinds: { scene: "Cena", quote: "Diálogo ou citação", note: "Anotação" },
    placeLabel: "Momento (opcional, ex.: 1:12:30)",
    placePrefix: "",
  },

  album: {
    store: "albums",
    route: "musica",
    singular: "álbum",
    plural: "álbuns",
    heading: "Minha música",
    caption: "Álbuns descobertos e o que eles despertaram.",
    emptyHint: "Registre um álbum que você descobriu ou quer conhecer.",
    creator: "artist",
    fields: [
      { name: "title", label: "Álbum", kind: "text", wide: true },
      { name: "artist", label: "Artista", kind: "text" },
      YEAR,
      GENRES,
      { name: "discoveredAt", label: "Descoberto em", kind: "date" },
    ],
    statuses: { want: "Quero ouvir", listened: "Ouvido" },
    statusDates: { listened: "discoveredAt" },
    noteKinds: { note: "Anotação", quote: "Letra ou citação" },
    placeLabel: "Faixa (opcional)",
    placePrefix: "",
  },
};

export const RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5];

/** 3.5 vira "★★★½". */
export function formatRating(rating) {
  return "★".repeat(Math.floor(rating)) + (rating % 1 ? "½" : "");
}
