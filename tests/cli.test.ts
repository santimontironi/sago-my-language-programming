import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import packageJson from "../package.json" with { type: "json" };

test("sago --version shows the package version", () => { //este test se encarga de verificar que el comando `sago --version` muestra la versión correcta del paquete. Se ejecuta el archivo principal del CLI con el argumento `--version` y se compara la salida con la versión definida en el archivo package.json.
  const output = execFileSync(process.execPath, ["dist/cli/main.js", "--version"], {
    encoding: "utf8",
  });

  expect(output.trim()).toBe(packageJson.version);
});
