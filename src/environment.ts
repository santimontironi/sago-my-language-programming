import type { Statement } from "./ast.js";
import type { Value } from "./values.js";

// Función declarada en un programa. closure son las variables que podía ver en
// el lugar donde se declaró.
export interface SagoFunction {
  params: string[];
  body: Statement[];
  closure: Environment;
}

// Una variable o función, conectada con la que se creó antes. Juntas forman una
// cadena: para encontrar un nombre se la recorre hacia atrás, y al terminar un
// bloque se vuelve al punto de la cadena donde había empezado.
export class Environment {
  constructor(
    readonly name: string,
    // Una función no tiene valor hasta que se ejecuta la línea que la declara.
    public value: Value | SagoFunction | undefined,
    private readonly previous: Environment | undefined,
  ) {}

  // Busca un nombre desde esta variable hacia atrás.
  find(name: string): Environment | undefined {
    let current: Environment | undefined = this;
    while (current && current.name !== name) current = current.previous;
    return current;
  }
}
