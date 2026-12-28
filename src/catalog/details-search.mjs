// Busca dos dados de uma obra em serviços públicos, sem chave. É opcional e só
// acontece quando o usuário pede: saem do dispositivo apenas o título, o autor
// e o ano digitados na ficha.
//
// Cada resultado é { details, images, thumbnail }: `details` usa os campos da
// ficha e `images` são endereços da capa, do preferido ao alternativo.

import { foldText } from "../shared/text.mjs";
import { words, getJson, wikimediaUrl, openLibraryCover } from "./web.mjs";

const LIMIT = 10;

// ---------- Livros: Open Library ----------

// Os assuntos vêm em inglês e misturados ("Reminiscing in old age"): só os
// gêneros conhecidos entram na ficha, em português.
const BOOK_GENRES = {
  "fantasy fiction": "Fantasia",
  fantasy: "Fantasia",
  "science fiction": "Ficção científica",
  "historical fiction": "Ficção histórica",
  "horror tales": "Terror",
  horror: "Terror",
  "detective and mystery stories": "Mistério",
  mystery: "Mistério",
  thrillers: "Suspense",
  suspense: "Suspense",
  "love stories": "Romance",
  romance: "Romance",
  "short stories": "Contos",
  poetry: "Poesia",
  drama: "Teatro",
  biography: "Biografia",
  autobiography: "Autobiografia",
  essays: "Ensaios",
  philosophy: "Filosofia",
  psychology: "Psicologia",
  history: "História",
  politics: "Política",
  "political science": "Política",
  sociology: "Sociologia",
  economics: "Economia",
  science: "Ciência",
  religion: "Religião",
  art: "Arte",
  "comic books, strips": "Quadrinhos",
  "graphic novels": "Quadrinhos",
  "children's fiction": "Infantil",
  "juvenile fiction": "Infantojuvenil",
  "young adult fiction": "Infantojuvenil",
  "self-help": "Autoajuda",
  fiction: "Ficção",
};

function bookGenres(subjects = []) {
  const known = subjects.map((subject) => BOOK_GENRES[subject.toLowerCase()]).filter(Boolean);
  const genres = [...new Set(known)];
  const specific = genres.filter((genre) => genre !== "Ficção");
  return (specific.length ? specific : genres).slice(0, 3);
}

async function searchBooks({ title, author }, fetchFn) {
  const params = new URLSearchParams({
    q: words(title, author),
    lang: "pt", // havendo edição em português, ela é a escolhida
    limit: LIMIT,
    // Sem "key" a Open Library não devolve as edições.
    fields:
      "key,title,author_name,first_publish_year,cover_i,subject," +
      "editions,editions.title,editions.publisher,editions.cover_i",
  });
  const data = await getJson(`https://openlibrary.org/search.json?${params}`, fetchFn);

  return (data.docs ?? []).map((doc) => {
    // Quem digita "The Hobbit" quer o original, não a edição "O Hobbit".
    const isOriginal = foldText(doc.title) === foldText(title);
    const found = doc.editions?.docs?.[0];
    const edition = isOriginal && foldText(found?.title) !== foldText(title) ? null : found;
    const coverId = [edition?.cover_i, doc.cover_i].find((id) => id > 0);
    const cover = coverId && openLibraryCover(coverId);

    return {
      details: {
        title: edition?.title ?? doc.title,
        author: doc.author_name?.slice(0, 3).join(", "),
        publisher: edition?.publisher?.[0],
        year: doc.first_publish_year,
        genres: bookGenres(doc.subject),
      },
      images: cover ? [cover.image, cover.thumbnail] : [],
      thumbnail: cover?.thumbnail,
    };
  });
}

// ---------- Filmes: Wikidata, com o pôster da Wikipédia ----------

// "É um(a)": filme, longa e curta de animação, telefilme, curta-metragem...
const FILM_KINDS = ["Q11424", "Q202866", "Q29168811", "Q506240", "Q24862", "Q17517379"];
const LANGUAGES = ["pt-br", "pt", "en", "mul"];

const label = (entity) =>
  LANGUAGES.map((language) => entity?.labels?.[language]?.value).find(Boolean);

const claims = (entity, property) =>
  (entity.claims?.[property] ?? [])
    .map((claim) => claim.mainsnak?.datavalue?.value)
    .filter(Boolean);

async function getEntities(ids, props, fetchFn) {
  if (!ids.length) return {};
  const url = wikimediaUrl("www.wikidata.org", {
    action: "wbgetentities",
    ids: ids.join("|"),
    props,
    languages: LANGUAGES.join("|"),
    sitefilter: "enwiki",
  });
  return (await getJson(url, fetchFn)).entities ?? {};
}

/** Título do artigo → pôster. Sem eles a busca continua útil. */
async function getPosters(titles, fetchFn) {
  if (!titles.length) return new Map();
  const url = wikimediaUrl("en.wikipedia.org", {
    action: "query",
    titles: titles.join("|"),
    prop: "pageimages",
    piprop: "thumbnail",
    pithumbsize: "500",
    pilimit: "50",
    pilicense: "any", // pôsteres não têm licença livre
  });

  try {
    const { query } = await getJson(url, fetchFn);
    return new Map((query?.pages ?? []).map((page) => [page.title, page.thumbnail?.source]));
  } catch {
    return new Map();
  }
}

async function searchFilms({ title }, fetchFn) {
  const found = await getJson(
    wikimediaUrl("www.wikidata.org", {
      action: "query",
      list: "search",
      srsearch: `${title} haswbstatement:${FILM_KINDS.map((id) => `P31=${id}`).join("|")}`,
      srlimit: LIMIT,
    }),
    fetchFn
  );
  const ids = (found.query?.search ?? []).map((result) => result.title);
  const entities = await getEntities(ids, "labels|claims|sitelinks", fetchFn);

  const films = ids
    .map((id) => entities[id])
    .filter(label)
    .map((entity) => ({
      entity,
      directors: claims(entity, "P57").slice(0, 2).map((value) => value.id),
      genres: claims(entity, "P136").slice(0, 3).map((value) => value.id),
      article: entity.sitelinks?.enwiki?.title,
    }));

  const linkedIds = [...new Set(films.flatMap((film) => [...film.directors, ...film.genres]))];
  const [linked, posters] = await Promise.all([
    getEntities(linkedIds.slice(0, 50), "labels", fetchFn), // 50 é o limite da API
    getPosters(films.map((film) => film.article).filter(Boolean), fetchFn),
  ]);
  const names = (ids) => ids.map((id) => label(linked[id])).filter(Boolean);

  return films.map(({ entity, directors, genres, article }) => {
    const years = claims(entity, "P577").map((value) => Number(value.time?.slice(1, 5)));
    const poster = posters.get(article);

    return {
      details: {
        title: label(entity),
        originalTitle: claims(entity, "P1476")[0]?.text,
        director: names(directors).join(", "),
        year: years.length ? Math.min(...years) : undefined,
        genres: names(genres).map((name) => name.replace(/^filme (de |d[oa] |sobre )?/i, "")),
      },
      images: poster ? [poster] : [],
      thumbnail: poster,
    };
  });
}

// ---------- Álbuns: MusicBrainz, com a capa do Cover Art Archive ----------

const escapeQuery = (text) => text.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, "\\$&");

async function searchAlbums({ title, artist }, fetchFn) {
  const query = [
    `releasegroup:(${escapeQuery(title)})`,
    artist && `artist:(${escapeQuery(artist)})`,
    "primarytype:(album OR ep)",
  ];
  const params = new URLSearchParams({
    query: query.filter(Boolean).join(" AND "),
    fmt: "json",
    limit: LIMIT,
  });
  const data = await getJson(`https://musicbrainz.org/ws/2/release-group?${params}`, fetchFn);

  // Mesmo título: o disco com mais edições costuma ser o procurado.
  const groups = (data["release-groups"] ?? []).sort(
    (a, b) => b.score - a.score || b.count - a.count
  );

  return groups.map((group) => {
    const cover = `https://coverartarchive.org/release-group/${group.id}/front`;
    const tags = (group.tags ?? []).filter((tag) => tag.count > 0);

    return {
      details: {
        title: group.title,
        artist: (group["artist-credit"] ?? [])
          .map((credit) => credit.name + (credit.joinphrase ?? ""))
          .join(""),
        year: Number(group["first-release-date"]?.slice(0, 4)) || undefined,
        genres: tags
          .sort((a, b) => b.count - a.count)
          .slice(0, 3)
          .map((tag) => tag.name),
      },
      images: [`${cover}-500`],
      thumbnail: `${cover}-250`,
    };
  });
}

// ---------- Busca ----------

const SOURCES = {
  book: { name: "Open Library", search: searchBooks },
  movie: { name: "Wikidata e Wikipédia", search: searchFilms },
  album: { name: "MusicBrainz", search: searchAlbums },
};

export const sourceName = (type) => SOURCES[type].name;

/** Obras parecidas com o que foi digitado. Lança erro se o serviço falhar. */
export async function searchDetails(type, item, fetchFn = fetch) {
  const results = await SOURCES[type].search(item, fetchFn);

  // Título idêntico e ano digitado desempatam; o resto segue a ordem do serviço.
  const score = ({ details }) =>
    (foldText(details.title) === foldText(item.title) ? 1 : 0) +
    (item.year && String(details.year) === String(item.year) ? 2 : 0);
  return results.sort((a, b) => score(b) - score(a));
}
