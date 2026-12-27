import type {
  ArithmeticOperator,
  ComparisonOperator,
  Expression,
  ExpressionOf,
  Position,
  Statement,
  StatementOf,
} from "./ast.js";
import {
  builtins,
  missingItem,
  sealedMessage,
  type BuiltinName,
  type SagoIO,
} from "./builtins.js";
import { Environment, type SagoFunction } from "./environment.js";
import { SagoError } from "./errors.js";
import { hasItem, isSealed, sealedCopy, toText, withoutNoise, type Value } from "./values.js";

// Cuántas llamadas puede haber una adentro de otra.
const MAX_CALLS = 1000;

// Aviso de que se ejecutó un stop o un return, que corta los bloques que haya en
// el medio. Un stop llega hasta el while más cercano. Un return, hasta la llamada,
// con el valor que devuelve.
type Interruption = { kind: "Stop" } | { kind: "Return"; value: Value | undefined };

// Recorre el AST y hace lo que dice cada nodo. No revisa los tipos ni los
// nombres: de eso ya se encargó el type checker antes de ejecutar.
export class Interpreter {
  // La última variable creada, conectada con todas las que se pueden usar.
  private environment: Environment | undefined;
  // Cuántas llamadas a funciones están sin terminar.
  private openCalls = 0;

  constructor(private readonly io: SagoIO) {}

  run(program: Statement[]): void {
    this.reserveFunctions(program);
    for (const statement of program) this.execute(statement);
  }

  // Resuelve una expresión suelta. Da undefined si es una llamada que no
  // devuelve ningún valor, como say(1).
  valueOf(node: Expression): Value | undefined {
    return this.evaluate(node);
  }

  // --- Instrucciones ---

  // Ejecuta una instrucción. Solo da un resultado si se encontró un stop o un return.
  private execute(statement: Statement): Interruption | undefined {
    switch (statement.kind) {
      case "Declare": {
        const value = this.evaluate(statement.value);
        this.define(statement.name, statement.sealed ? sealedCopy(value) : value);
        return undefined;
      }
      case "FnDeclare":
        this.environment!.find(statement.name)!.value = {
          params: statement.params.map((param) => param.name),
          body: statement.body,
          closure: this.environment!,
        };
        return undefined;
      case "Assign":
        this.assign(statement);
        return undefined;
      case "If":
        if (this.evaluate(statement.condition)) return this.block(statement.then);
        return statement.otherwise && this.block(statement.otherwise);
      case "While":
        while (this.evaluate(statement.condition)) {
          const interruption = this.block(statement.body);
          if (interruption?.kind === "Stop") return undefined;
          if (interruption) return interruption;
        }
        return undefined;
      case "Stop":
        return { kind: "Stop" };
      case "ForIn":
        return this.forIn(statement);
      case "ForRange":
        return this.forRange(statement);
      case "Return":
        return { kind: "Return", value: statement.value && this.evaluate(statement.value) };
      case "ExpressionStatement":
        this.evaluate(statement.expression);
        return undefined;
    }
  }

  // Ejecuta un bloque. Lo que se declara adentro deja de existir al terminar.
  // before son las variables con las que empieza, como la de un for.
  private block(statements: Statement[], before = this.environment): Interruption | undefined {
    const outside = this.environment;
    this.environment = before;
    try {
      this.reserveFunctions(statements);
      for (const statement of statements) {
        const interruption = this.execute(statement);
        if (interruption) return interruption;
      }
      return undefined;
    } finally {
      this.environment = outside;
    }
  }

  // Reserva los nombres de las funciones de un bloque antes de empezar, para que
  // una pueda llamar a otra que está más abajo.
  private reserveFunctions(statements: Statement[]): void {
    for (const statement of statements) {
      if (statement.kind === "FnDeclare") this.define(statement.name, undefined);
    }
  }

  private define(name: string, value: Value | undefined): void {
    this.environment = new Environment(name, value, this.environment);
  }

  private assign(node: StatementOf<"Assign">): void {
    const { target, operator } = node;

    if (target.kind === "Variable") {
      const variable = this.environment!.find(target.name)!;
      const current = variable.value as Value;
      const value = this.evaluate(node.value);
      variable.value = operator ? this.arithmetic(operator, current, value, node) : value;
      return;
    }

    const container = this.evaluate(target.target) as Value[] | Map<string, Value>;
    const key = withoutNoise(this.evaluate(target.index));
    if (isSealed(container)) throw runtimeError(target, sealedMessage(container));
    const current = operator && this.item(container, key, target);
    let value = this.evaluate(node.value);
    if (operator) value = this.arithmetic(operator, current!, value, node);

    if (container instanceof Map) {
      container.set(key as string, value);
    } else {
      if (!hasItem(container, key)) throw runtimeError(target, ...missingItem(container, key));
      container[key as number] = value;
    }
  }

  private forIn(node: StatementOf<"ForIn">): Interruption | undefined {
    const iterable = this.evaluate(node.iterable) as Value[] | Map<string, Value>;
    // Se recorre una copia, para que el bucle termine aunque adentro se agreguen valores.
    const items = iterable instanceof Map ? [...iterable.keys()] : [...iterable];
    for (const item of items) {
      const interruption = this.block(node.body, new Environment(node.name, item, this.environment));
      if (interruption) return interruption;
    }
    return undefined;
  }

  private forRange(node: StatementOf<"ForRange">): Interruption | undefined {
    const from = this.wholeNumber(node.from);
    const to = this.wholeNumber(node.to);
    for (let number = from; number <= to; number++) {
      const interruption = this.block(node.body, new Environment(node.name, number, this.environment));
      if (interruption) return interruption;
    }
    return undefined;
  }

  private wholeNumber(node: Expression): number {
    const value = withoutNoise(this.evaluate(node)) as number;
    if (!Number.isInteger(value)) {
      throw runtimeError(node, `A range needs whole numbers, but this value is ${toText(value)}.`);
    }
    return value;
  }

  // --- Expresiones ---

  // Resuelve una expresión hasta llegar a su valor. Para eso, primero resuelve
  // las expresiones que tiene adentro.
  private evaluate(node: Expression): Value {
    switch (node.kind) {
      case "Literal":
        return node.value;
      case "Interpolation":
        return node.parts
          .map((part) => (typeof part === "string" ? part : toText(this.evaluate(part))))
          .join("");
      case "Variable":
        return this.environment!.find(node.name)!.value as Value;
      case "Unary": {
        const value = this.evaluate(node.operand);
        return node.operator === "not" ? !value : -(value as number);
      }
      case "Binary":
        return this.binary(node);
      case "Logical": {
        const left = this.evaluate(node.left);
        // Si el lado izquierdo ya decide el resultado, el derecho no se resuelve.
        if (left === (node.operator === "or")) return left;
        return this.evaluate(node.right);
      }
      case "Call":
        // Puede no haber valor, pero el type checker no deja que se use.
        return this.call(node) as Value;
      case "Index": {
        const container = this.evaluate(node.target) as Value[] | Map<string, Value>;
        return this.item(container, withoutNoise(this.evaluate(node.index)), node);
      }
      case "ListLiteral":
        return node.items.map((item) => this.evaluate(item));
      case "DictLiteral":
        return new Map(
          node.entries.map(({ key, value }) => [this.evaluate(key) as string, this.evaluate(value)]),
        );
    }
  }

  // Lee una posición de una lista o una clave de un diccionario.
  private item(container: Value[] | Map<string, Value>, key: Value, node: Position): Value {
    if (!hasItem(container, key)) throw runtimeError(node, ...missingItem(container, key));
    return container instanceof Map ? container.get(key as string)! : container[key as number];
  }

  private binary(node: ExpressionOf<"Binary">): Value {
    const left = this.evaluate(node.left);
    const right = this.evaluate(node.right);
    if (isComparison(node.operator)) return compare(node.operator, left, right);
    return this.arithmetic(node.operator, left, right, node);
  }

  private arithmetic(
    operator: ArithmeticOperator,
    leftValue: Value,
    rightValue: Value,
    node: Position,
  ): Value {
    // Con "+" también pueden ser dos textos: en ese caso, JavaScript los une.
    const left = leftValue as number;
    const right = rightValue as number;
    if ((operator === "/" || operator === "%") && right === 0) {
      throw runtimeError(node, "You can't divide by zero.");
    }

    switch (operator) {
      case "+":
        return left + right;
      case "-":
        return left - right;
      case "*":
        return left * right;
      case "/":
        return left / right;
      case "%":
        return left % right;
    }
  }

  // --- Llamadas ---

  private call(node: ExpressionOf<"Call">): Value | undefined {
    const declared = this.environment?.find(node.name);
    if (declared && !declared.value) {
      throw runtimeError(
        node,
        `'${node.name}' is called before the line that declares it.`,
        `Move 'fn ${node.name}' above this line.`,
      );
    }

    const args = node.args.map((arg) => this.evaluate(arg));
    if (declared) return this.callFunction(declared.value as SagoFunction, args, node);
    return builtins[node.name as BuiltinName].run(args, {
      io: this.io,
      fail: (message, tip) => runtimeError(node, message, tip),
    });
  }

  private callFunction(
    fn: SagoFunction,
    args: Value[],
    node: ExpressionOf<"Call">,
  ): Value | undefined {
    if (this.openCalls === MAX_CALLS) throw tooManyCalls(node);

    // La función ve lo que había donde se declaró, más sus parámetros.
    let environment = fn.closure;
    fn.params.forEach((param, index) => {
      environment = new Environment(param, args[index], environment);
    });

    this.openCalls++;
    try {
      const interruption = this.block(fn.body, environment);
      return interruption?.kind === "Return" ? interruption.value : undefined;
    } catch (error) {
      // Con expresiones muy anidadas, JavaScript se queda sin lugar antes del límite.
      if (error instanceof RangeError && error.message.includes("call stack")) {
        throw tooManyCalls(node);
      }
      throw error;
    } finally {
      this.openCalls--;
    }
  }
}

function isComparison(
  operator: ArithmeticOperator | ComparisonOperator,
): operator is ComparisonOperator {
  return ["==", "!=", "<", "<=", ">", ">="].includes(operator);
}

// Compara los números tal como se muestran: si se ven iguales, son iguales.
function compare(operator: ComparisonOperator, leftValue: Value, rightValue: Value): boolean {
  const left = withoutNoise(leftValue);
  const right = withoutNoise(rightValue);
  switch (operator) {
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case "<":
      return left < right;
    case "<=":
      return left <= right;
    case ">":
      return left > right;
    case ">=":
      return left >= right;
  }
}

function tooManyCalls(node: ExpressionOf<"Call">): SagoError {
  return runtimeError(
    node,
    "There are too many calls inside other calls.",
    `Check that '${node.name}' stops calling itself at some point.`,
  );
}

// Crea un error que marca el lugar del programa que ocupa un nodo.
function runtimeError(
  { line, column, length }: Position,
  message: string,
  tip?: string,
): SagoError {
  return new SagoError({ stage: "runtime", message, line, column, length, tip });
}
