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
  "box a as number = 1\nbox b as number = -a * 2 % 3",
  "2 + 3",
  'box a as string = "x"\na += "y"\nsay("{a}{1}{[true]}")',
  'box a as list of string = []\nadd(a, "x")\na = []\na[0] = "y"',
  'box a as dict of list of number = {}\na["x"] = []\na = {"y": [], "z": [1]}',
  "fn f(a as list of number) { }\nf([])",
  "fn f(a as number) as number {\nif a > 1 { return 1 } else { return 2 }\n}\nsay(f(1))",
  "box a as number = 1\nif true { box a as bool = true\na = false }\na = 2",
  "while true { if true { stop }\nfor a in 1..2 { while true { stop } } }",
  "for a in [1] { a += 1 }\nfor a in 1..2 { a += 1 }",
  'for key in {"x": 1} { say(key + "!") }',
  "seal a as list of number = [1]\nfn show(list_to_show as list of number) { say(list_to_show[0]) }\nshow(a)",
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
  ["box a as number = say(1)", "'say' doesn't give back a value.", 19, 6],
  ['1 + "a"', "You can't add a number and a string.", 1, 7],
  ["true + true", "You can't add a bool and a bool.", 1, 11],
  ['1 == "a"', "You can't compare a number and a string.", 1, 8],
  ["[1] == [1]", "'==' can't compare lists or dicts.", 1, 10],
  ['"a" < "b"', "'<' only works with numbers, but this value is a string.", 1, 3],
  ["1 and true", "'and' only works with true or false, but this value is a number.", 1, 1],
  ["not 1", "'not' only works with true or false, but this value is a number.", 5, 1],
  ["if 1 { }", "This condition is a number, but it must be true or false.", 4, 1],
  ["while 1 { }", "This condition is a number, but it must be true or false.", 7, 1],
  ["for a in 5 { }", "'for' needs a list, a dict or a range, but this value is a number.", 10, 1],
  ["for a in 1..true { }", "'..' only works with numbers, but this value is a bool.", 13, 4],
  ["say([])", "This list is empty, so I can't tell its type.", 5, 2],
  ["say({})", "This dict is empty, so I can't tell its type.", 5, 2],
  ["[1, true]", "All the values of a list must have the same type: the first is a number, but this one is a bool.", 5, 4],
  ['[1]["a"]', "A list position must be a number, but this value is a string.", 5, 3],
  ['say({"a": 1}[0])', "A dict key must be a string, but this value is a number.", 14, 1],
  ['"abc"[0]', "[ ] only works with lists and dicts, but this value is a string.", 1, 5],
  ["stop", "'stop' only works inside a 'while'.", 1, 4],
  ["while true { fn f() { stop } }", "'stop' only works inside a 'while'.", 23, 4],
  ["for a in 1..2 { stop }", "'stop' can't end a 'for', only a 'while'.", 17, 4],
  ["while true { for a in [1] { stop } }", "'stop' can't end a 'for', only a 'while'.", 29, 4],
  ["return 1", "'return' only works inside a function.", 1, 8],
  ["fn f() as number { }", "'f' must give back a number, but it can end without a 'return'.", 1, 16],
  ["fn f() as number { return }", "'f' must give back a number, but this 'return' has no value.", 20, 6],
  ["fn f() as number { return true }", "'f' must give back a number, but this value is a bool.", 27, 4],
  ["fn f() { return 1 }", "'f' doesn't say what type it gives back, so it can't return a value.", 10, 8],
  ["fn f(a as number, a as number) { }", "'a' already exists.", 19, 11],
  ["number(1)", "'number' needs a string here, but this value is a number.", 8, 1],
  ["len(1)", "'len' needs a list, a dict or a string here, but this value is a number.", 5, 1],
  ['has([1], "a")', "'has' needs a dict here, but this value is a list of number.", 5, 3],
  ['add([1], "a")', "'add' needs a number here, but this value is a string.", 10, 3],
  ['remove("a", 0)', "'remove' needs a list or a dict here, but this value is a string.", 8, 3],
  ['random(1, "a")', "'random' needs a number here, but this value is a string.", 11, 3],
  ['round("a")', "'round' needs a number here, but this value is a string.", 7, 3],
  ["upper(1)", "'upper' needs a string here, but this value is a number.", 7, 1],
  ["lower(1)", "'lower' needs a string here, but this value is a number.", 7, 1],
  ['"{1 + true}"', "You can't add a number and a bool.", 3, 8],
  ["shout(1)", "I can't find anything called 'shout'.", 1, 5],
])("rejects %j", (source, message, column, length) => {
  expect(check(source)).toMatchObject({ stage: "types", message, line: 1, column, length });
});

test("remembers the type of each box", () => {
  expect(check("box ready as bool = true\nsay(ready + 1)")).toMatchObject({
    message: "You can't add a bool and a number.", line: 2,
  });
});

test.each([
  ["box a as number = 1\na = true", "'a' is a number, but this value is a bool."],
  ["box a as list of number = [1]\na[0] = true", "This is a list of number, so it can't hold a bool."],
  ["b = 1", "I can't find anything called 'b'."],
  ["fn f() { }\nf = 1", "'f' is a function, so it needs to be called."],
  ["fn f() { }\nf(1)", "'f' needs no values, but you gave it 1."],
  ["fn f(a as number) { }\nf(true)", "'f' needs a number here, but this value is a bool."],
  ["fn f() { }\nbox a as number = f()", "'f' doesn't give back a value."],
  ["fn f() { }\nfn f() { }", "'f' already exists."],
  ["if true { box a as number = 1 }\nsay(a)", "I can't find anything called 'a'."],
  ["for a in 1..2 { }\nsay(a)", "I can't find anything called 'a'."],
  ["fn f() { say(a) }\nbox a as number = 1", "I can't find anything called 'a'."],
])("rejects the program %j", (source, message) => {
  expect(check(source)?.message).toBe(message);
});

test("a seal can't change its value or its content", () => {
  const tip = "use 'box' instead of 'seal' if it needs to change.";
  for (const change of ["a = [2]", "a += [2]"]) {
    expect(check(`seal a as list of number = [1]\n${change}`)).toMatchObject({
      message: "'a' is sealed, so its value can't change.", line: 2, column: 1, length: 1, tip,
    });
  }
  for (const change of ["a[0] = 2", "a[0] += 2", "add(a, 2)", "remove(a, 0)"]) {
    expect(check(`seal a as list of number = [1]\n${change}`)).toMatchObject({
      message: "'a' is sealed, so its content can't change.", line: 2, tip,
    });
  }
});

test("does not declare the same name twice", () => {
  expect(check("box age as number = 20\nbox age as number = 30")).toMatchObject({
    message: "'age' already exists.",
    line: 2,
    tip: "Write age = ... to change its value, or choose another name.",
  });
  expect(check("seal age as number = 20\nbox age as number = 30")?.tip).toBe("Choose another name.");
});

test("tells boxes and functions apart", () => {
  expect(check("box a as number = say")).toMatchObject({
    message: "'say' is a function, so it needs to be called.",
    tip: "Write say(...) to call it.",
  });
  expect(check("box age as number = 1\nage(1)")?.message).toBe(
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
  expect(check(`box name as number = 1\nbox copy as number = ${typo}`)).toMatchObject({
    message: `I can't find anything called '${typo}'.`,
    tip: `Did you mean '${name}'?`,
  });
});

test("does not suggest names that are not similar", () => {
  expect(check("box name as number = 1\nbox copy as number = price")?.tip).toBeUndefined();
  expect(check("box a as number = 1\nbox copy as number = b")?.tip).toBeUndefined();
});
