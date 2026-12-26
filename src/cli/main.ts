#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Checker } from "../checker.js";
import { formatError, SagoError } from "../errors.js";
import { Interpreter } from "../interpreter.js";
import { tokenize } from "../lexer.js";
import { parse } from "../parser.js";

// Códigos con los que termina el comando cuando algo sale mal.
const PROGRAM_ERROR = 1;
const USAGE_ERROR = 2;

function readVersion(): string {
  const packageFile = new URL("../../package.json", import.meta.url);
  return JSON.parse(readFileSync(packageFile, "utf8")).version;
}

// Lee un programa. Si el archivo no se puede leer, devuelve undefined.
function readProgram(path: string): string | undefined {
  try {
    // Algunos editores de Windows agregan una marca invisible (BOM) al principio.
    return readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  } catch {
    return undefined;
  }
}

// Pasa el programa por todas las etapas y muestra el error si alguna falla.
function runProgram(source: string): void {
  try {
    const program = parse(tokenize(source));
    new Checker().check(program);
    new Interpreter({ write: (text) => process.stdout.write(text) }).run(program);
  } catch (error) {
    if (!(error instanceof SagoError)) throw error;
    console.error(formatError(error, source));
    process.exitCode = PROGRAM_ERROR;
  }
}

function runFile(path: string): void {
  const source = readProgram(path);
  if (source === undefined) {
    console.error(`I can't find the file '${path}'.`);
    process.exitCode = USAGE_ERROR;
    return;
  }
  runProgram(source);
}

const argument = process.argv[2];
if (argument === "--version") {
  console.log(readVersion());
} else if (argument !== undefined) {
  runFile(argument);
}
