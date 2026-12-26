import { expect, test } from "vitest";
import { SagoError } from "../src/errors.js";
import { Interpreter } from "../src/interpreter.js";
import { tokenize } from "../src/lexer.js";
import { parse } from "../src/parser.js";

// Ejecuta un programa y devuelve todo lo que mostró, más el error si falló.
function run(source: string): { output: string; error?: SagoError } {
  let output = "";
  const interpreter = new Interpreter({ write: (text) => (output += text) });
  const program = parse(tokenize(source));
  try {
    interpreter.run(program);
  } catch (error) {
    if (error instanceof SagoError) return { output, error };
    throw error;
  }
  return { output };
}

test("creates a box and says its value", () => {
  expect(run("box age = 20 + 1\nsay(age)")).toEqual({ output: "21\n" });
});

test("uses boxes and seals inside other values", () => {
  expect(run("seal a = 2\nbox b = a * 3\nsay(b - a)\nsay(true)").output).toBe("4\ntrue\n");
});

test.each([
  ["2 + 3 * 4", "14"],
  ["(2 + 3) * 4", "20"],
  ["10 - 4 - 3", "3"],
  ["7 / 2", "3.5"],
  ["7 % 2", "1"],
  ["-(2 + 1)", "-3"],
  ["0 / 5", "0"],
])("solves %s", (expression, result) => {
  expect(run(`say(${expression})`).output).toBe(`${result}\n`);
});

test.each([
  ["say(10 / 0)", 5, 6],
  ["say(10 % 0)", 5, 6],
  ["say((1 + 2) / (3 - 3))", 5, 17],
])("does not divide by zero in %s", (source, column, length) => {
  expect(run(source).error).toMatchObject({
    stage: "runtime", message: "You can't divide by zero.", line: 1, column, length,
  });
});

test("stops at the first error", () => {
  const { output, error } = run("say(1)\nsay(1 / 0)\nsay(2)");
  expect(output).toBe("1\n");
  expect(error?.line).toBe(2);
});
