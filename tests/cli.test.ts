import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import packageJson from "../package.json" with { type: "json" };

// Ejecuta el comando sago ya compilado y devuelve lo que mostró y cómo terminó.
function sago(...args: string[]) {
  const { stdout, stderr, status } = spawnSync(process.execPath, ["dist/cli/main.js", ...args], {
    encoding: "utf8",
  });
  return { stdout, stderr, status };
}

// Guarda un programa en un archivo temporal, lo ejecuta y borra el archivo.
function runSource(source: string) {
  const folder = mkdtempSync(join(tmpdir(), "sago-"));
  try {
    const file = join(folder, "program.sago");
    writeFileSync(file, source);
    return sago(file);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

test("sago --version shows the package version", () => {
  expect(sago("--version").stdout.trim()).toBe(packageJson.version);
});

test("runs an example", () => {
  expect(sago("examples/boxes.sago")).toEqual({ stdout: "21\n7665\n", stderr: "", status: 0 });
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
  expect(sago("missing.sago")).toEqual({
    stdout: "",
    stderr: "I can't find the file 'missing.sago'.\n",
    status: 2,
  });
});
