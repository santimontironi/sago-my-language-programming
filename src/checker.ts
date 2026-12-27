import type {
  ArithmeticOperator,
  Expression,
  ExpressionOf,
  Param,
  Position,
  Statement,
  StatementOf,
  TypeNode,
} from "./ast.js";
import { builtins, isBuiltin, type BuiltinName } from "./builtins.js";
import { SagoError } from "./errors.js";

const numberType: TypeNode = { kind: "Simple", name: "number" };
const stringType: TypeNode = { kind: "Simple", name: "string" };
const boolType: TypeNode = { kind: "Simple", name: "bool" };

// Lo que se sabe de cada nombre declarado.
type Declared =
  | { kind: "variable"; type: TypeNode; sealed: boolean }
  | { kind: "function"; params: Param[]; returns?: TypeNode };

// Recorre el AST antes de ejecutar y revisa que los tipos y los nombres estén
// bien. No calcula valores: de 20 + 1 solo le importa que da un number.
export class Checker {
  // Los nombres declarados en cada bloque abierto. El último es el actual.
  private readonly scopes: Map<string, Declared>[];
  // La función que se está revisando, para saber qué puede devolver un return.
  private currentFunction: StatementOf<"FnDeclare"> | undefined;

  // El bucle más cercano que se está revisando, para saber si puede haber un stop.
  private currentLoop: "while" | "for" | undefined;

  constructor(declared = new Map<string, Declared>()) {
    this.scopes = [declared];
  }

  check(program: Statement[]): void {
    this.statements(program);
  }

  // Crea otro type checker que ya conoce los mismos nombres. Lo que se declare
  // en uno no afecta al otro.
  copy(): Checker {
    return new Checker(new Map(this.scopes[0]));
  }

  // --- Instrucciones ---

  // Primero anota todas las funciones, para que una pueda llamar a otra que
  // está más abajo.
  private statements(statements: Statement[]): void {
    for (const statement of statements) {
      if (statement.kind === "FnDeclare") {
        const { name, params, returns } = statement;
        this.define(name, { kind: "function", params, returns }, statement);
      }
    }
    for (const statement of statements) this.statement(statement);
  }

  private statement(statement: Statement): void {
    switch (statement.kind) {
      case "Declare":
        this.declare(statement);
        break;
      case "FnDeclare":
        this.fnDeclare(statement);
        break;
      case "Assign":
        this.assign(statement);
        break;
      case "If":
        this.condition(statement.condition);
        this.block(statement.then);
        if (statement.otherwise) this.block(statement.otherwise);
        break;
      case "While":
        this.condition(statement.condition);
        this.loop("while", statement.body);
        break;
      case "Stop":
        this.stopStatement(statement);
        break;
      case "ForIn":
        this.loop("for", statement.body, () => {
          const type = this.itemType(statement.iterable);
          this.define(statement.name, { kind: "variable", type, sealed: false }, statement);
        });
        break;
      case "ForRange":
        this.expectNumber(statement.from, "..");
        this.expectNumber(statement.to, "..");
        this.loop("for", statement.body, () => {
          this.define(statement.name, { kind: "variable", type: numberType, sealed: false }, statement);
        });
        break;
      case "Return":
        this.returnStatement(statement);
        break;
      case "ExpressionStatement":
        // Una llamada suelta, como say(1), no necesita devolver un valor.
        if (statement.expression.kind === "Call") this.call(statement.expression);
        else this.typeOf(statement.expression);
        break;
    }
  }

  // Revisa un bloque con sus propios nombres. prepare declara los que ya tiene
  // al empezar, como los parámetros de una función.
  private block(statements: Statement[], prepare?: () => void): void {
    this.scopes.push(new Map());
    prepare?.();
    this.statements(statements);
    this.scopes.pop();
  }

  // Revisa el bloque de un bucle.
  private loop(kind: "while" | "for", body: Statement[], prepare?: () => void): void {
    const outerLoop = this.currentLoop;
    this.currentLoop = kind;
    this.block(body, prepare);
    this.currentLoop = outerLoop;
  }

  private stopStatement(node: StatementOf<"Stop">): void {
    if (this.currentLoop === "for") throw typeError("'stop' can't end a 'for', only a 'while'.", node);
    if (!this.currentLoop) throw typeError("'stop' only works inside a 'while'.", node);
  }

  private declare(node: StatementOf<"Declare">): void {
    const valueType = this.typeOf(node.value, node.type);
    this.define(node.name, { kind: "variable", type: node.type, sealed: node.sealed }, node);
    if (!sameType(node.type, valueType)) {
      throw this.wrongValue(node.name, node.type, valueType, node.value);
    }
  }

  private fnDeclare(node: StatementOf<"FnDeclare">): void {
    const outerFunction = this.currentFunction;
    const outerLoop = this.currentLoop;
    this.currentFunction = node;
    // Un stop no puede cortar un bucle que está afuera de la función.
    this.currentLoop = undefined;
    this.block(node.body, () => {
      for (const param of node.params) {
        this.define(param.name, { kind: "variable", type: param.type, sealed: false }, param);
      }
    });
    this.currentFunction = outerFunction;
    this.currentLoop = outerLoop;

    if (node.returns && !alwaysReturns(node.body)) {
      throw typeError(
        `'${node.name}' must give back a ${nameOf(node.returns)}, but it can end without a 'return'.`,
        node,
      );
    }
  }

  private assign(node: StatementOf<"Assign">): void {
    const { target, operator, value } = node;
    this.rejectSealed(target, target.kind === "Variable" ? "value" : "content");
    const type = this.typeOf(target);
    const valueType = operator
      ? this.arithmetic(operator, target, value, node)
      : this.typeOf(value, type);
    if (sameType(type, valueType)) return;

    if (target.kind === "Variable") throw this.wrongValue(target.name, type, valueType, value);
    const containerType = nameOf(this.typeOf(target.target));
    throw typeError(`This is a ${containerType}, so it can't hold a ${nameOf(valueType)}.`, value);
  }

  // No deja cambiar un seal: ni su valor, ni lo que tiene adentro.
  private rejectSealed(target: Expression, part: "value" | "content"): void {
    let root = target;
    while (root.kind === "Index") root = root.target;
    if (root.kind !== "Variable") return;

    const declared = this.find(root.name);
    if (declared?.kind !== "variable" || !declared.sealed) return;
    throw typeError(
      `'${root.name}' is sealed, so its ${part} can't change.`,
      target,
      "use 'box' instead of 'seal' if it needs to change.",
    );
  }

  private condition(node: Expression): void {
    const type = this.typeOf(node);
    if (!sameType(type, boolType)) {
      throw typeError(`This condition is a ${nameOf(type)}, but it must be true or false.`, node);
    }
  }

  // Tipo de lo que da un for en cada vuelta: los valores de una lista o las
  // claves de un diccionario.
  private itemType(iterable: Expression): TypeNode {
    const type = this.typeOf(iterable);
    if (type.kind === "List") return type.of;
    if (type.kind === "Dict") return stringType;
    throw typeError(
      `'for' needs a list, a dict or a range, but this value is a ${nameOf(type)}.`,
      iterable,
    );
  }

  private returnStatement(node: StatementOf<"Return">): void {
    const fn = this.currentFunction;
    if (!fn) throw typeError("'return' only works inside a function.", node);

    if (!node.value) {
      if (!fn.returns) return;
      throw typeError(
        `'${fn.name}' must give back a ${nameOf(fn.returns)}, but this 'return' has no value.`,
        node,
      );
    }

    const type = this.typeOf(node.value, fn.returns);
    if (!fn.returns) {
      throw typeError(
        `'${fn.name}' doesn't say what type it gives back, so it can't return a value.`,
        node,
        `Write 'as ${nameOf(type)}' after its ')'.`,
      );
    }
    if (!sameType(type, fn.returns)) {
      throw typeError(
        `'${fn.name}' must give back a ${nameOf(fn.returns)}, but this value is a ${nameOf(type)}.`,
        node.value,
      );
    }
  }

  // --- Expresiones ---

  // Averigua de qué tipo es el valor que va a dar una expresión. expected es el
  // tipo que se espera ahí: solo sirve para saber de qué es una lista vacía.
  private typeOf(node: Expression, expected?: TypeNode): TypeNode {
    switch (node.kind) {
      case "Literal":
        if (typeof node.value === "number") return numberType;
        return typeof node.value === "string" ? stringType : boolType;
      case "Interpolation":
        for (const part of node.parts) {
          if (typeof part !== "string") this.typeOf(part);
        }
        return stringType;
      case "Variable":
        return this.variable(node);
      case "Unary":
        if (node.operator === "not") {
          this.expectBool(node.operand, "not");
          return boolType;
        }
        this.expectNumber(node.operand, "-");
        return numberType;
      case "Binary":
        return this.binary(node);
      case "Logical":
        this.expectBool(node.left, node.operator);
        this.expectBool(node.right, node.operator);
        return boolType;
      case "Call": {
        const type = this.call(node);
        if (!type) throw typeError(`'${node.name}' doesn't give back a value.`, node);
        return type;
      }
      case "Index":
        return this.index(node);
      case "ListLiteral":
        return {
          kind: "List",
          of: this.sharedType(node, node.items, expected?.kind === "List" ? expected.of : undefined),
        };
      case "DictLiteral": {
        for (const { key } of node.entries) this.typeOf(key);
        const values = node.entries.map((entry) => entry.value);
        return {
          kind: "Dict",
          of: this.sharedType(node, values, expected?.kind === "Dict" ? expected.of : undefined),
        };
      }
    }
  }

  // Tipo que comparten todos los valores de una lista o un diccionario.
  private sharedType(
    node: ExpressionOf<"ListLiteral" | "DictLiteral">,
    values: Expression[],
    expected: TypeNode | undefined,
  ): TypeNode {
    const kind = node.kind === "ListLiteral" ? "list" : "dict";
    if (values.length === 0) {
      if (expected) return expected;
      throw typeError(
        `This ${kind} is empty, so I can't tell its type.`,
        node,
        `Write the type, like box name as ${kind} of string = ${kind === "list" ? "[]" : "{}"}`,
      );
    }

    const first = this.typeOf(values[0], expected);
    for (const value of values.slice(1)) {
      const type = this.typeOf(value, first);
      if (!sameType(type, first)) {
        throw typeError(
          `All the values of a ${kind} must have the same type: the first is a ${nameOf(first)}, but this one is a ${nameOf(type)}.`,
          value,
        );
      }
    }
    return first;
  }

  private variable(node: ExpressionOf<"Variable">): TypeNode {
    const { name } = node;
    const declared = this.find(name);
    if (declared?.kind === "variable") return declared.type;
    if (declared || isBuiltin(name)) {
      throw typeError(
        `'${name}' is a function, so it needs to be called.`,
        node,
        `Write ${name}(...) to call it.`,
      );
    }
    throw this.notFound(name, node);
  }

  private binary(node: ExpressionOf<"Binary">): TypeNode {
    const { operator, left, right } = node;
    switch (operator) {
      case "==":
      case "!=":
        this.equality(node);
        return boolType;
      case "<":
      case "<=":
      case ">":
      case ">=":
        this.expectNumber(left, operator);
        this.expectNumber(right, operator);
        return boolType;
      default:
        return this.arithmetic(operator, left, right, node);
    }
  }

  private equality(node: ExpressionOf<"Binary">): void {
    const left = this.typeOf(node.left);
    const right = this.typeOf(node.right, left);
    if (!sameType(left, right)) {
      throw typeError(`You can't compare a ${nameOf(left)} and a ${nameOf(right)}.`, node);
    }
    if (left.kind !== "Simple") {
      throw typeError(`'${node.operator}' can't compare lists or dicts.`, node);
    }
  }

  private arithmetic(
    operator: ArithmeticOperator,
    leftNode: Expression,
    rightNode: Expression,
    position: Position,
  ): TypeNode {
    if (operator !== "+") {
      this.expectNumber(leftNode, operator);
      this.expectNumber(rightNode, operator);
      return numberType;
    }

    const left = this.typeOf(leftNode);
    const right = this.typeOf(rightNode);
    // "+" suma dos números o une dos textos.
    if (sameType(left, right) && (sameType(left, numberType) || sameType(left, stringType))) {
      return left;
    }
    const hasText = sameType(left, stringType) || sameType(right, stringType);
    throw typeError(
      `You can't add a ${nameOf(left)} and a ${nameOf(right)}.`,
      position,
      hasText
        ? 'Use "{variable}" to put a value inside a text, or number(...) to turn a text into a number.'
        : undefined,
    );
  }

  private index(node: ExpressionOf<"Index">): TypeNode {
    const target = this.typeOf(node.target);
    const index = this.typeOf(node.index);
    if (target.kind === "Simple") {
      throw typeError(`[ ] only works with lists and dicts, but this value is a ${target.name}.`, node.target);
    }
    if (target.kind === "List" && !sameType(index, numberType)) {
      throw typeError(`A list position must be a number, but this value is a ${nameOf(index)}.`, node.index);
    }
    if (target.kind === "Dict" && !sameType(index, stringType)) {
      throw typeError(`A dict key must be a string, but this value is a ${nameOf(index)}.`, node.index);
    }
    return target.of;
  }

  private expectNumber(node: Expression, operator: string): void {
    const type = this.typeOf(node);
    if (!sameType(type, numberType)) {
      throw typeError(
        `'${operator}' only works with numbers, but this value is a ${nameOf(type)}.`,
        node,
      );
    }
  }

  private expectBool(node: Expression, operator: string): void {
    const type = this.typeOf(node);
    if (!sameType(type, boolType)) {
      throw typeError(
        `'${operator}' only works with true or false, but this value is a ${nameOf(type)}.`,
        node,
      );
    }
  }

  // --- Llamadas ---

  // Revisa una llamada y da el tipo que devuelve, si devuelve algo.
  private call(node: ExpressionOf<"Call">): TypeNode | undefined {
    const { name, args } = node;
    const declared = this.find(name);
    if (declared?.kind === "variable") {
      throw typeError(`'${name}' is not a function, so it can't be called.`, node);
    }
    if (declared) {
      this.expectCount(node, declared.params.length);
      declared.params.forEach((param, index) => this.expectArg(node, args[index], param.type));
      return declared.returns;
    }
    if (isBuiltin(name)) return this.builtinCall(node, name);
    throw this.notFound(name, node);
  }

  // Las funciones incluidas se revisan una por una, porque varias aceptan más de
  // un tipo.
  private builtinCall(node: ExpressionOf<"Call">, name: BuiltinName): TypeNode | undefined {
    this.expectCount(node, builtins[name].params);
    const [first, second] = node.args;

    switch (name) {
      case "say":
        this.typeOf(first);
        return undefined;
      case "ask":
        this.expectArg(node, first, stringType);
        return stringType;
      case "number":
        this.expectArg(node, first, stringType);
        return numberType;
      case "string":
        this.typeOf(first);
        return stringType;
      case "len": {
        const type = this.typeOf(first);
        if (type.kind === "Simple" && type.name !== "string") {
          throw this.wrongArg(node, "list, a dict or a string", type, first);
        }
        return numberType;
      }
      case "has": {
        const type = this.typeOf(first);
        if (type.kind !== "Dict") throw this.wrongArg(node, "dict", type, first);
        this.expectArg(node, second, stringType);
        return boolType;
      }
      case "add": {
        this.rejectSealed(first, "content");
        const type = this.typeOf(first);
        if (type.kind !== "List") throw this.wrongArg(node, "list", type, first);
        this.expectArg(node, second, type.of);
        return undefined;
      }
      case "remove": {
        this.rejectSealed(first, "content");
        const type = this.typeOf(first);
        if (type.kind === "Simple") throw this.wrongArg(node, "list or a dict", type, first);
        this.expectArg(node, second, type.kind === "List" ? numberType : stringType);
        return undefined;
      }
      case "random":
        this.expectArg(node, first, numberType);
        this.expectArg(node, second, numberType);
        return numberType;
      case "round":
        this.expectArg(node, first, numberType);
        return numberType;
      case "upper":
      case "lower":
        this.expectArg(node, first, stringType);
        return stringType;
    }
  }

  private expectCount(node: ExpressionOf<"Call">, count: number): void {
    if (node.args.length === count) return;
    const needed = count === 0 ? "no values" : `${count} value${count === 1 ? "" : "s"}`;
    throw typeError(`'${node.name}' needs ${needed}, but you gave it ${node.args.length}.`, node);
  }

  private expectArg(node: ExpressionOf<"Call">, arg: Expression, expected: TypeNode): void {
    const type = this.typeOf(arg, expected);
    if (!sameType(type, expected)) throw this.wrongArg(node, nameOf(expected), type, arg);
  }

  // --- Nombres ---

  // Declara un nombre en el bloque actual.
  private define(name: string, declared: Declared, position: Position): void {
    const scope = this.scopes[this.scopes.length - 1];
    const existing = scope.get(name);
    if (existing) {
      const canChange = existing.kind === "variable" && !existing.sealed;
      const tip = canChange
        ? `Write ${name} = ... to change its value, or choose another name.`
        : "Choose another name.";
      throw typeError(`'${name}' already exists.`, position, tip);
    }
    scope.set(name, declared);
  }

  // Busca un nombre desde el bloque actual hacia afuera.
  private find(name: string): Declared | undefined {
    return this.scopes.findLast((scope) => scope.has(name))?.get(name);
  }

  // --- Errores ---

  // Error de un nombre que no existe. Si hay uno parecido, lo sugiere.
  private notFound(name: string, position: Position): SagoError {
    const names = this.scopes.flatMap((scope) => [...scope.keys()]);
    const similar = findSimilar(name, [...names, ...Object.keys(builtins)]);
    return typeError(
      `I can't find anything called '${name}'.`,
      // Marca solo el nombre, no toda la llamada.
      { ...position, length: name.length },
      similar && `Did you mean '${similar}'?`,
    );
  }

  private wrongValue(name: string, type: TypeNode, valueType: TypeNode, value: Expression): SagoError {
    return typeError(
      `'${name}' is a ${nameOf(type)}, but this value is a ${nameOf(valueType)}.`,
      value,
    );
  }

  private wrongArg(
    node: ExpressionOf<"Call">,
    needed: string,
    type: TypeNode,
    arg: Expression,
  ): SagoError {
    return typeError(`'${node.name}' needs a ${needed} here, but this value is a ${nameOf(type)}.`, arg);
  }
}

// Dice si un bloque termina siempre en un return, sin importar qué camino tome.
function alwaysReturns(statements: Statement[]): boolean {
  return statements.some((statement) => {
    if (statement.kind === "Return") return true;
    if (statement.kind !== "If" || !statement.otherwise) return false;
    return alwaysReturns(statement.then) && alwaysReturns(statement.otherwise);
  });
}

function sameType(a: TypeNode, b: TypeNode): boolean {
  return nameOf(a) === nameOf(b);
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
