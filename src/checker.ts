import type { Expression, Position, Statement, TypeNode } from "./ast.js";
import { builtins } from "./builtins.js";
import { SagoError } from "./errors.js";

// Los nodos de cada clase que tienen su propio método.
type DeclareNode = Extract<Statement, { kind: "Declare" }>;
type BinaryNode = Extract<Expression, { kind: "Binary" }>;
type CallNode = Extract<Expression, { kind: "Call" }>;

const numberType: TypeNode = { kind: "Simple", name: "number" };
const boolType: TypeNode = { kind: "Simple", name: "bool" };

// Recorre el AST antes de ejecutar y revisa que los tipos y los nombres estén
// bien. No calcula valores: de 20 + 1 solo le importa que da un number.
export class Checker {
  // Las cajas declaradas hasta el momento.
  private readonly variables = new Map<string, { type: TypeNode; sealed: boolean }>();

  check(program: Statement[]): void {
    for (const statement of program) this.statement(statement);
  }

  private statement(statement: Statement): void {
    switch (statement.kind) {
      case "Declare":
        this.declare(statement);
        break;
      case "ExpressionStatement":
        // Una llamada suelta, como say(1), no necesita devolver un valor.
        if (statement.expression.kind === "Call") this.call(statement.expression);
        else this.typeOf(statement.expression);
        break;
    }
  }

  private declare(node: DeclareNode): void {
    const existing = this.variables.get(node.name);
    if (existing) {
      const tip = existing.sealed
        ? "Choose another name."
        : `Write ${node.name} = ... to change its value, or choose another name.`;
      throw typeError(`'${node.name}' already exists.`, node, tip);
    }

    const valueType = this.typeOf(node.value);
    const type = node.type ?? valueType;
    if (nameOf(type) !== nameOf(valueType)) {
      throw typeError(
        `'${node.name}' is a ${nameOf(type)}, but this value is a ${nameOf(valueType)}.`,
        node.value,
      );
    }
    this.variables.set(node.name, { type, sealed: node.sealed });
  }

  // Averigua de qué tipo es el valor que va a dar una expresión.
  private typeOf(node: Expression): TypeNode {
    switch (node.kind) {
      case "Literal":
        return typeof node.value === "number" ? numberType : boolType;
      case "Variable":
        return this.variable(node.name, node);
      case "Unary":
        this.expectNumber(node.operand, node.operator);
        return numberType;
      case "Binary":
        return this.binary(node);
      case "Call":
        this.call(node);
        throw typeError(`'${node.name}' doesn't give back a value.`, node);
    }
  }

  private variable(name: string, position: Position): TypeNode {
    const variable = this.variables.get(name);
    if (variable) return variable.type;
    if (builtins.has(name)) {
      throw typeError(
        `'${name}' is a function, so it needs to be called.`,
        position,
        `Write ${name}(...) to call it.`,
      );
    }
    throw this.notFound(name, position);
  }

  private binary(node: BinaryNode): TypeNode {
    if (node.operator !== "+") {
      this.expectNumber(node.left, node.operator);
      this.expectNumber(node.right, node.operator);
      return numberType;
    }

    const left = nameOf(this.typeOf(node.left));
    const right = nameOf(this.typeOf(node.right));
    if (left !== "number" || right !== "number") {
      throw typeError(`You can't add a ${left} and a ${right}.`, node);
    }
    return numberType;
  }

  private expectNumber(node: Expression, operator: string): void {
    const type = nameOf(this.typeOf(node));
    if (type !== "number") {
      throw typeError(`'${operator}' only works with numbers, but this value is a ${type}.`, node);
    }
  }

  private call(node: CallNode): void {
    const { name, args } = node;
    if (this.variables.has(name)) {
      throw typeError(`'${name}' is not a function, so it can't be called.`, node);
    }
    const builtin = builtins.get(name);
    if (!builtin) throw this.notFound(name, node);

    if (args.length !== builtin.params) {
      const needed = `${builtin.params} value${builtin.params === 1 ? "" : "s"}`;
      throw typeError(`'${name}' needs ${needed}, but you gave it ${args.length}.`, node);
    }
    for (const arg of args) this.typeOf(arg);
  }

  // Error de un nombre que no existe. Si hay uno parecido, lo sugiere.
  private notFound(name: string, position: Position): SagoError {
    const similar = findSimilar(name, [...this.variables.keys(), ...builtins.keys()]);
    return typeError(
      `I can't find anything called '${name}'.`,
      // Marca solo el nombre, no toda la llamada.
      { ...position, length: name.length },
      similar && `Did you mean '${similar}'?`,
    );
  }
}

// Escribe un tipo como en Sago, por ejemplo "list of number".
function nameOf(type: TypeNode): string {
  switch (type.kind) {
    case "Simple":
      return type.name;
    case "List":
      return `list of ${nameOf(type.of)}`;
    case "Dict":
      return `dict of ${nameOf(type.of)}`;
  }
}

// Crea un error que marca el lugar del programa que ocupa un nodo.
function typeError(message: string, { line, column, length }: Position, tip?: string): SagoError {
  return new SagoError({ stage: "types", message, line, column, length, tip });
}

// Busca el nombre más parecido. Se permite un error de tipeo cada tres letras,
// con un máximo de dos, para no sugerir nombres que no tienen nada que ver.
function findSimilar(name: string, candidates: string[]): string | undefined {
  let best: string | undefined;
  let fewestTypos = Math.min(2, Math.floor(name.length / 3)) + 1;
  for (const candidate of candidates) {
    const typos = countTypos(name, candidate);
    if (typos < fewestTypos) {
      best = candidate;
      fewestTypos = typos;
    }
  }
  return best;
}

// Cuenta cuántos errores de tipeo separan dos palabras: una letra de más, de
// menos, cambiada, o dos letras vecinas invertidas.
function countTypos(a: string, b: string): number {
  // typos[i][j] compara las primeras i letras de a con las primeras j de b.
  const typos = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : i)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      typos[i][j] = Math.min(
        typos[i - 1][j] + 1,
        typos[i][j - 1] + 1,
        typos[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        typos[i][j] = Math.min(typos[i][j], typos[i - 2][j - 2] + 1);
      }
    }
  }
  return typos[a.length][b.length];
}
