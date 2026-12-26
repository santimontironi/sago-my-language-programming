import type { Expression, Statement } from "./ast.js";
import { builtins, type SagoIO } from "./builtins.js";
import { SagoError } from "./errors.js";
import type { Value } from "./values.js";

// Los nodos de cada clase que tienen su propio método.
type BinaryNode = Extract<Expression, { kind: "Binary" }>;
type CallNode = Extract<Expression, { kind: "Call" }>;

// Recorre el AST y hace lo que dice cada nodo. No revisa los tipos ni los
// nombres: de eso ya se encargó el type checker antes de ejecutar.
export class Interpreter {
  // Las cajas creadas hasta el momento, con su valor.
  private readonly variables = new Map<string, Value>();

  constructor(private readonly io: SagoIO) {}

  run(program: Statement[]): void {
    for (const statement of program) this.execute(statement);
  }

  // Ejecuta una instrucción: hace algo, pero no da un valor.
  private execute(statement: Statement): void {
    switch (statement.kind) {
      case "Declare":
        this.variables.set(statement.name, this.evaluate(statement.value));
        break;
      case "ExpressionStatement":
        this.evaluate(statement.expression);
        break;
    }
  }

  // Resuelve una expresión hasta llegar a su valor. Para eso, primero resuelve
  // las expresiones que tiene adentro.
  private evaluate(node: Expression): Value {
    switch (node.kind) {
      case "Literal":
        return node.value;
      case "Variable":
        return this.variables.get(node.name)!;
      case "Unary":
        return -(this.evaluate(node.operand) as number);
      case "Binary":
        return this.binary(node);
      case "Call":
        // Puede no haber valor, pero el type checker no deja que se use.
        return this.call(node) as Value;
    }
  }

  private binary(node: BinaryNode): number {
    const left = this.evaluate(node.left) as number;
    const right = this.evaluate(node.right) as number;

    if ((node.operator === "/" || node.operator === "%") && right === 0) {
      const { line, column, length } = node;
      const message = "You can't divide by zero.";
      throw new SagoError({ stage: "runtime", message, line, column, length });
    }

    switch (node.operator) {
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

  private call(node: CallNode): Value | undefined {
    const args = node.args.map((arg) => this.evaluate(arg));
    return builtins.get(node.name)!.run(args, this.io);
  }
}
