import type {
  ArithmeticOperator,
  Expression,
  Param,
  Position,
  Statement,
  Target,
  TypeNode,
} from "./ast.js";
import { SagoError } from "./errors.js";
import { tokenize } from "./lexer.js";
import type { Token, TokenType } from "./token.js";

// Qué carácter representa cada escape de un texto: "\n" es un salto de línea.
const escapes = new Map([
  ["n", "\n"],
  ["t", "\t"],
  ['"', '"'],
  ["\\", "\\"],
  ["{", "{"],
  ["}", "}"],
]);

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
    return this.statementsUntil("EndOfFile");
  }

  // Lee la expresión que está entre las llaves de un texto.
  interpolated(): Expression {
    const expression = this.expression();
    this.expect("EndOfFile", "'}'");
    return expression;
  }

  // --- Instrucciones ---

  private statementsUntil(end: "EndOfFile" | "}"): Statement[] {
    const statements: Statement[] = [];
    this.take("Newline");
    const isEnd = () => this.peek().type === end || this.peek().type === "EndOfFile";
    while (!isEnd()) {
      statements.push(this.statement());
      if (!isEnd()) this.expect("Newline", "the end of the line");
    }
    return statements;
  }

  private block(): Statement[] {
    const open = this.expect("{", "'{'");
    const statements = this.statementsUntil("}");
    if (!this.take("}")) throw this.errorAt(open, "This block is missing its closing '}'.");
    return statements;
  }

  private statement(): Statement {
    const start = this.peek();
    switch (start.type) {
      case "box":
      case "seal":
        return this.declaration();
      case "fn":
        return this.fnDeclaration();
      case "if":
        return this.ifStatement();
      case "while":
        return this.whileStatement();
      case "stop":
        return { kind: "Stop", ...this.positionFrom(this.advance()) };
      case "for":
        return this.forStatement();
      case "return":
        return this.returnStatement();
      case "else":
        throw this.errorAt(
          start,
          "This 'else' is not next to an 'if'.",
          "Write 'else' on the same line as the '}' that closes the 'if'.",
        );
      case "{":
        throw this.unexpected("an instruction");
      default:
        return this.assignmentOrExpression();
    }
  }

  // box age as number = 20
  private declaration(): Statement {
    const keyword = this.advance();
    const name = this.expect("Identifier", "a name").text;
    this.expect("as", "'as' and a type");
    const type = this.type();
    this.expect("=", "'='");
    const value = this.expression();
    const sealed = keyword.type === "seal";
    return { kind: "Declare", name, sealed, type, value, ...this.positionFrom(keyword) };
  }

  // fn double(value as number) as number { ... }
  private fnDeclaration(): Statement {
    const keyword = this.advance();
    const name = this.expect("Identifier", "a name").text;
    this.expect("(", "'('");
    const params = this.separatedUntil(")", () => this.param());
    const returns = this.take("as") ? this.type() : undefined;
    // El lugar se calcula antes del bloque para marcar solo el encabezado.
    const position = this.positionFrom(keyword);
    return { kind: "FnDeclare", name, params, returns, body: this.block(), ...position };
  }

  private param(): Param {
    const name = this.expect("Identifier", "a name");
    this.expect("as", "'as' and a type");
    return { name: name.text, type: this.type(), ...this.positionFrom(name) };
  }

  // if ... { ... } else if ... { ... } else { ... }
  private ifStatement(): Statement {
    const keyword = this.advance();
    const condition = this.expression();
    const then = this.block();
    let otherwise: Statement[] | undefined;
    if (this.take("else")) {
      otherwise = this.peek().type === "if" ? [this.ifStatement()] : this.block();
    }
    return { kind: "If", condition, then, otherwise, ...this.positionFrom(keyword) };
  }

  private whileStatement(): Statement {
    const keyword = this.advance();
    const condition = this.expression();
    const body = this.block();
    return { kind: "While", condition, body, ...this.positionFrom(keyword) };
  }

  // for x in list { ... } o for x in 1..3 { ... }
  private forStatement(): Statement {
    const keyword = this.advance();
    const name = this.expect("Identifier", "a name").text;
    this.expect("in", "'in'");
    const first = this.expression();
    if (this.take("..")) {
      const to = this.expression();
      const body = this.block();
      return { kind: "ForRange", name, from: first, to, body, ...this.positionFrom(keyword) };
    }
    const body = this.block();
    return { kind: "ForIn", name, iterable: first, body, ...this.positionFrom(keyword) };
  }

  private returnStatement(): Statement {
    const keyword = this.advance();
    const next = this.peek().type;
    const isEmpty = next === "Newline" || next === "}" || next === "EndOfFile";
    const value = isEmpty ? undefined : this.expression();
    return { kind: "Return", value, ...this.positionFrom(keyword) };
  }

  // Las dos empiezan igual: recién al encontrar un "=" se sabe cuál es.
  private assignmentOrExpression(): Statement {
    const start = this.peek();
    const expression = this.expression();
    const assign = this.take("=", "+=", "-=", "*=", "/=");
    if (!assign) return { kind: "ExpressionStatement", expression, ...this.positionFrom(start) };

    if (!isTarget(expression)) {
      throw this.errorAt(expression, "Only a box, or a place in a list or dict, can get a new value.");
    }
    // "+=" usa el operador "+", y "=" no usa ninguno.
    const operator =
      assign.type === "=" ? undefined : (assign.type.slice(0, 1) as ArithmeticOperator);
    const value = this.expression();
    return { kind: "Assign", target: expression, operator, value, ...this.positionFrom(start) };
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
    return this.or();
  }

  private or(): Expression {
    const start = this.peek();
    let left = this.and();
    while (this.take("or")) {
      const right = this.and();
      left = { kind: "Logical", operator: "or", left, right, ...this.positionFrom(start) };
    }
    return left;
  }

  private and(): Expression {
    const start = this.peek();
    let left = this.not();
    while (this.take("and")) {
      const right = this.not();
      left = { kind: "Logical", operator: "and", left, right, ...this.positionFrom(start) };
    }
    return left;
  }

  private not(): Expression {
    const not = this.take("not");
    if (!not) return this.equality();
    return { kind: "Unary", operator: "not", operand: this.not(), ...this.positionFrom(not) };
  }

  private equality(): Expression {
    const start = this.peek();
    const left = this.comparison();
    const operator = this.take("==", "!=");
    if (!operator) return left;
    const right = this.comparison();
    this.rejectChain("==", "!=");
    return { kind: "Binary", operator: operator.type, left, right, ...this.positionFrom(start) };
  }

  private comparison(): Expression {
    const start = this.peek();
    const left = this.additive();
    const operator = this.take("<", "<=", ">", ">=");
    if (!operator) return left;
    const right = this.additive();
    this.rejectChain("<", "<=", ">", ">=");
    return { kind: "Binary", operator: operator.type, left, right, ...this.positionFrom(start) };
  }

  // Avisa si después de una comparación viene otra, como en 1 < x < 5.
  private rejectChain(...operators: TokenType[]): void {
    const operator = this.take(...operators);
    if (!operator) return;
    throw this.errorAt(
      operator,
      "You can't write one comparison right after another.",
      "Use 'and' to join them, like 1 < x and x < 5.",
    );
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
    if (!minus) return this.postfix();
    return { kind: "Unary", operator: "-", operand: this.unary(), ...this.positionFrom(minus) };
  }

  // Un valor seguido de posiciones o claves: grades["Ana"], matrix[0][1]
  private postfix(): Expression {
    const start = this.peek();
    let target = this.primary();
    while (this.take("[")) {
      const index = this.expression();
      this.expect("]", "']'");
      target = { kind: "Index", target, index, ...this.positionFrom(start) };
    }
    return target;
  }

  // Lo más básico: un valor, un nombre, una llamada o algo entre paréntesis.
  private primary(): Expression {
    const number = this.take("Number");
    if (number) return { kind: "Literal", value: Number(number.text), ...this.positionFrom(number) };

    const string = this.take("String");
    if (string) return this.string(string);

    const bool = this.take("true", "false");
    if (bool) return { kind: "Literal", value: bool.type === "true", ...this.positionFrom(bool) };

    const name = this.take("Identifier");
    if (name) {
      if (this.take("(")) {
        const args = this.separatedUntil(")", () => this.expression());
        return { kind: "Call", name: name.text, args, ...this.positionFrom(name) };
      }
      return { kind: "Variable", name: name.text, ...this.positionFrom(name) };
    }

    if (this.take("(")) {
      const expression = this.expression();
      this.expect(")", "')'");
      return expression;
    }

    const bracket = this.take("[");
    if (bracket) {
      const items = this.separatedUntil("]", () => this.expression());
      return { kind: "ListLiteral", items, ...this.positionFrom(bracket) };
    }

    const brace = this.take("{");
    if (brace) return this.dict(brace);

    throw this.unexpected("a value");
  }

  // {"Ana": 9, "Luis": 4}. A diferencia de las listas, acá los saltos de línea
  // llegan del lexer y hay que saltearlos.
  private dict(brace: Token): Expression {
    const entries: { key: Expression; value: Expression }[] = [];
    this.take("Newline");
    if (!this.take("}")) {
      do {
        this.take("Newline");
        const key = this.string(this.expect("String", "a key between quotes"));
        this.expect(":", "':'");
        entries.push({ key, value: this.expression() });
      } while (this.take(","));
      this.take("Newline");
      this.expect("}", "'}'");
    }
    return { kind: "DictLiteral", entries, ...this.positionFrom(brace) };
  }

  // Lee elementos separados por comas, hasta el símbolo que los cierra.
  private separatedUntil<Item>(end: ")" | "]", readItem: () => Item): Item[] {
    if (this.take(end)) return [];
    const items = [readItem()];
    while (this.take(",")) items.push(readItem());
    this.expect(end, `'${end}'`);
    return items;
  }

  // --- Textos ---

  // Resuelve los escapes y las variables de un texto.
  private string(token: Token): Expression {
    const position = { line: token.line, column: token.column, length: token.text.length };
    const parts: (string | Expression)[] = [];
    const closingQuote = token.text.length - 1;
    let text = "";
    let index = 1;

    while (index < closingQuote) {
      const character = token.text[index];
      const place = { line: token.line, column: token.column + index, length: 1 };

      if (character === "\\") {
        text += this.escape(token.text[index + 1], place);
        index += 2;
      } else if (character === "{") {
        const end = token.text.indexOf("}", index);
        if (end === -1) {
          throw this.errorAt(
            place,
            "This '{' is missing its closing '}'.",
            "Write '\\{' if you want to show the brace.",
          );
        }
        if (text) parts.push(text);
        text = "";
        parts.push(this.interpolation(token.text.slice(index + 1, end), place));
        index = end + 1;
      } else if (character === "}") {
        throw this.errorAt(
          place,
          "This '}' has no '{' before it.",
          "Write '\\}' if you want to show the brace.",
        );
      } else {
        text += character;
        index++;
      }
    }

    if (parts.length === 0) return { kind: "Literal", value: text, ...position };
    if (text) parts.push(text);
    return { kind: "Interpolation", parts, ...position };
  }

  private escape(letter: string, place: Position): string {
    const character = escapes.get(letter);
    if (character === undefined) {
      throw this.errorAt(
        { ...place, length: 2 },
        `I don't know what '\\${letter}' means inside a text.`,
        "Write '\\\\' if you want to show a backslash.",
      );
    }
    return character;
  }

  // Lo que está entre llaves es código: pasa por su propio lexer y parser.
  private interpolation(source: string, brace: Position): Expression {
    const tokens = tokenize(source, brace.line, brace.column + 1);
    // Acá no se termina el programa, sino las llaves. Así lo muestran los errores.
    tokens[tokens.length - 1].text = "}";
    return new Parser(tokens).interpolated();
  }

  // --- Lectura de tokens ---

  // Mira el token actual sin avanzar.
  private peek(): Token {
    return this.tokens[this.current];
  }

  // Devuelve el token actual y avanza al siguiente.
  private advance(): Token {
    return this.tokens[this.current++];
  }

  // Si el token actual es de alguno de esos tipos, lo devuelve y avanza.
  private take<T extends TokenType>(...types: T[]): (Token & { type: T }) | undefined {
    if (!(types as TokenType[]).includes(this.peek().type)) return undefined;
    return this.advance() as Token & { type: T };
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
    const lineEnded = token.type === "Newline" || token.text === "";
    const found = lineEnded ? "the line ended" : `I found '${token.text}'`;
    return this.errorAt(token, `I expected ${expected} here, but ${found}.`);
  }

  private errorAt(place: Token | Position, message: string, tip?: string): SagoError {
    // EndOfFile no tiene texto, pero igual hay que marcar un lugar.
    const length = "text" in place ? Math.max(1, place.text.length) : place.length;
    const { line, column } = place;
    return new SagoError({ stage: "parser", message, line, column, length, tip });
  }
}

// Dice si una expresión puede ir a la izquierda de un "=": age o grades["Ana"].
function isTarget(node: Expression): node is Target {
  if (node.kind === "Index") return isTarget(node.target);
  return node.kind === "Variable";
}
