import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

// Abre la consola interactiva, escribe esas líneas y devuelve lo que mostró,
// sin el saludo ni los "> " y "... " que invitan a escribir.
function repl(...lines: string[]) {
  const { stdout, stderr, status } = spawnSync(process.execPath, ["dist/cli/main.js"], {
    encoding: "utf8",
    input: lines.join("\n") + "\n",
  });
  const output = stdout.slice(stdout.indexOf("\n") + 1).replace(/(> |\.\.\. )/g, "");
  return { output, stderr, status };
}

test("keeps the boxes and functions between lines", () => {
  const lines = ["box age as number = 20", "age += 1", "fn next() as number { return age + 1 }", "next()"];
  expect(repl(...lines)).toEqual({ output: "22\n", stderr: "", status: 0 });
});

test("shows the value of an expression, but nothing else", () => {
  expect(repl('"a" + "b"', "[1, 2]", 'say("a")', "", "box a as number = 1").output).toBe('"ab"\n[1, 2]\na\n');
});

test("waits for the rest of a block", () => {
  expect(repl("for a in 1..2 {", "", "  say(a)", "}", "[1,", "2]").output).toBe("1\n2\n[1, 2]\n");
  expect(repl("if false {", "  say(1)", "} else {", "  say(2)", "}").output).toBe("2\n");
});

test("keeps working after an error", () => {
  const { output, stderr, status } = repl("box a as number = 1", "a = true", "say(1 / 0)", '"x', "a");
  expect(output).toBe("1\n");
  expect(stderr).toContain("'a' is a number, but this value is a bool.");
  expect(stderr).toContain("You can't divide by zero.");
  expect(stderr).toContain("This text is missing its closing quote.");
  expect(status).toBe(0);
});

test("a declaration that fails does not leave the box created", () => {
  for (const failure of ["box a as number = 1 / 0", "box a as bool = 1"]) {
    const { output, stderr } = repl(failure, "a", "box a as number = 2", "a");
    expect(stderr).toContain("I can't find anything called 'a'.");
    expect(output).toBe("2\n");
  }
});

test("ask reads its answer from the same input", () => {
  expect(repl('box name as string = ask("Name? ")', "Ana", "name").output).toBe('Name? "Ana"\n');
});
