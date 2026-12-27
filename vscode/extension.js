import * as vscode from "vscode";
import { Checker } from "./core/checker.js";
import { SagoError } from "./core/errors.js";
import { tokenize } from "./core/lexer.js";
import { parse } from "./core/parser.js";

// VS Code llama a esta función al abrir el primer archivo .sago. Desde ahí, cada
// archivo se revisa al abrirlo y en cada cambio.
export function activate(context) {
  const problems = vscode.languages.createDiagnosticCollection("sago");

  function review(document) {
    if (document.languageId === "sago") problems.set(document.uri, findProblems(document));
  }

  context.subscriptions.push(
    problems,
    vscode.workspace.onDidOpenTextDocument(review),
    vscode.workspace.onDidChangeTextDocument(({ document }) => review(document)),
    vscode.workspace.onDidCloseTextDocument(({ uri }) => problems.delete(uri)),
  );
  vscode.workspace.textDocuments.forEach(review);
}

// Pasa el programa por las etapas anteriores a la ejecución. Como se detienen en
// el primer error, da una lista con un problema o vacía.
function findProblems(document) {
  try {
    new Checker().check(parse(tokenize(document.getText())));
    return [];
  } catch (error) {
    // Si no es un SagoError, la falla es del propio Sago y no del programa.
    if (!(error instanceof SagoError)) {
      console.error(error);
      return [];
    }
    return [toProblem(error, document)];
  }
}

// Convierte un error de Sago en uno de VS Code, que cuenta líneas y columnas
// desde 0.
function toProblem({ message, tip, line, column, length }, document) {
  const start = column - 1;
  let range = document.validateRange(new vscode.Range(line - 1, start, line - 1, start + length));
  // Si la línea terminó antes de tiempo no hay nada que subrayar ahí: se marca el
  // último carácter.
  if (range.isEmpty && start > 0) {
    range = new vscode.Range(line - 1, range.start.character - 1, line - 1, range.start.character);
  }
  const problem = new vscode.Diagnostic(range, tip ? `${message}\nTip: ${tip}` : message);
  problem.source = "Sago";
  return problem;
}
