import { expect, test } from "vitest";
import { SagoError } from "../src/errors.js";
import { tokenize } from "../src/lexer.js";
import { keywords, symbols } from "../src/token.js";

// Devuelve solo los tipos de los tokens, sin el EndOfFile final.
function typesOf(source: string): string[] {
  return tokenize(source).slice(0, -1).map((token) => token.type);
}

// Devuelve solo los textos de los tokens, sin el EndOfFile final.
function textsOf(source: string): string[] {
  return tokenize(source).slice(0, -1).map((token) => token.text);
}

// Devuelve el error que lanza el lexer con ese programa.
function errorOf(source: string): SagoError {
  try {
    tokenize(source);
  } catch (error) {
    if (error instanceof SagoError) return error;
    throw error;
  }
  throw new Error("The lexer did not fail");
}

test("splits a declaration into tokens", () => {
  expect(tokenize("box age = 20 + 1")).toEqual([
    { type: "box", text: "box", line: 1, column: 1 },
    { type: "Identifier", text: "age", line: 1, column: 5 },
    { type: "=", text: "=", line: 1, column: 9 },
    { type: "Number", text: "20", line: 1, column: 11 },
    { type: "+", text: "+", line: 1, column: 14 },
    { type: "Number", text: "1", line: 1, column: 16 },
    { type: "EndOfFile", text: "", line: 1, column: 17 },
  ]);
});

test("recognizes every keyword and symbol", () => {
  expect(typesOf(keywords.join(" "))).toEqual([...keywords]);
  expect(typesOf(symbols.join(" "))).toEqual([...symbols]);
});

test("does not need spaces between tokens", () => {
  expect(textsOf("a>=1==b")).toEqual(["a", ">=", "1", "==", "b"]);
});

test("reads built-in names and names that contain a keyword as identifiers", () => {
  expect(typesOf("say number boxes Box _a1")).toEqual(Array(5).fill("Identifier"));
});

test("tells decimals and ranges apart", () => {
  expect(textsOf("1.5")).toEqual(["1.5"]);
  expect(textsOf("1..3")).toEqual(["1", "..", "3"]);
  expect(textsOf("1.5..3")).toEqual(["1.5", "..", "3"]);
});

test("keeps strings exactly as they are written", () => {
  const source = String.raw`"Hello {name} \"\{\\" "" "// año"`;
  expect(textsOf(source)).toEqual([String.raw`"Hello {name} \"\{\\"`, '""', '"// año"']);
});

test("ignores comments", () => {
  expect(typesOf("1 // one\n// two\n2")).toEqual(["Number", "Newline", "Number"]);
});

test("joins repeated newlines and keeps the positions right", () => {
  const tokens = tokenize("a\r\n\r\n  b");
  expect(tokens.map((token) => token.type)).toEqual([
    "Identifier", "Newline", "Identifier", "EndOfFile",
  ]);
  expect(tokens[2]).toMatchObject({ line: 3, column: 3 });
});

test("ignores newlines inside ( ) and [ ], but not inside { }", () => {
  expect(typesOf("(\n[\n]\n)\n")).toEqual(["(", "[", "]", ")", "Newline"]);
  expect(typesOf("{\n}")).toEqual(["{", "Newline", "}"]);
});

test("reports a string without its closing quote", () => {
  for (const unclosed of ['"Ana', String.raw`"Ana\"`]) {
    expect(errorOf(`box a = 1\r\nbox name = ${unclosed}\r\n`)).toMatchObject({
      stage: "lexer",
      message: "This text is missing its closing quote.",
      line: 2,
      column: 12,
      length: unclosed.length,
    });
  }
});

test("reports an unknown character", () => {
  const error = errorOf("5 @ 3");
  expect(error).toMatchObject({
    message: "I don't know what '@' means here.", line: 1, column: 3, length: 1,
  });
  expect(error.tip).toBeUndefined();
});

test("explains which letters a name can use", () => {
  expect(errorOf("box año = 20")).toMatchObject({
    message: "I don't know what 'ñ' means here.",
    column: 6,
    tip: "Names can only use letters without accents, numbers and _.",
  });
});
