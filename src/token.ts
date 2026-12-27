// Palabras reservadas del lenguaje: no se pueden usar como nombres.
export const keywords = [
  "box", "seal", "as", "of", "fn", "return", "if", "else", "while",
  "stop", "for", "in", "and", "or", "not", "true", "false",
] as const;

// Operadores y signos que reconoce el lexer.
// Los de dos caracteres van primero para que "==" no se lea como dos "=".
export const symbols = [
  "+=", "-=", "*=", "/=", "==", "!=", "<=", ">=", "..",
  "+", "-", "*", "/", "%", "=", "<", ">",
  "(", ")", "{", "}", "[", "]", ",", ":",
] as const;

// Todos los tipos de token posibles. Las palabras clave y los símbolos usan su
// propio texto como tipo: el token de "box" es de tipo "box".
export type TokenType =
  | "Number"
  | "String"
  | "Identifier" // Nombre de variable, función o tipo definido por la persona.
  | (typeof keywords)[number] // Palabra reservada
  | (typeof symbols)[number] // Símbolo
  | "Newline" // Salto de línea
  | "EndOfFile"; // Fin de la linea

// Unidad mínima del código: qué es, cómo está escrita y dónde empieza.
// Línea y columna empiezan en 1.
export interface Token {
  type: TokenType;
  text: string;
  line: number;
  column: number;
}
