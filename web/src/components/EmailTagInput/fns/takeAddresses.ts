import { isEmail } from "@/src/components/EmailTagInput/fns/isEmail";

/** Commas and semicolons, and the line and cell breaks of a pasted column or row. */
const EXPLICIT_SEPARATOR = /[,;\r\n\t]/;
const WHITESPACE = /\s+/;
/** A display name in quotes may hold a separator: `"Ross, Bob" <bob@acme.example>`. */
const QUOTED_NAME = /"[^"]*"/g;
/** An email client's `Name <address>` form. */
const BRACKETED_ADDRESS = /<\s*([^<>\s]*@[^<>\s]*)\s*>/;

/** The address in `Name <address>`, and the text before and after it. */
function takeBracketed(chunk: string) {
  const match = chunk.match(BRACKETED_ADDRESS);
  if (!match || match.index === undefined) return undefined;
  return {
    address: match[1]!,
    before: chunk.slice(0, match.index).split(WHITESPACE),
    after: chunk.slice(match.index + match[0].length),
  };
}

/**
 * Addresses in a chunk the user ended with a comma, Enter, or blur. When no word
 * is an address on its own, the fragments touching the `@` are joined
 * (`ada@ x.com`, `ada @x.com`); other words stay, so a search word in front is
 * not glued into the address.
 */
function parseEndedChunk(chunk: string) {
  const bracketed = takeBracketed(chunk);
  if (bracketed) {
    // Words before the bracket are its display name, except addresses of their own.
    return {
      addresses: [
        ...bracketed.before.filter((word) => word.includes("@")),
        bracketed.address,
      ],
      leftover: bracketed.after
        .split(WHITESPACE)
        .filter((word) => word.length > 0),
    };
  }
  const words = chunk.split(WHITESPACE).filter((word) => word.length > 0);
  const atIndex = words.findIndex((word) => word.includes("@"));
  if (atIndex !== -1 && !words.some(isEmail)) {
    const atWord = words[atIndex]!;
    const start = atWord.startsWith("@") ? Math.max(atIndex - 1, 0) : atIndex;
    const end = atWord.endsWith("@") ? atIndex + 1 : atIndex;
    const joined = words.slice(start, end + 1).join("");
    if (isEmail(joined)) {
      return {
        addresses: [joined],
        leftover: [...words.slice(0, start), ...words.slice(end + 1)],
      };
    }
  }
  return {
    addresses: words.filter((word) => word.includes("@")),
    leftover: words.filter((word) => !word.includes("@")),
  };
}

/** Addresses a space already ended in the chunk still being typed. */
function parseTypingChunk(chunk: string) {
  // A closed bracket ends the address; what follows is still being typed.
  const bracketed = takeBracketed(chunk);
  if (bracketed) {
    return {
      addresses: [...bracketed.before.filter(isEmail), bracketed.address],
      leftover: [bracketed.after.trim()],
    };
  }
  const words = chunk.split(WHITESPACE);
  const typingWord = words.pop() ?? "";
  const endedWords = words.filter((word) => word.length > 0);
  return {
    addresses: endedWords.filter(isEmail),
    leftover: [...endedWords.filter((word) => !isEmail(word)), typingWord],
  };
}

/**
 * Splits the input's text into addresses to turn into chips and the text that
 * stays in the input, so stray commas and spaces never cut an address.
 *
 * While typing (`isTyping`), a comma, semicolon, line or cell break, or the
 * closing bracket of `Name <address>` ends an address, and a space
 * ends it only once it is valid; the rest stays as typed. Otherwise (Enter,
 * blur) everything with an `@` becomes a chip. Text without an `@` always stays,
 * since it is a member search.
 */
export function takeAddresses(
  text: string,
  { isTyping }: { isTyping: boolean },
) {
  const chunks = text.replace(QUOTED_NAME, " ").split(EXPLICIT_SEPARATOR);
  const typingChunk = isTyping ? (chunks.pop() ?? "") : undefined;
  const parts = chunks.map(parseEndedChunk);
  if (typingChunk !== undefined) parts.push(parseTypingChunk(typingChunk));

  const addresses = parts.flatMap((part) => part.addresses);
  if (addresses.length === 0) return { addresses, rest: text };
  return {
    addresses,
    rest: parts.flatMap((part) => part.leftover).join(" "),
  };
}
