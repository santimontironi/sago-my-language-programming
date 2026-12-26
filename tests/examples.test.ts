import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const examples = readdirSync("examples").map((file) => file.replace(".sago", ""));

test.each(examples)("runs examples/%s.sago", (name) => {
  // Si el ejemplo usa ask, sus respuestas están en un archivo aparte.
  const answers = `tests/expected/${name}.input.txt`;
  const input = existsSync(answers) ? readFileSync(answers, "utf8") : "";
  const { stdout, stderr } = spawnSync(
    process.execPath,
    ["dist/cli/main.js", `examples/${name}.sago`],
    { encoding: "utf8", input },
  );
  // En Windows, git puede guardar el archivo esperado con otro salto de línea.
  const expected = readFileSync(`tests/expected/${name}.txt`, "utf8").replaceAll("\r\n", "\n");
  expect(stderr).toBe("");
  expect(stdout).toBe(expected);
});
