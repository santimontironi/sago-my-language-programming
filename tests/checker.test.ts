import { expect, test } from "vitest";
import { Checker } from "../src/checker.js";
import { SagoError } from "../src/errors.js";
import { tokenize } from "../src/lexer.js";
import { parse } from "../src/parser.js";

// Revisa un programa y devuelve su error de tipos, o undefined si está bien.
function check(source: string): SagoError | undefined {
  const program = parse(tokenize(source));
  try {
    new Checker().check(program);
  } catch (error) {
    if (error instanceof SagoError) return error;
    throw error;
  }
  return undefined;
}

test.each([
  "box age as number = 20 + 1\nsay(age)",
  "seal ready as bool = true\nsay(ready)",
  "box a = 1\nbox b as number = -a * 2 % 3",
  "2 + 3",
])("accepts %j", (source) => {
  expect(check(source)).toBeUndefined();
});

test.each([
  ["box age as number = true", "'age' is a number, but this value is a bool.", 21, 4],
  ["box a as list of number = 1", "'a' is a list of number, but this value is a number.", 27, 1],
  ["say(true + 1)", "You can't add a bool and a number.", 5, 8],
  ["2 * true", "'*' only works with numbers, but this value is a bool.", 5, 4],
  ["true % 2", "'%' only works with numbers, but this value is a bool.", 1, 4],
  ["-true", "'-' only works with numbers, but this value is a bool.", 2, 4],
  ["say()", "'say' needs 1 value, but you gave it 0.", 1, 5],
  ["say(1, 2)", "'say' needs 1 value, but you gave it 2.", 1, 9],
  ["box a = say(1)", "'say' doesn't give back a value.", 9, 6],
  ["shout(1)", "I can't find anything called 'shout'.", 1, 5],
])("rejects %j", (source, message, column, length) => {
  expect(check(source)).toMatchObject({ stage: "types", message, line: 1, column, length });
});

test("remembers the type of each box", () => {
  expect(check("box ready = true\nsay(ready + 1)")).toMatchObject({
    message: "You can't add a bool and a number.", line: 2,
  });
});

test("does not declare the same name twice", () => {
  expect(check("box age = 20\nbox age = 30")).toMatchObject({
    message: "'age' already exists.",
    line: 2,
    tip: "Write age = ... to change its value, or choose another name.",
  });
  expect(check("seal age = 20\nbox age = 30")?.tip).toBe("Choose another name.");
});

test("tells boxes and functions apart", () => {
  expect(check("box a = say")).toMatchObject({
    message: "'say' is a function, so it needs to be called.",
    tip: "Write say(...) to call it.",
  });
  expect(check("box age = 1\nage(1)")?.message).toBe(
    "'age' is not a function, so it can't be called.",
  );
});

test.each([
  ["nmae", "name"],
  ["nam", "name"],
  ["names", "name"],
  ["nome", "name"],
  ["Name", "name"],
  ["syy", "say"],
])("suggests a similar name for %s", (typo, name) => {
  expect(check(`box name = 1\nbox copy = ${typo}`)).toMatchObject({
    message: `I can't find anything called '${typo}'.`,
    tip: `Did you mean '${name}'?`,
  });
});

test("does not suggest names that are not similar", () => {
  expect(check("box name = 1\nbox copy = price")?.tip).toBeUndefined();
  expect(check("box a = 1\nbox copy = b")?.tip).toBeUndefined();
});
