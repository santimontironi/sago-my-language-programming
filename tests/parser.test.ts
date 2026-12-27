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
      return `(${node.operator} ${show(node.operand)})`;
    case "Binary":
    case "Logical":
      return `(${show(node.left)} ${node.operator} ${show(node.right)})`;
    case "Call":
      return `${node.name}(${node.args.map(show).join(", ")})`;
    case "Index":
      return `${show(node.target)}[${show(node.index)}]`;
    case "ListLiteral":
      return `[${node.items.map(show).join(", ")}]`;
    case "DictLiteral":
      return `{${node.entries.map(({ key, value }) => `${show(key)}: ${show(value)}`).join(", ")}}`;
    case "Interpolation":
      return node.parts.map((part) => (typeof part === "string" ? part : `<${show(part)}>`)).join("");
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
  expect(parseSource("box age as number = 20 + 1")).toEqual([
    {
      kind: "Declare",
      name: "age",
      sealed: false,
      type: { kind: "Simple", name: "number" },
      line: 1,
      column: 1,
      length: 26,
      value: {
        kind: "Binary",
        operator: "+",
        line: 1,
        column: 21,
        length: 6,
        left: { kind: "Literal", value: 20, line: 1, column: 21, length: 2 },
        right: { kind: "Literal", value: 1, line: 1, column: 26, length: 1 },
      },
    },
  ]);
});

test("tells seal and box apart", () => {
  expect(parseSource("seal ready as bool = true")).toMatchObject([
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
  expect(showSource("-a * --2")).toBe("((- a) * (- (- 2)))");
  expect(showSource("1 + 2 < 4 == true")).toBe("(((1 + 2) < 4) == true)");
  expect(showSource("a or b and not c == d")).toBe("(a or (b and (not (c == d))))");
  expect(showSource("-a[0][1 + 2]")).toBe("(- a[0][(1 + 2)])");
});

test("reads calls with any number of values", () => {
  expect(showSource("ask()")).toBe("ask()");
  expect(showSource("say(add(1, a + 2))")).toBe("say(add(1, (a + 2)))");
});

test("marks only the first line of an expression that takes several", () => {
  expect(parseSource("say(1 +\n  2)")).toMatchObject([{ line: 1, column: 1, length: 7 }]);
});

test("reads lists and dicts, also in several lines", () => {
  expect(showSource("[]")).toBe("[]");
  expect(showSource("[\n1,\n2 + 3\n]")).toBe("[1, (2 + 3)]");
  expect(showSource("say({})")).toBe("say({})");
  expect(showSource('say({\n// ages\n"a": 1,\n\n"b": 2\n})')).toBe("say({a: 1, b: 2})");
  expect(parseSource('box a as dict of number = {\n"a": 1,\n"b": 2\n}\nsay(a)')).toHaveLength(2);
});

test("splits a text into its parts", () => {
  expect(showSource('"Hello {name}, {a + 1}!"')).toBe("Hello <name>, <(a + 1)>!");
  expect(showSource(String.raw`"\\{a}\{b\}\n"`)).toBe("\\<a>{b}\n");
  expect(parseSource('"abc"')).toMatchObject([{ expression: { kind: "Literal", value: "abc" } }]);
});

test("knows where the code inside a text is", () => {
  expect(parseSource('1\nsay("Hi {name}")')[1]).toMatchObject({
    expression: { args: [{ parts: ["Hi ", { kind: "Variable", line: 2, column: 10, length: 4 }] }] },
  });
});

test("reads every statement", () => {
  const source = `
fn f(a as number, b as list of string) as bool {
  return true
}
fn g() { return }
if a { b() } else if c { d() } else { e() }
while a { stop }
for a in b { c() }
for a in 1..n + 1 { c() }
a = 1
a[0]["x"] += 2
`;
  expect(parseSource(source)).toMatchObject([
    {
      kind: "FnDeclare",
      name: "f",
      params: [
        { name: "a", type: { kind: "Simple" } },
        { name: "b", type: { kind: "List" } },
      ],
      returns: { kind: "Simple", name: "bool" },
      body: [{ kind: "Return", value: { kind: "Literal" } }],
    },
    { kind: "FnDeclare", name: "g", params: [], returns: undefined, body: [{ value: undefined }] },
    { kind: "If", otherwise: [{ kind: "If", otherwise: [{ kind: "ExpressionStatement" }] }] },
    { kind: "While", body: [{ kind: "Stop", line: 7, column: 11, length: 4 }] },
    { kind: "ForIn", name: "a" },
    { kind: "ForRange", from: { value: 1 }, to: { kind: "Binary" } },
    { kind: "Assign", operator: undefined, target: { kind: "Variable" } },
    { kind: "Assign", operator: "+", target: { kind: "Index" } },
  ]);
});

test("reads one statement per line", () => {
  expect(parseSource("")).toEqual([]);
  expect(parseSource("\n\nbox a as number = 1\n\nsay(a)\n").map((node) => node.kind)).toEqual([
    "Declare",
    "ExpressionStatement",
  ]);
});

test.each([
  ["box = 20", "I expected a name here, but I found '='.", 5],
  ["box for as number = 20", "I expected a name here, but I found 'for'.", 5],
  ["box age = 20", "I expected 'as' and a type here, but I found '='.", 9],
  ["seal age = 20", "I expected 'as' and a type here, but I found '='.", 10],
  ["box age as number 20", "I expected '=' here, but I found '20'.", 19],
  ["box age as number =", "I expected a value here, but the line ended.", 20],
  ["box age as number =\nsay(1)", "I expected a value here, but the line ended.", 20],
  ["box a as = 1", "I expected a type here, but I found '='.", 10],
  ["box a as list = 1", "I expected 'of' here, but I found '='.", 15],
  ["2 + * 3", "I expected a value here, but I found '*'.", 5],
  ["(2 + 3", "I expected ')' here, but the line ended.", 7],
  ["say(1 2)", "I expected ')' here, but I found '2'.", 7],
  ["box a as number = 1 box b as number = 2", "I expected the end of the line here, but I found 'box'.", 21],
  ["if a say(1)", "I expected '{' here, but I found 'say'.", 6],
  ["if a {\nb()", "This block is missing its closing '}'.", 6],
  ["else { a() }", "This 'else' is not next to an 'if'.", 1],
  ["{ a() }", "I expected an instruction here, but I found '{'.", 1],
  ["fn f(a) { }", "I expected 'as' and a type here, but I found ')'.", 7],
  ["1 < x < 5", "You can't write one comparison right after another.", 7],
  ["1 == x == 5", "You can't write one comparison right after another.", 8],
  ["f() = 5", "Only a box, or a place in a list or dict, can get a new value.", 1],
  ["say({a: 1})", "I expected a key between quotes here, but I found 'a'.", 6],
  ['"{a +}"', "I expected a value here, but I found '}'.", 6],
  ['"{a b}"', "I expected '}' here, but I found 'b'.", 5],
  ['"Hi {a"', "This '{' is missing its closing '}'.", 5],
  ['"Hi a}"', "This '}' has no '{' before it.", 6],
  [String.raw`"a\q"`, String.raw`I don't know what '\q' means inside a text.`, 3],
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
