import type { Expression, Position, Statement, TypeNode } from "./ast.js";
import { SagoError } from "./errors.js";
import type { Token, TokenType } from "./token.js";

// Convierte la lista de tokens en el AST: una instrucción por elemento.
export function parse(tokens: Token[]): Statement[] {
  return new Parser(tokens).program();
}

// Recorre los tokens de izquierda a derecha. Cada regla de la gramática del spec
// es un método, y las reglas se llaman entre sí para armar el árbol.
class Parser {
  private current = 0;

  constructor(private readonly tokens: Token[]) {}

  program(): Statement[] {
    const statements: Statement[] = [];
    this.take("Newline");
    while (this.peek().type !== "EndOfFile") {
      statements.push(this.statement());
      if (this.peek().type !== "EndOfFile") this.expect("Newline", "the end of the line");
    }
    return statements;
  }

  // --- Instrucciones ---

  private statement(): Statement {
    const keyword = this.take("box", "seal");
    if (keyword) return this.declaration(keyword);

    const start = this.peek();
    const expression = this.expression();
    return { kind: "ExpressionStatement", expression, ...this.positionFrom(start) };
  }

  // box age as number = 20
  private declaration(keyword: Token): Statement {
    const name = this.expect("Identifier", "a name").text;
    const type = this.take("as") ? this.type() : undefined;
    this.expect("=", "'='");
    const value = this.expression();
    const sealed = keyword.type === "seal";
    return { kind: "Declare", name, sealed, type, value, ...this.positionFrom(keyword) };
  }

  // number, string, bool, list of ... o dict of ...
  private type(): TypeNode {
    const token = this.expect("Identifier", "a type");
    switch (token.text) {
      case "number":
      case "string":
      case "bool":
        return { kind: "Simple", name: token.text };
      case "list":
        this.expect("of", "'of'");
        return { kind: "List", of: this.type() };
      case "dict":
        this.expect("of", "'of'");
        return { kind: "Dict", of: this.type() };
      default:
        throw this.errorAt(
          token,
          `I don't know the type '${token.text}'.`,
          "The types are number, string, bool, list of ... and dict of ...",
        );
    }
  }

  // --- Expresiones ---
  // Van de la que se resuelve última a la que se resuelve primero. Por eso
  // en 2 + 3 * 4 la multiplicación queda adentro de la suma.

  private expression(): Expression {
    return this.additive();
  }

  private additive(): Expression {
    const start = this.peek();
    let left = this.multiply();
    let operator;
    while ((operator = this.take("+", "-"))) {
      const right = this.multiply();
      left = { kind: "Binary", operator: operator.type, left, right, ...this.positionFrom(start) };
    }
    return left;
  }

  private multiply(): Expression {
    const start = this.peek();
    let left = this.unary();
    let operator;
    while ((operator = this.take("*", "/", "%"))) {
      const right = this.unary();
      left = { kind: "Binary", operator: operator.type, left, right, ...this.positionFrom(start) };
    }
    return left;
  }

  private unary(): Expression {
    const minus = this.take("-");
    if (!minus) return this.primary();
    return { kind: "Unary", operator: "-", operand: this.unary(), ...this.positionFrom(minus) };
  }

  // Lo más básico: un valor, un nombre, una llamada o algo entre paréntesis.
  private primary(): Expression {
    const number = this.take("Number");
    if (number) return { kind: "Literal", value: Number(number.text), ...this.positionFrom(number) };

    const bool = this.take("true", "false");
    if (bool) return { kind: "Literal", value: bool.type === "true", ...this.positionFrom(bool) };

    const name = this.take("Identifier");
    if (name) {
      if (this.take("(")) {
        return { kind: "Call", name: name.text, args: this.args(), ...this.positionFrom(name) };
      }
      return { kind: "Variable", name: name.text, ...this.positionFrom(name) };
    }

    if (this.take("(")) {
      const expression = this.expression();
      this.expect(")", "')'");
      return expression;
    }

    throw this.unexpected("a value");
  }

  // Valores de una llamada, hasta el ")" que la cierra.
  private args(): Expression[] {
    if (this.take(")")) return [];
    const args = [this.expression()];
    while (this.take(",")) args.push(this.expression());
    this.expect(")", "')'");
    return args;
  }

  // --- Lectura de tokens ---

  // Mira el token actual sin avanzar.
  private peek(): Token {
    return this.tokens[this.current];
  }

  // Si el token actual es de alguno de esos tipos, lo devuelve y avanza.
  private take<T extends TokenType>(...types: T[]): (Token & { type: T }) | undefined {
    const token = this.peek();
    if (!(types as TokenType[]).includes(token.type)) return undefined;
    this.current++;
    return token as Token & { type: T };
  }

  // Igual que take, pero el token es obligatorio: si no está, es un error.
  private expect(type: TokenType, description: string): Token {
    const token = this.take(type);
    if (!token) throw this.unexpected(description);
    return token;
  }

  // Lugar que va desde un token hasta el último que se leyó. Si ocupa varias
  // líneas, llega hasta el último token de la primera, porque se muestra una sola.
  private positionFrom(start: Token): Position {
    let last = this.current - 1;
    while (this.tokens[last].line !== start.line) last--;
    const end = this.tokens[last];
    const length = end.column + end.text.length - start.column;
    return { line: start.line, column: start.column, length };
  }

  // --- Errores ---

  // Error de orden: se esperaba una cosa y el token actual es otra.
  private unexpected(expected: string): SagoError {
    const token = this.peek();
    const lineEnded = token.type === "Newline" || token.type === "EndOfFile";
    const found = lineEnded ? "the line ended" : `I found '${token.text}'`;
    return this.errorAt(token, `I expected ${expected} here, but ${found}.`);
  }

  private errorAt(token: Token, message: string, tip?: string): SagoError {
    // EndOfFile no tiene texto, pero igual hay que marcar un lugar.
    const length = Math.max(1, token.text.length);
    const { line, column } = token;
    return new SagoError({ stage: "parser", message, line, column, length, tip });
  }
}
