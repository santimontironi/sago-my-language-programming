import type { SagoError } from "./errors.js";
import { hasItem, isSealed, toText, withoutNoise, type Value } from "./values.js";

// Entrada y salida del programa. El intérprete la recibe de afuera para no
// depender de la consola: así se puede testear y usar en una página web.
export interface SagoIO {
  write(text: string): void;
  // Muestra el mensaje y espera una respuesta. Da undefined si ya no hay más.
  read(prompt: string): string | undefined;
}

// Lo que una función incluida puede usar además de sus valores.
interface Context {
  io: SagoIO;
  // Crea un error que marca la llamada.
  fail(message: string, tip?: string): SagoError;
}

// Función que ya viene con Sago: cuántos valores necesita y qué hace. El type
// checker ya revisó los tipos. Si no devuelve ningún valor, run da undefined.
interface Builtin {
  params: number;
  run(args: Value[], context: Context): Value | undefined;
}

type List = Value[];
type Dict = Map<string, Value>;

// Funciones incluidas, según el nombre con el que se llaman.
export const builtins = {
  say: {
    params: 1,
    run([value], { io }) {
      io.write(toText(value) + "\n");
      return undefined;
    },
  },
  ask: {
    params: 1,
    run([message], { io, fail }) {
      const answer = io.read(message as string);
      if (answer === undefined) throw fail("I was waiting for an answer, but there is nothing to read.");
      return answer;
    },
  },
  number: {
    params: 1,
    run([value], { fail }) {
      const text = value as string;
      if (!/^\s*-?\d+(\.\d+)?\s*$/.test(text)) {
        throw fail(`I can't turn ${JSON.stringify(text)} into a number.`);
      }
      return Number(text);
    },
  },
  string: {
    params: 1,
    run: ([value]) => toText(value),
  },
  len: {
    params: 1,
    run([value]) {
      if (value instanceof Map) return value.size;
      // Al separar el texto con [...], un emoji cuenta como un solo carácter.
      return [...(value as string | List)].length;
    },
  },
  has: {
    params: 2,
    run: ([dict, key]) => (dict as Dict).has(key as string),
  },
  add: {
    params: 2,
    run([target, value], { fail }) {
      const list = target as List;
      if (isSealed(list)) throw fail(sealedMessage(list));
      list.push(value);
      return undefined;
    },
  },
  remove: {
    params: 2,
    run([target, keyValue], { fail }) {
      const container = target as List | Dict;
      const key = withoutNoise(keyValue);
      if (isSealed(container)) throw fail(sealedMessage(container));
      if (!hasItem(container, key)) throw fail(...missingItem(container, key));
      if (container instanceof Map) container.delete(key as string);
      else container.splice(key as number, 1);
      return undefined;
    },
  },
  random: {
    params: 2,
    run(limits, { fail }) {
      const [from, to] = limits.map(withoutNoise) as number[];
      for (const limit of [from, to]) {
        if (!Number.isInteger(limit)) {
          throw fail(`'random' needs whole numbers, but this value is ${toText(limit)}.`);
        }
      }
      if (from > to) {
        throw fail("'random' needs the smaller number first.", `Write random(${to}, ${from}).`);
      }
      return from + Math.floor(Math.random() * (to - from + 1));
    },
  },
  round: {
    params: 1,
    run([value]) {
      const number = withoutNoise(value) as number;
      // Math.round lleva -2.5 a -2. Así, 2.5 da 3 y -2.5 da -3.
      return Math.sign(number) * Math.round(Math.abs(number));
    },
  },
  upper: {
    params: 1,
    run: ([text]) => (text as string).toUpperCase(),
  },
  lower: {
    params: 1,
    run: ([text]) => (text as string).toLowerCase(),
  },
} satisfies Record<string, Builtin>;

export type BuiltinName = keyof typeof builtins;

export function isBuiltin(name: string): name is BuiltinName {
  return Object.hasOwn(builtins, name);
}

// Mensaje para cuando se intenta modificar una lista o un diccionario sellado.
export function sealedMessage(container: List | Dict): string {
  const kind = container instanceof Map ? "dict" : "list";
  return `This ${kind} is sealed, so its content can't change.`;
}

// Mensaje y Tip para una posición o una clave que no existe.
export function missingItem(container: List | Dict, key: Value): [message: string, tip?: string] {
  if (container instanceof Map) {
    return [
      `This dict has no key called ${JSON.stringify(key)}.`,
      "Use has(...) to check if a key exists.",
    ];
  }
  const count = container.length;
  const items = `${count} item${count === 1 ? "" : "s"}`;
  return [
    `This list has ${items}, so position ${toText(key)} doesn't exist.`,
    count > 0 ? `Positions start at 0, so the last one is ${count - 1}.` : undefined,
  ];
}
