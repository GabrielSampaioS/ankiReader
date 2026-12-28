/** Consultas externas opcionais para uma palavra ou expressão em inglês. */
export function dictionaryLinks(text) {
  const query = encodeURIComponent(text.trim());

  return [
    { label: "Definição ↗", url: `https://en.wiktionary.org/w/index.php?search=${query}` },
    {
      label: "Tradução ↗",
      url: `https://translate.google.com/?sl=en&tl=pt&op=translate&text=${query}`,
    },
  ];
}
