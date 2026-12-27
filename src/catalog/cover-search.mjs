// Busca de capas em serviços públicos, sem chave. É opcional e só acontece
// quando o usuário pede: título e autor da ficha são enviados na consulta.
//
// Livros: Open Library. Filmes e álbuns: imagem principal do artigo da
// Wikipédia (em inglês e em português), que costuma ser o pôster ou a capa.

const TIMEOUT_MS = 15_000;

const words = (...parts) => parts.filter(Boolean).join(" ").trim();

function openLibrary({ title, author }) {
  const params = new URLSearchParams({
    q: words(title, author),
    fields: "title,author_name,first_publish_year,cover_i",
    limit: "12",
  });

  return {
    url: `https://openlibrary.org/search.json?${params}`,
    parse: (data) =>
      (data.docs ?? [])
        .filter((doc) => doc.cover_i > 0)
        .map((doc) => {
          const cover = `https://covers.openlibrary.org/b/id/${doc.cover_i}`;
          return {
            label: words(doc.title, doc.first_publish_year && `(${doc.first_publish_year})`),
            thumbnail: `${cover}-M.jpg`,
            image: `${cover}-L.jpg`,
          };
        }),
  };
}

function wikipedia(language, search) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    origin: "*",
    generator: "search",
    gsrsearch: search,
    gsrlimit: "6",
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: "500",
    pilicense: "any", // pôsteres e capas não têm licença livre
  });

  return {
    url: `https://${language}.wikipedia.org/w/api.php?${params}`,
    parse: (data) =>
      (data.query?.pages ?? [])
        .filter((page) => page.thumbnail?.source)
        .sort((a, b) => a.index - b.index)
        .map((page) => ({
          label: page.title,
          thumbnail: page.thumbnail.source,
          image: page.thumbnail.source,
        })),
  };
}

const SOURCES = {
  book: (item) => [openLibrary(item)],
  movie: ({ title, originalTitle, year }) => [
    wikipedia("en", words(originalTitle || title, year, "film")),
    wikipedia("pt", words(title, year, "filme")),
  ],
  album: ({ title, artist }) => [
    wikipedia("en", words(title, artist, "album")),
    wikipedia("pt", words(title, artist, "álbum")),
  ],
};

/**
 * Capas encontradas para a ficha: [{ label, thumbnail, image }].
 * Um serviço fora do ar não impede os outros; se todos falharem, lança erro.
 */
export async function searchCovers(type, item, fetchFn = fetch) {
  const results = await Promise.allSettled(
    SOURCES[type](item).map(async ({ url, parse }) => {
      const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`);
      return parse(await response.json());
    })
  );

  const found = results.filter((result) => result.status === "fulfilled");
  if (!found.length) throw results[0].reason;

  const byImage = new Map(
    found.flatMap((result) => result.value).map((cover) => [cover.image, cover])
  );
  return [...byImage.values()];
}

/** Baixa uma imagem. Muitos sites não deixam outra página ler as deles. */
export async function downloadImage(url, fetchFn = fetch) {
  const response = await fetchFn(url, {
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${url}`);
  return response.blob();
}

/** Busca de imagens comum, para copiar uma e colar na ficha. */
export function imageSearchUrl(type, item) {
  const kind = { book: "capa livro", movie: "pôster filme", album: "capa álbum" }[type];
  const query = words(item.title, item.author ?? item.director ?? item.artist, kind);
  return `https://www.google.com/search?udm=2&q=${encodeURIComponent(query)}`;
}
