#!/usr/bin/env -S node --stack-size=3900
// La línea de arriba le da más lugar a Node para que entren las 1000 llamadas
// anidadas que permite Sago.
import { readFileSync } from "node:fs";
import { Checker } from "../checker.js";
import { Interpreter } from "../interpreter.js";
import { tokenize } from "../lexer.js";
import { parse } from "../parser.js";
import { consoleIO, showError } from "./console.js";
import { runRepl } from "./repl.js";

// Códigos con los que termina el comando cuando algo sale mal.
const PROGRAM_ERROR = 1;
const USAGE_ERROR = 2;

// Lo que muestra sago --help.
const HELP = `Sago is a small typed language for people who are learning to code.

  sago                 Open the interactive console
  sago program.sago    Run a file
  sago --version       Show the version
  sago --help          Show this help`;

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
    new Interpreter(consoleIO).run(program);
  } catch (error) {
    showError(error, source);
    process.exitCode = PROGRAM_ERROR;
  }
}

function runFile(path: string): void {
  const source = readProgram(path);
  if (source === undefined) {
    usageError(`I can't find the file '${path}'.`);
    return;
  }
  runProgram(source);
}

// Avisa que el comando está mal escrito.
function usageError(message: string): void {
  console.error(message);
  process.exitCode = USAGE_ERROR;
}

const argument = process.argv[2];
if (argument === undefined) {
  runRepl(readVersion());
} else if (argument === "--version") {
  console.log(readVersion());
} else if (argument === "--help") {
  console.log(HELP);
} else if (argument.startsWith("-")) {
  usageError(`I don't know the option '${argument}'. Write sago --help to see what you can do.`);
} else {
  runFile(argument);
}
