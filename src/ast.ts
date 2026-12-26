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

// Operadores que combinan dos valores.
export type BinaryOperator = "+" | "-" | "*" | "/" | "%";

// Partes del programa que dan un valor, como 20, age o 2 + 3.
export type Expression = Position &
  (
    | { kind: "Literal"; value: number | boolean }
    | { kind: "Variable"; name: string }
    | { kind: "Unary"; operator: "-"; operand: Expression }
    | { kind: "Binary"; operator: BinaryOperator; left: Expression; right: Expression }
    | { kind: "Call"; name: string; args: Expression[] }
  );

// Partes del programa que hacen algo, como crear una caja.
export type Statement = Position &
  (
    | { kind: "Declare"; name: string; sealed: boolean; type?: TypeNode; value: Expression }
    | { kind: "ExpressionStatement"; expression: Expression }
  );
