import { expect, test } from "vitest";
import { Checker } from "../src/checker.js";
import { SagoError } from "../src/errors.js";
import { Interpreter } from "../src/interpreter.js";
import { tokenize } from "../src/lexer.js";
import { parse } from "../src/parser.js";

// Ejecuta un programa y devuelve todo lo que mostró, más el error si falló al
// ejecutar. answers son las respuestas que va a recibir ask.
function run(source: string, answers: string[] = []): { output: string; error?: SagoError } {
  let output = "";
  const program = parse(tokenize(source));
  new Checker().check(program);
  const interpreter = new Interpreter({
    write: (text) => (output += text),
    read(prompt) {
      output += prompt;
      return answers.shift();
    },
  });
  try {
    interpreter.run(program);
  } catch (error) {
    if (error instanceof SagoError) return { output, error };
    throw error;
  }
  return { output };
}

test.each([
  ["2 + 3 * 4", "14"],
  ["(2 + 3) * 4", "20"],
  ["10 - 4 - 3", "3"],
  ["7 / 2", "3.5"],
  ["7 % 2", "1"],
  ["-(2 + 1)", "-3"],
  ["0 / 5", "0"],
  ["1 < 2", "true"],
  ["2 <= 1", "false"],
  ["2 > 2", "false"],
  ["2 >= 2", "true"],
  ['"a" == "a"', "true"],
  ["1 != 1", "false"],
  ["true and false", "false"],
  ["false or true", "true"],
  ["not true or true", "true"],
])("solves %s", (expression, result) => {
  expect(run(`say(${expression})`).output).toBe(`${result}\n`);
});

test("does not solve the right side of 'and' and 'or' when it is not needed", () => {
  expect(run("say(false and 1 / 0 == 1)\nsay(true or 1 / 0 == 1)").output).toBe("false\ntrue\n");
});

test("shows texts, escapes and variables inside a text", () => {
  expect(run('say("a" + "b")').output).toBe("ab\n");
  expect(run(String.raw`say("1\t2\n\"3\" \\ \{x\}")`).output).toBe('1\t2\n"3" \\ {x}\n');
  expect(run('box age as number = 20\nsay("You are {age}, soon {age + 1}!")').output).toBe(
    "You are 20, soon 21!\n",
  );
});

test("shows lists and dicts", () => {
  expect(run('say([[1, 2], [3]])\nsay({"a": ["x"]})\nsay({"a": 1}["a"])').output).toBe(
    '[[1, 2], [3]]\n{"a": ["x"]}\n1\n',
  );
});

test("changes the value of a box", () => {
  expect(run("box a as number = 10\na = 6\na += 4\na -= 1\na *= 4\na /= 6\nsay(a)").output).toBe("6\n");
  expect(run('box a as string = "x"\na += "y"\nsay(a)').output).toBe("xy\n");
});

test("changes the content of lists and dicts", () => {
  expect(run('box a as list of list of number = [[1], [2]]\na[1][0] += 5\nsay(a)').output).toBe("[[1], [7]]\n");
  expect(run('box a as dict of number = {"x": 1}\na["y"] = 2\na["x"] *= 3\nsay(a)').output).toBe(
    '{"x": 3, "y": 2}\n',
  );
});

test("shares lists between boxes", () => {
  expect(run("box a as list of number = [1]\nbox b as list of number = a\nadd(b, 2)\nsay(a)").output).toBe("[1, 2]\n");
});

test("a seal keeps its own copy, which can't change through another name", () => {
  expect(run("box a as list of number = [1]\nseal b as list of number = a\nadd(a, 2)\nsay(a)\nsay(b)").output).toBe("[1, 2]\n[1]\n");
  const attempts = ["add(b, 2)", "remove(b, 0)", "b[0] = 2"];
  for (const attempt of attempts) {
    expect(run(`seal a as list of number = [1]\nbox b as list of number = a\n${attempt}`).error).toMatchObject({
      message: "This list is sealed, so its content can't change.", line: 3,
    });
  }
  expect(run('seal a as list of dict of number = [{"x": 1}]\nbox b as dict of number = a[0]\nb["x"] = 2').error?.message).toBe(
    "This dict is sealed, so its content can't change.",
  );
});

test("chooses the right branch of an if", () => {
  const program = (n: number) =>
    `box n as number = ${n}\nif n > 5 {\n say("big")\n} else if n > 2 {\n say("mid")\n} else {\n say("small")\n}`;
  expect(run(program(9)).output).toBe("big\n");
  expect(run(program(4)).output).toBe("mid\n");
  expect(run(program(1)).output).toBe("small\n");
});

test("repeats with while and for", () => {
  expect(run("box a as number = 2\nwhile a > 0 {\n say(a)\n a -= 1\n}").output).toBe("2\n1\n");
  expect(run("for a in 1..3 { say(a) }").output).toBe("1\n2\n3\n");
  expect(run("for a in 3..1 { say(a) }").output).toBe("");
  expect(run('for a in ["x", "y"] { say(a) }').output).toBe("x\ny\n");
  expect(run('for a in {"x": 1, "y": 2} { say(a) }').output).toBe("x\ny\n");
});

test("stop ends only the nearest while", () => {
  expect(run('while true {\n say("a")\n if true { stop }\n say("b")\n}\nsay("c")').output).toBe("a\nc\n");
  expect(
    run('box a as number = 0\nwhile a < 2 {\n a += 1\n while true { stop }\n say(a)\n}').output,
  ).toBe("1\n2\n");
  expect(run('for a in 1..2 {\n while true { stop }\n say(a)\n}').output).toBe("1\n2\n");
  expect(
    run("fn f() as number {\n while true { stop }\n return 5\n}\nsay(f())").output,
  ).toBe("5\n");
});

test("a for ends even if its list grows", () => {
  expect(run("box a as list of number = [1, 2]\nfor n in a { add(a, n) }\nsay(a)").output).toBe("[1, 2, 1, 2]\n");
});

test("each block has its own boxes", () => {
  expect(run("box a as number = 1\nif true {\n box a as number = a + 1\n say(a)\n}\nsay(a)").output).toBe("2\n1\n");
  expect(run("box a as number = 1\nif true { a = 5 }\nsay(a)").output).toBe("5\n");
});

test("calls functions with values, return and recursion", () => {
  expect(run("fn add_all(a as number, b as number) as number { return a + b }\nsay(add_all(2, 3))").output).toBe("5\n");
  expect(
    run("fn fib(n as number) as number {\n if n < 2 { return n }\n return fib(n - 1) + fib(n - 2)\n}\nsay(fib(15))").output,
  ).toBe("610\n");
});

test("return leaves the loops around it", () => {
  expect(
    run("fn first() as number {\n for a in 1..9 {\n while true { return a }\n }\n return 0\n}\nsay(first())").output,
  ).toBe("1\n");
  expect(run('fn f() {\n say("a")\n return\n say("b")\n}\nf()').output).toBe("a\n");
});

test("functions use the variables from where they were declared", () => {
  expect(run("box total as number = 0\nfn sum(n as number) { total += n }\nsum(2)\nsum(3)\nsay(total)").output).toBe("5\n");
  // El "a" que se declara después de la función es otro, aunque se llame igual.
  expect(
    run('box a as number = 1\nif true {\n fn show() { say(a + 1) }\n box a as string = "x"\n show()\n}').output,
  ).toBe("2\n");
});

test("a function can call another one that is below", () => {
  expect(run('fn a() { b() }\nfn b() { say("b") }\na()').output).toBe("b\n");
});

test("does not call a function before the line that declares it", () => {
  for (const source of ["a()\nfn a() { say(1) }", "fn b() { a() }\nb()\nfn a() { say(1) }"]) {
    expect(run(source).error?.message).toBe("'a' is called before the line that declares it.");
  }
});

test("uses the built-in functions", () => {
  expect(run('box name as string = ask("Name? ")\nsay("Hi {name}")', ["Añá"]).output).toBe("Name? Hi Añá\n");
  expect(run('say(number(" -3.5 ") + 1)\nsay(string(20) + "1")').output).toBe("-2.5\n201\n");
  expect(run('say(len("año😀"))\nsay(len([1, 2]))\nsay(len({"a": 1}))').output).toBe("4\n2\n1\n");
  expect(run('box a as dict of number = {"x": 1}\nsay(has(a, "x"))\nremove(a, "x")\nsay(has(a, "x"))').output).toBe(
    "true\nfalse\n",
  );
  expect(run("box a as list of number = [1, 2]\nremove(a, 0)\nadd(a, 3)\nsay(a)").output).toBe("[2, 3]\n");
});

test("shows decimals without JavaScript's rounding noise", () => {
  expect(run("say(0.1 + 0.2)\nsay(1.1 * 3)\nsay(1 / 3)\nsay(1 / 3 * 3)").output).toBe(
    "0.3\n3.3\n0.333333333333333\n1\n",
  );
  expect(run('say("{0.1 + 0.2}")\nsay([0.1 + 0.2])\nsay(9007199254740991)').output).toBe(
    "0.3\n[0.3]\n9007199254740991\n",
  );
});

test("numbers that look the same are the same", () => {
  const source = "box a as number = 0.1 + 0.2\nsay(a == 0.3)\nsay(a != 0.3)\nsay(a <= 0.3)\nsay(a > 0.3)\nsay(0.3 == 0.31)";
  expect(run(source).output).toBe("true\nfalse\ntrue\nfalse\nfalse\n");
  // (0.7 + 0.1) * 10 da 7.999999999999999, que se muestra como 8.
  expect(run("for a in 8..(0.7 + 0.1) * 10 { say(a) }").output).toBe("8\n");
  const list = "box a as list of number = [0, 0, 0, 0, 0, 0, 0, 0, 1]\nbox i as number = (0.7 + 0.1) * 10";
  expect(run(`${list}\na[i] += 4\nsay(a[i])\nremove(a, i)\nsay(len(a))`).output).toBe("5\n8\n");
});

test("rounds numbers and changes the case of texts", () => {
  const rounds = "say(round(3.7))\nsay(round(3.2))\nsay(round(2.5))\nsay(round(-2.5))\nsay(round(-0.2))\nsay(round(4))";
  expect(run(rounds).output).toBe("4\n3\n3\n-3\n0\n4\n");
  expect(run('say(upper("Ana ñandú"))\nsay(lower("ANA ÑANDÚ"))').output).toBe("ANA ÑANDÚ\nana ñandú\n");
});

test("random gives every whole number between its limits, and no other", () => {
  const { output } = run("for lap in 1..500 { say(random(-1, 2)) }");
  expect(new Set(output.trim().split("\n"))).toEqual(new Set(["-1", "0", "1", "2"]));
  expect(run("say(random(5, 5))").output).toBe("5\n");
});

test.each([
  ["say(10 / 0)", "You can't divide by zero.", 5, 6],
  ["say(10 % 0)", "You can't divide by zero.", 5, 6],
  ["say((1 + 2) / (3 - 3))", "You can't divide by zero.", 5, 17],
  ["say([1, 2, 3][5])", "This list has 3 items, so position 5 doesn't exist.", 5, 12],
  ["say([1][-1])", "This list has 1 item, so position -1 doesn't exist.", 5, 7],
  ["say([1][0.5])", "This list has 1 item, so position 0.5 doesn't exist.", 5, 8],
  ['say({"a": 1}["Ana"])', 'This dict has no key called "Ana".', 5, 15],
  ["remove([1], 1)", "This list has 1 item, so position 1 doesn't exist.", 1, 14],
  ['number("abc")', `I can't turn "abc" into a number.`, 1, 13],
  ['number("")', `I can't turn "" into a number.`, 1, 10],
  ["for a in 1..2.5 { say(a) }", "A range needs whole numbers, but this value is 2.5.", 13, 3],
  ["random(1, 2.5)", "'random' needs whole numbers, but this value is 2.5.", 1, 14],
  ["random(10, 1)", "'random' needs the smaller number first.", 1, 13],
  ['ask("")', "I was waiting for an answer, but there is nothing to read.", 1, 7],
])("fails while running %s", (source, message, column, length) => {
  expect(run(source).error).toMatchObject({ stage: "runtime", message, line: 1, column, length });
});

test("assigning a list position that does not exist is an error", () => {
  expect(run("box a as list of number = [1]\na[1] = 2").error).toMatchObject({
    message: "This list has 1 item, so position 1 doesn't exist.", line: 2, length: 4,
  });
});

test("explains a stack that fills up before the limit", () => {
  const nested = "(1 + ".repeat(60) + "f()" + ")".repeat(60);
  expect(run(`fn f() as number { return ${nested} }\nf()`).error?.message).toBe(
    "There are too many calls inside other calls.",
  );
});

test("stops at the first error", () => {
  const { output, error } = run("say(1)\nsay(1 / 0)\nsay(2)");
  expect(output).toBe("1\n");
  expect(error?.line).toBe(2);
});
