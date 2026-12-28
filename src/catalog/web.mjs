// Consulta a serviços públicos, sempre a pedido do usuário.

const TIMEOUT_MS = 15_000;
const RETRY_MS = 1_500;

/** Junta os textos preenchidos com espaço. */
export const words = (...parts) => parts.filter(Boolean).join(" ").trim();

export async function request(url, fetchFn = fetch, options = {}) {
  const response = await fetchFn(url, {
    ...options,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw Object.assign(new Error(`HTTP ${response.status} em ${url}`), {
      status: response.status,
    });
  }
  return response;
}

/** Serviços gratuitos recusam (429/503) quando estão cheios: tenta mais uma vez. */
export async function getJson(url, fetchFn) {
  let response;
  try {
    response = await request(url, fetchFn);
  } catch (error) {
    if (error.status !== 429 && error.status !== 503) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    response = await request(url, fetchFn);
  }
  return response.json();
}

/** Endereço da API de um site da Wikimedia (Wikipédia, Wikidata). */
export function wikimediaUrl(host, params) {
  const query = new URLSearchParams({
    format: "json",
    formatversion: "2",
    origin: "*", // permite a consulta direto do navegador
    ...params,
  });
  return `https://${host}/w/api.php?${query}`;
}

/** Capas da Open Library: a grande e, se ela falhar, a média. */
export function openLibraryCover(id) {
  const cover = `https://covers.openlibrary.org/b/id/${id}`;
  return { thumbnail: `${cover}-M.jpg`, image: `${cover}-L.jpg` };
}
