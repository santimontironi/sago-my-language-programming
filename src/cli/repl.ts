import type { Statement } from "../ast.js";
import { Checker } from "../checker.js";
import { Interpreter } from "../interpreter.js";
import { tokenize } from "../lexer.js";
import { parse } from "../parser.js";
import type { Token } from "../token.js";
import { toInnerText } from "../values.js";
import { consoleIO, showError } from "./console.js";

// Consola interactiva: lee una instrucción, la ejecuta y espera la siguiente.
// Las cajas y las funciones se conservan entre una y otra.
export function runRepl(version: string): void {
  consoleIO.write(`Sago ${version}. Press Ctrl + C to exit.\n`);
  const interpreter = new Interpreter(consoleIO);
  let checker = new Checker();

  let source = "";
  while (true) {
    const line = consoleIO.read(source ? "... " : "> ");
    if (line === undefined) return;
    source += line + "\n";

    try {
      const tokens = tokenize(source);
      if (hasOpenBlock(tokens)) continue;

      const program = parse(tokens);
      // Se revisa con una copia: si algo falla, no quedan anotadas cajas que no
      // se llegaron a crear.
      const nextChecker = checker.copy();
      nextChecker.check(program);
      runEntry(program, interpreter);
      checker = nextChecker;
    } catch (error) {
      showError(error, source);
    }
    source = "";
  }
}

// Ejecuta lo que se escribió. Si es una expresión, muestra su valor.
function runEntry(program: Statement[], interpreter: Interpreter): void {
  const [statement] = program;
  if (statement?.kind !== "ExpressionStatement") {
    interpreter.run(program);
    return;
  }
  const value = interpreter.valueOf(statement.expression);
  if (value !== undefined) consoleIO.write(toInnerText(value) + "\n");
}

// Dice si quedó algo sin cerrar. En ese caso, la instrucción sigue en otra línea.
function hasOpenBlock(tokens: Token[]): boolean {
  let open = 0;
  for (const { type } of tokens) {
    if (type === "{" || type === "(" || type === "[") open++;
    if (type === "}" || type === ")" || type === "]") open--;
  }
  return open > 0;
}
