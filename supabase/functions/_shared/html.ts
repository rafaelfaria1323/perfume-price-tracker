// The shops write accents as HTML entities, in texts and in attributes.
const ACCENTS: Record<string, string> = {
  grave: "\u0300",
  acute: "\u0301",
  circ: "\u0302",
  tilde: "\u0303",
  uml: "\u0308",
  ring: "\u030a",
  cedil: "\u0327",
};
const NAMED: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  rsquo: "’",
  reg: "",
  trade: "",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  ordm: "º",
  deg: "°",
  oelig: "œ",
  aelig: "æ",
};

export function decodeEntities(text: string): string {
  return text.replace(
    /&(?:#(\d{1,6})|#x([\da-f]{1,6})|([a-z]+));/gi,
    (whole, decimal, hex, name) => {
      if (name) {
        const accented = name.match(
          /^([a-z])(grave|acute|circ|tilde|uml|ring|cedil)$/i,
        );
        return accented
          ? (accented[1] + ACCENTS[accented[2]]).normalize("NFC")
          : NAMED[name] ?? whole;
      }
      const code = decimal ? Number(decimal) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    },
  );
}
