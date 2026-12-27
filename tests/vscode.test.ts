import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";
import { builtins } from "../src/builtins.js";
import { tokenize } from "../src/lexer.js";
import { parse } from "../src/parser.js";
import { keywords } from "../src/token.js";
// @ts-expect-error: la extensión está escrita en JavaScript, sin tipos.
import { activate } from "../vscode/extension.js";

const grammar = readFileSync("vscode/syntaxes/sago.tmLanguage.json", "utf8");
const snippets: Record<string, { prefix: string; body: string[] }> = readJson("vscode/snippets/sago.json");

function readJson(path: string) {
  return JSON.parse(readFileSync(path, "utf8"));
}

// Imita la parte de VS Code que usa la extensión: guarda las funciones que
// registra y los problemas que marca.
const editor = vi.hoisted(() => ({
  problems: new Map<string, any[]>(),
  open: (_document: unknown) => {},
  change: (_event: unknown) => {},
  close: (_document: unknown) => {},
}));

vi.mock("vscode", () => ({
  languages: { createDiagnosticCollection: () => editor.problems },
  workspace: {
    textDocuments: [],
    onDidOpenTextDocument: (listener: typeof editor.open) => (editor.open = listener),
    onDidChangeTextDocument: (listener: typeof editor.change) => (editor.change = listener),
    onDidCloseTextDocument: (listener: typeof editor.close) => (editor.close = listener),
  },
  Range: class {
    start: { line: number; character: number };
    end: { line: number; character: number };
    constructor(line: number, from: number, endLine: number, to: number) {
      this.start = { line, character: from };
      this.end = { line: endLine, character: to };
    }
    get isEmpty() {
      return this.start.character === this.end.character;
    }
  },
  Diagnostic: class {
    constructor(readonly range: unknown, readonly message: string) {}
  },
}));

const { Range } = await import("vscode" as string);

// Un archivo abierto en el editor.
function documentOf(source: string, languageId = "sago") {
  return {
    uri: "program",
    languageId,
    getText: () => source,
    validateRange({ start, end }: any) {
      const { length } = source.split("\n")[start.line];
      return new Range(start.line, Math.min(start.character, length), end.line, Math.min(end.character, length));
    },
  };
}

test.each([...keywords, ...Object.keys(builtins)])("the VS Code extension colors '%s'", (word) => {
  // Las palabras están en listas como (box|seal|fn).
  expect(grammar).toMatch(new RegExp(`[(|]${word}[|)]`));
});

test("marks the error while typing and clears it when it is fixed", () => {
  activate({ subscriptions: [] });
  editor.open(documentOf('box name as string = "Ana"\nsay(nmae)'));
  expect(editor.problems.get("program")).toMatchObject([
    {
      message: "I can't find anything called 'nmae'.\nTip: Did you mean 'name'?",
      range: { start: { line: 1, character: 4 }, end: { line: 1, character: 8 } },
    },
  ]);

  editor.change({ document: documentOf('box name as string = "Ana"\nsay(name)') });
  expect(editor.problems.get("program")).toEqual([]);

  editor.close(documentOf(""));
  editor.open(documentOf("say(nmae)", "plaintext"));
  expect(editor.problems.size).toBe(0);
});

test("marks the last character when the line ended too soon", () => {
  activate({ subscriptions: [] });
  editor.open(documentOf("box age as number =\n"));
  expect(editor.problems.get("program")).toMatchObject([
    { range: { start: { line: 0, character: 18 }, end: { line: 0, character: 19 } } },
  ]);
});

test.each(Object.values(snippets))("the snippet '$prefix' is valid Sago", ({ body }) => {
  // Reemplaza cada lugar para completar por su texto o por su primera opción.
  const source = body
    .join("\n")
    .replace(/\$\{\d+\|([^,|]+)[^}]*\}/g, "$1")
    .replace(/\$\{\d+:([^}]*)\}/g, "$1")
    .replace(/\$\d/g, "");
  expect(source).not.toContain("$");
  expect(() => parse(tokenize(source))).not.toThrow();
});

test("the extension has the same version as Sago", () => {
  expect(readJson("vscode/package.json").version).toBe(readJson("package.json").version);
});
