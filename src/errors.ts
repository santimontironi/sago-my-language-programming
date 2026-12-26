// Etapa de Sago que detectó el error.
export type ErrorStage = "lexer" | "parser" | "types" | "runtime";

// Datos que hay que pasar para crear un SagoError.
interface ErrorDetails {
  stage: ErrorStage;
  message: string;
  line: number;
  column: number;
  length: number;
  tip?: string; // Tip opcional para ayudar a la persona a arreglar el error.
}

// Error en un programa de Sago. Lo usan todas las etapas y, a diferencia de un
// Error común, sabe en qué parte del código está el problema. Error es una clase nativa de js que tiene como propiedades name y message. SagoError agrega stage, line, column, length y tip.
export class SagoError extends Error {
  readonly stage: ErrorStage;
  readonly line: number;
  readonly column: number;
  readonly length: number;
  readonly tip?: string;

  constructor(details: ErrorDetails) {
    super(details.message);
    this.name = "SagoError";
    this.stage = details.stage;
    this.line = details.line;
    this.column = details.column;
    this.length = details.length;
    this.tip = details.tip;
  }
}

// Arma el texto que ve la persona: línea de código, marca ^, causa y Tip.
// Recibe el programa completo (source) para poder mostrar la línea que falló.
export function formatError(error: SagoError, source: string): string {

  // Obtiene la línea de código que falló y calcula el padding para la marca ^.
  const codeLine = source.split(/\r?\n/)[error.line - 1];

  // Los tabs se conservan para que la marca quede alineada con el código.
  const padding = codeLine.slice(0, error.column - 1).replace(/[^\t]/g, " ");

  // Arma el mensaje de error con la línea de código, la marca ^ y el mensaje.
  const lines = [
    codeLine,
    padding + "^".repeat(error.length),
    `Error on line ${error.line}: ${error.message}`,
  ];

  // Agrega el Tip si existe.
  if (error.tip) lines.push(`Tip: ${error.tip}`);

  return lines.join("\n");
}
