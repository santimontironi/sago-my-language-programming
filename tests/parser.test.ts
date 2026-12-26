import { expect, test } from "vitest";
import type { Expression, Statement } from "../src/ast.js";
import { SagoError } from "../src/errors.js";
import { tokenize } from "../src/lexer.js";
import { parse } from "../src/parser.js";

// Pasa el programa por el lexer y el parser.
function parseSource(source: string): Statement[] {
  return parse(tokenize(source));
}

// Escribe una expresión con todos sus paréntesis, para ver qué se resuelve primero.
function show(node: Expression): string {
  switch (node.kind) {
    case "Literal":
      return String(node.value);
    case "Variable":
      return node.name;
    case "Unary":
      return `(-${show(node.operand)})`;
    case "Binary":
      return `(${show(node.left)} ${node.operator} ${show(node.right)})`;
    case "Call":
      return `${node.name}(${node.args.map(show).join(", ")})`;
  }
}

// Muestra la expresión de un programa que tiene una sola.
function showSource(source: string): string {
  const [statement] = parseSource(source);
  if (statement.kind !== "ExpressionStatement") throw new Error("Not an expression");
  return show(statement.expression);
}

// Devuelve el error que lanza el parser con ese programa.
function errorOf(source: string): SagoError {
  const tokens = tokenize(source);
  try {
    parse(tokens);
  } catch (error) {
    if (error instanceof SagoError) return error;
    throw error;
  }
  throw new Error("The parser did not fail");
}

test("builds the tree of a declaration", () => {
  expect(parseSource("box age = 20 + 1")).toEqual([
    {
      kind: "Declare",
      name: "age",
      sealed: false,
      type: undefined,
      line: 1,
      column: 1,
      length: 16,
      value: {
        kind: "Binary",
        operator: "+",
        line: 1,
        column: 11,
        length: 6,
        left: { kind: "Literal", value: 20, line: 1, column: 11, length: 2 },
        right: { kind: "Literal", value: 1, line: 1, column: 16, length: 1 },
      },
    },
  ]);
});

test("tells seal and box apart", () => {
  expect(parseSource("seal ready = true")).toMatchObject([
    { kind: "Declare", name: "ready", sealed: true, value: { kind: "Literal", value: true } },
  ]);
});

test("reads every type", () => {
  for (const name of ["number", "string", "bool"]) {
    expect(parseSource(`box a as ${name} = 1`)).toMatchObject([{ type: { kind: "Simple", name } }]);
  }
  expect(parseSource("box a as dict of list of number = 1")).toMatchObject([
    { type: { kind: "Dict", of: { kind: "List", of: { kind: "Simple", name: "number" } } } },
  ]);
});

test("respects the order of operations", () => {
  expect(showSource("2 + 3 * 4")).toBe("(2 + (3 * 4))");
  expect(showSource("(2 + 3) * 4")).toBe("((2 + 3) * 4)");
  expect(showSource("10 - 4 - 3")).toBe("((10 - 4) - 3)");
  expect(showSource("8 / 4 % 3")).toBe("((8 / 4) % 3)");
  expect(showSource("-a * --2")).toBe("((-a) * (-(-2)))");
});

test("reads calls with any number of values", () => {
  expect(showSource("ask()")).toBe("ask()");
  expect(showSource("say(add(1, a + 2))")).toBe("say(add(1, (a + 2)))");
});

test("marks only the first line of an expression that takes several", () => {
  expect(parseSource("say(1 +\n  2)")).toMatchObject([{ line: 1, column: 1, length: 7 }]);
});

test("reads one statement per line", () => {
  expect(parseSource("")).toEqual([]);
  expect(parseSource("\n\nbox a = 1\n\nsay(a)\n").map((node) => node.kind)).toEqual([
    "Declare",
    "ExpressionStatement",
  ]);
});

test.each([
  ["box = 20", "I expected a name here, but I found '='.", 5],
  ["box for = 20", "I expected a name here, but I found 'for'.", 5],
  ["box age 20", "I expected '=' here, but I found '20'.", 9],
  ["box age =", "I expected a value here, but the line ended.", 10],
  ["box age =\nsay(1)", "I expected a value here, but the line ended.", 10],
  ["box a as = 1", "I expected a type here, but I found '='.", 10],
  ["box a as list = 1", "I expected 'of' here, but I found '='.", 15],
  ["2 + * 3", "I expected a value here, but I found '*'.", 5],
  ["(2 + 3", "I expected ')' here, but the line ended.", 7],
  ["say(1 2)", "I expected ')' here, but I found '2'.", 7],
  ["box a = 1 box b = 2", "I expected the end of the line here, but I found 'box'.", 11],
])("explains what is wrong in %j", (source, message, column) => {
  expect(errorOf(source)).toMatchObject({ stage: "parser", message, line: 1, column });
});

test("reports an unknown type", () => {
  expect(errorOf("box age as numer = 20")).toMatchObject({
    message: "I don't know the type 'numer'.",
    column: 12,
    length: 5,
    tip: "The types are number, string, bool, list of ... and dict of ...",
  });
});
