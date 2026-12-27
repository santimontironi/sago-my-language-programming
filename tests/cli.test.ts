import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import packageJson from "../package.json" with { type: "json" };

// Ejecuta el comando sago ya compilado y devuelve lo que mostró y cómo terminó.
function sago(args: string[], input = "") {
  // --stack-size es la misma opción que usa el comando instalado.
  const { stdout, stderr, status } = spawnSync(
    process.execPath,
    ["--stack-size=3900", "dist/cli/main.js", ...args],
    { encoding: "utf8", input },
  );
  return { stdout, stderr, status };
}

// Guarda un programa en un archivo temporal, lo ejecuta y borra el archivo.
// input es lo que se escribe como respuesta a los ask.
function runSource(source: string, input?: string) {
  const folder = mkdtempSync(join(tmpdir(), "sago-"));
  try {
    const file = join(folder, "program.sago");
    writeFileSync(file, source);
    return sago([file], input);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

test("sago --version shows the package version", () => {
  expect(sago(["--version"]).stdout.trim()).toBe(packageJson.version);
});

test("a type error stops the program before it runs", () => {
  expect(runSource("\uFEFFsay(1)\nbox age as number = true")).toEqual({
    stdout: "",
    stderr: [
      "box age as number = true",
      "                    ^^^^",
      "Error on line 2: 'age' is a number, but this value is a bool.\n",
    ].join("\n"),
    status: 1,
  });
});

test("a runtime error keeps what was already shown", () => {
  expect(runSource("say(1)\nsay(1 / 0)")).toMatchObject({ stdout: "1\n", status: 1 });
});

test("reports a file that does not exist", () => {
  expect(sago(["missing.sago"])).toEqual({
    stdout: "",
    stderr: "I can't find the file 'missing.sago'.\n",
    status: 2,
  });
});

test("ask reads one line at a time from the input", () => {
  const source = 'box a as string = ask("A? ")\nbox b as string = ask("B? ")\nsay("{a}-{b}")\nask("C? ")';
  expect(runSource(source, "añá\r\n\n")).toMatchObject({
    stdout: "A? B? añá-\nC? ",
    stderr: expect.stringContaining("I was waiting for an answer, but there is nothing to read."),
    status: 1,
  });
});

test("allows 1000 calls inside each other, but not more", () => {
  const program = (n: number) => `fn count(n as number) as number {
  for lap in 1..1 {
    if n > 1 {
      return (1 + (1 * count(n - 1)))
    }
  }
  return 1
}
say(count(${n}))`;
  expect(runSource(program(1000))).toEqual({ stdout: "1000\n", stderr: "", status: 0 });
  expect(runSource(program(1001)).stderr).toContain("There are too many calls inside other calls.");
});

test("sago --help shows every command", () => {
  const { stdout, status } = sago(["--help"]);
  for (const command of ["sago program.sago", "sago --version", "sago --help"]) {
    expect(stdout).toContain(command);
  }
  expect(status).toBe(0);
});

test("reports an option that does not exist", () => {
  expect(sago(["--hlep"])).toMatchObject({
    stderr: "I don't know the option '--hlep'. Write sago --help to see what you can do.\n",
    status: 2,
  });
});
