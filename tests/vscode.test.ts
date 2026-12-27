import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { builtins } from "../src/builtins.js";
import { keywords } from "../src/token.js";

const grammar = readFileSync("vscode/syntaxes/sago.tmLanguage.json", "utf8");

test.each([...keywords, ...Object.keys(builtins)])("the VS Code extension colors '%s'", (word) => {
  // Las palabras están en listas como (box|seal|fn).
  expect(grammar).toMatch(new RegExp(`[(|]${word}[|)]`));
});
