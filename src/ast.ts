// Lugar del programa que ocupa un nodo. Lo usan los errores para marcarlo.
export interface Position {
  line: number;
  column: number;
  length: number;
}

// Tipo escrito después de "as". List y Dict guardan adentro el tipo de sus valores.
export type TypeNode =
  | { kind: "Simple"; name: "number" | "string" | "bool" }
  | { kind: "List"; of: TypeNode }
  | { kind: "Dict"; of: TypeNode };

// Operadores que calculan un valor nuevo a partir de otros dos.
export type ArithmeticOperator = "+" | "-" | "*" | "/" | "%";

// Operadores que comparan dos valores y dan true o false.
export type ComparisonOperator = "==" | "!=" | "<" | "<=" | ">" | ">=";

// Partes del programa que dan un valor, como 20, age o 2 + 3.
export type Expression = Position &
  (
    | { kind: "Literal"; value: number | string | boolean }
    // Texto con variables: "Hello {name}" son dos partes, "Hello " y name.
    | { kind: "Interpolation"; parts: (string | Expression)[] }
    | { kind: "Variable"; name: string }
    | { kind: "Unary"; operator: "-" | "not"; operand: Expression }
    | {
        kind: "Binary";
        operator: ArithmeticOperator | ComparisonOperator;
        left: Expression;
        right: Expression;
      }
    // Va aparte de Binary porque a veces no hace falta resolver el lado derecho.
    | { kind: "Logical"; operator: "and" | "or"; left: Expression; right: Expression }
    | { kind: "Call"; name: string; args: Expression[] }
    | { kind: "Index"; target: Expression; index: Expression }
    | { kind: "ListLiteral"; items: Expression[] }
    | { kind: "DictLiteral"; entries: { key: Expression; value: Expression }[] }
  );

// Dato que recibe una función, con su tipo.
export type Param = Position & { name: string; type: TypeNode };

// Partes del programa que hacen algo, como crear una caja.
export type Statement = Position &
  (
    | { kind: "Declare"; name: string; sealed: boolean; type: TypeNode; value: Expression }
    | { kind: "FnDeclare"; name: string; params: Param[]; returns?: TypeNode; body: Statement[] }
    // operator está solo en las asignaciones que calculan, como age += 1.
    | { kind: "Assign"; target: Target; operator?: ArithmeticOperator; value: Expression }
    | { kind: "If"; condition: Expression; then: Statement[]; otherwise?: Statement[] }
    | { kind: "While"; condition: Expression; body: Statement[] }
    | { kind: "Stop" }
    | { kind: "ForIn"; name: string; iterable: Expression; body: Statement[] }
    | { kind: "ForRange"; name: string; from: Expression; to: Expression; body: Statement[] }
    | { kind: "Return"; value?: Expression }
    | { kind: "ExpressionStatement"; expression: Expression }
  );

// Una clase puntual de nodo. Por ejemplo, ExpressionOf<"Call"> es solo la llamada.
export type ExpressionOf<Kind> = Extract<Expression, { kind: Kind }>;
export type StatementOf<Kind> = Extract<Statement, { kind: Kind }>;

// Lo que puede recibir un valor nuevo: una caja o un lugar de una lista o diccionario.
export type Target = ExpressionOf<"Variable" | "Index">;
