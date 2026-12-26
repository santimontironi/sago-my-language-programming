import { SagoError } from "./errors.js";
import { keywords, symbols, type Token, type TokenType } from "./token.js";

// Forma que tiene cada parte del código. La "y" hace que se busque justo en la
// posición actual, y no más adelante.
const spacePattern = /[^\S\n]+/y;
const commentPattern = /\/\/[^\n]*/y;
const numberPattern = /\d+(\.\d+)?/y;
const wordPattern = /[A-Za-z_][A-Za-z0-9_]*/y;
const stringPattern = /"([^"\\\n]|\\[^\n])*"/y;
const unclosedStringPattern = /"[^\r\n]*/y;

// Letras que Sago no acepta en los nombres, como "ñ" o "á".
const letterPattern = /[\p{L}\p{M}]/u;

// Convierte el texto de un programa en su lista de tokens. Si el texto es una
// parte de otro, se le indica en qué línea y columna empieza.
export function tokenize(source: string, startLine = 1, startColumn = 1): Token[] {
  const tokens: Token[] = [];
  let position = 0;
  let line = startLine;
  let lineStart = 1 - startColumn;
  let openBrackets = 0;

  // Devuelve el texto que coincide en la posición actual, o undefined.
  function match(pattern: RegExp): string | undefined {
    pattern.lastIndex = position;
    return pattern.exec(source)?.[0];
  }

  // Guarda un token y avanza hasta el final de su texto.
  function addToken(type: TokenType, text: string): void {
    tokens.push({ type, text, line, column: position - lineStart + 1 });
    position += text.length;
  }

  // Crea un error que marca el texto indicado en la posición actual.
  function errorAt(text: string, message: string, tip?: string): SagoError {
    const column = position - lineStart + 1;
    return new SagoError({ stage: "lexer", message, line, column, length: text.length, tip });
  }

  while (position < source.length) {
    const ignored = match(spacePattern) ?? match(commentPattern);
    if (ignored) {
      position += ignored.length;
      continue;
    }

    if (source[position] === "\n") {
      // Varios saltos seguidos cuentan como uno, y dentro de ( ) y [ ] se ignoran.
      if (openBrackets === 0 && tokens.at(-1)?.type !== "Newline") {
        addToken("Newline", "\n");
      } else {
        position++;
      }
      line++;
      lineStart = position;
      continue;
    }

    const number = match(numberPattern);
    if (number) {
      addToken("Number", number);
      continue;
    }

    const word = match(wordPattern);
    if (word) {
      addToken(keywords.find((keyword) => keyword === word) ?? "Identifier", word);
      continue;
    }

    const string = match(stringPattern);
    if (string) {
      addToken("String", string);
      continue;
    }

    const unclosedString = match(unclosedStringPattern);
    if (unclosedString) {
      throw errorAt(unclosedString, "This text is missing its closing quote.");
    }

    const symbol = symbols.find((candidate) => source.startsWith(candidate, position));
    if (symbol) {
      if (symbol === "(" || symbol === "[") openBrackets++;
      // Un cierre de más no resta: ese error lo informa el parser.
      if ((symbol === ")" || symbol === "]") && openBrackets > 0) openBrackets--;
      addToken(symbol, symbol);
      continue;
    }

    const unknown = String.fromCodePoint(source.codePointAt(position)!);
    throw errorAt(
      unknown,
      `I don't know what '${unknown}' means here.`,
      letterPattern.test(unknown)
        ? "Names can only use letters without accents, numbers and _."
        : undefined,
    );
  }

  addToken("EndOfFile", "");
  return tokens;
}
