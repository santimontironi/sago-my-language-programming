# Sago: especificación técnica v0.1

Los puntos marcados con **[P]** son propuestas que todavía hay que confirmar. Están reunidos en la sección 13.

## 1. Tecnologías

| Área | Elección |
|---|---|
| Lenguaje | TypeScript en modo `strict` |
| Ejecución | Node.js, versión LTS |
| Dependencias en producción | Ninguna. El lexer y el parser se escriben a mano |
| Tests | Vitest |
| Compilación | `tsc` |
| Distribución v0.1 | npm: `npm install -g sago` |
| Distribución posterior | Ejecutable con `bun build --compile` y script de instalación |

El proyecto no usa base de datos. Sus modelos son los tokens, el AST y los valores en ejecución (secciones 4, 6 y 7).

## 2. Arquitectura

```
texto → Lexer → tokens → Parser → AST → Type checker → Intérprete → resultado
```

```
sago/
├── src/
│   ├── token.ts         tipos de token y palabras clave
│   ├── lexer.ts         texto → tokens
│   ├── ast.ts           nodos del árbol
│   ├── parser.ts        tokens → AST
│   ├── checker.ts       verifica los tipos del AST
│   ├── values.ts        valores en ejecución
│   ├── environment.ts   variables y scopes
│   ├── interpreter.ts   ejecuta el AST
│   ├── builtins.ts      say, ask, number, etc.
│   ├── errors.ts        SagoError y su formato
│   └── cli/
│       ├── main.ts      comando sago
│       └── repl.ts      consola interactiva
├── tests/
└── examples/            programas .sago
```

**Regla de dependencias:** todo lo que está fuera de `cli/` no usa Node directamente. La entrada y la salida se reciben por una interfaz, para poder testear sin consola y reutilizar el núcleo en un playground web:

```ts
interface SagoIO {
  write(text: string): void;
  read(prompt: string): string;
}
```

## 3. Ejemplo de referencia

```
seal PASSING as number = 6
box grades as dict of number = {"Ana": 9, "Luis": 4}

fn passed(grade as number) as bool {
  return grade >= PASSING
}

for name in grades {
  if passed(grades[name]) {
    say("{name} passed")
  } else {
    say("{name} needs more practice")
  }
}
```

Salida:

```
Ana passed
Luis needs more practice
```

## 4. Léxico

### Tokens

| Grupo | Tokens |
|---|---|
| Valores y nombres | `Number` `String` `Identifier` |
| Palabras clave | `box` `seal` `as` `of` `fn` `return` `if` `else` `while` `for` `in` `and` `or` `not` `true` `false` |
| Aritmética | `+` `-` `*` `/` `%` |
| Asignación | `=` `+=` `-=` `*=` `/=` |
| Comparación | `==` `!=` `<` `<=` `>` `>=` |
| Rango | `..` |
| Símbolos | `(` `)` `{` `}` `[` `]` `,` `:` |
| Estructura | `Newline` `EndOfFile` |

Cada token guarda `type`, `text`, `line` y `column`. Línea y columna empiezan en 1.

### Reglas

- **Nombres:** letras sin tilde, números y `_`. No pueden empezar con un número. Distinguen mayúsculas de minúsculas.
- **Números:** enteros o decimales, como `20` o `3.5`. Un punto forma parte del número solo si lo sigue un dígito, para que `1..3` se lea como rango.
- **Textos:** entre comillas dobles y en una sola línea. Escapes: `\n` `\t` `\"` `\\` `\{` `\}`. El lexer guarda el texto tal como está escrito, con sus comillas. El parser resuelve los escapes y las variables.
- **Comentarios:** `//` hasta el final de la línea.
- **Saltos de línea:** terminan una instrucción. Varios seguidos cuentan como uno. Dentro de `( )` y `[ ]` se ignoran en el lexer. Dentro de un diccionario los ignora el parser, porque el lexer no distingue sus llaves de las de un bloque.
- `say`, `ask`, `number`, `string`, `bool`, `list` y `dict` **no** son palabras clave: el lexer los lee como `Identifier`.

## 5. Gramática

Notación: `*` cero o más, `+` uno o más, `?` opcional, `|` alternativa. `NL` es `Newline`.

```
program     = NL* (statement (NL+ statement)* NL*)? EOF
statement   = boxDecl | sealDecl | fnDecl | ifStmt | whileStmt
            | forStmt | returnStmt | assignment | expression

boxDecl     = "box" IDENT ("as" type)? "=" expression
sealDecl    = "seal" IDENT ("as" type)? "=" expression
fnDecl      = "fn" IDENT "(" params? ")" ("as" type)? block
params      = param ("," param)*
param       = IDENT "as" type
type        = "number" | "string" | "bool"
            | "list" "of" type | "dict" "of" type

block       = "{" NL* (statement (NL+ statement)* NL*)? "}"
ifStmt      = "if" expression block ("else" (ifStmt | block))?
whileStmt   = "while" expression block
forStmt     = "for" IDENT "in" iterable block
iterable    = expression (".." expression)?
returnStmt  = "return" expression?

assignment  = target ("=" | "+=" | "-=" | "*=" | "/=") expression
target      = IDENT ("[" expression "]")*

expression  = or
or          = and ("or" and)*
and         = not ("and" not)*
not         = "not" not | equality
equality    = comparison (("==" | "!=") comparison)?
comparison  = additive (("<" | "<=" | ">" | ">=") additive)?
additive    = multiply (("+" | "-") multiply)*
multiply    = unary (("*" | "/" | "%") unary)*
unary       = "-" unary | postfix
postfix     = primary ("[" expression "]")*
args        = expression ("," expression)*
primary     = NUMBER | STRING | "true" | "false" | IDENT | call
            | "(" expression ")" | listLit | dictLit
call        = IDENT "(" args? ")"
listLit     = "[" args? "]"
dictLit     = "{" NL* (entry ("," NL* entry)* NL*)? "}"
entry       = STRING ":" expression
```

Aclaraciones:

- `else` va en la misma línea que la `}` anterior.
- Una instrucción no puede empezar con `{`.
- Las comparaciones no se encadenan: `1 < x < 5` es un error que sugiere usar `and`.
- La asignación es una instrucción, no una expresión.
- Los rangos solo se usan dentro de `for`.

## 6. AST

Uniones discriminadas por `kind`. Todos los nodos guardan `line`, `column` y `length`, para que los errores marquen el lugar exacto.

```ts
type TypeNode =
  | { kind: "Simple"; name: "number" | "string" | "bool" }
  | { kind: "List"; of: TypeNode }
  | { kind: "Dict"; of: TypeNode };
```

| Instrucciones | Expresiones |
|---|---|
| `Declare` (box o seal) | `Literal` |
| `FnDeclare` | `Interpolation` |
| `Assign` | `Variable` |
| `If` | `Unary` |
| `While` | `Binary` |
| `ForIn` (lista o diccionario) | `Logical` (and, or) |
| `ForRange` | `Call` |
| `Return` | `Index` |
| `ExpressionStatement` | `ListLiteral`, `DictLiteral` |

## 7. Tipos y valores

| Tipo | Valor en ejecución | Notas |
|---|---|---|
| `number` | `number` de JS | Un solo tipo para enteros y decimales |
| `string` | `string` | |
| `bool` | `boolean` | |
| `list of T` | `Array` | Posiciones desde 0 |
| `dict of T` | `Map<string, Value>` | Claves siempre texto. Conserva el orden de carga |

Las funciones no son valores: solo se declaran y se llaman.

### Verificación de tipos

El parser valida que el tipo esté bien escrito y lo guarda en el AST. Después, el type checker recorre todo el AST **antes de ejecutar**. Si encuentra un error, el programa no se ejecuta.

- **Variables:** el valor tiene que coincidir con el tipo declarado. Si no se declara, se deduce del valor inicial. El tipo no cambia al reasignar.
- **Listas y diccionarios:** todos sus valores son del mismo tipo. Uno vacío necesita que el tipo esté declarado: `box names as list of string = []`.
- **Funciones:** se verifican la cantidad y el tipo de los argumentos. Con `as`, cada `return` tiene que devolver ese tipo y todos los caminos tienen que terminar en un `return`. Sin `as`, la función no devuelve ningún valor.
- **Operadores, condiciones y `for`:** se verifican según las reglas de la sección 8.
- **Funciones incluidas:** el type checker conoce sus tipos. Las que aceptan más de uno, como `len` o `add`, se tratan como casos especiales, porque Sago no tiene genéricos propios.

Lo que depende del valor, y no del tipo, se sigue detectando al ejecutar: posiciones y claves inexistentes, división por cero, rangos con decimales y textos que `number` no puede convertir.

`as` declara un tipo. Nunca convierte un valor.

## 8. Reglas de ejecución

### Variables

- Toda variable se crea con un valor.
- `box` se puede reasignar. `seal` no.
- Cada bloque `{ }` crea un scope. Un bloque interno puede reutilizar un nombre de afuera, pero no se puede declarar dos veces en el mismo scope.
- Asignar a un nombre que no existe es un error.
- Las listas y los diccionarios se comparten por referencia.
- `seal` impide reasignar el nombre, pero no congela el contenido de una lista o un diccionario. **[P]**

### Operadores

- `+` suma dos números o une dos textos. Cualquier otra mezcla es un error que sugiere usar `"{variable}"` o `number(...)`.
- `-` `*` `/` `%` y `<` `<=` `>` `>=` aceptan solo números.
- `7 / 2` da `3.5`. Dividir por cero, con `/` o `%`, es un error.
- `==` y `!=` comparan dos números, dos textos o dos `bool`. Comparar tipos distintos, listas o diccionarios es un error. **[P]**
- `and`, `or` y `not` aceptan solo `bool`. `and` y `or` no evalúan el lado derecho si no hace falta.

### Condiciones y bucles

- La condición de `if` y `while` tiene que ser `bool`.
- `for x in 1..3` incluye los dos extremos, que deben ser enteros. Si el inicio es mayor que el final, no se ejecuta ninguna vuelta.
- `for` sobre una lista da sus valores. Sobre un diccionario, sus claves.
- La variable del `for` es nueva en cada vuelta.

### Listas y diccionarios

- Leer o asignar una posición que no existe en una lista es un error. No hay posiciones negativas.
- Leer una clave que no existe en un diccionario es un error que sugiere usar `has`. Asignarla la crea.

### Funciones

- Solo se declaran y se llaman. No se pueden guardar en una variable, pasar como argumento, devolver ni reasignar. Usar su nombre sin `( )` es un error.
- Se tienen que declarar antes de la línea que las ejecuta.
- Pueden usar las variables del lugar donde se declararon.
- La cantidad de argumentos tiene que coincidir con la de parámetros.
- Los parámetros se comportan como `box`.
- Una función sin `return` no devuelve ningún valor. Usar su resultado es un error.
- `return` fuera de una función es un error.
- Límite de 1000 llamadas anidadas, para mostrar un error claro en lugar de cortar el intérprete. **[P]**

### Texto con variables

- `"Hello {name}"` acepta cualquier expresión que no contenga comillas dobles ni llaves.
- El valor se convierte a texto igual que con `say`.

## 9. Funciones incluidas

| Función | Qué hace |
|---|---|
| `say(value)` | Muestra un valor y salta de línea |
| `ask(message)` | Muestra un mensaje y devuelve lo escrito, siempre como `string` |
| `number(value)` | Convierte texto a número. Si no se puede, da error |
| `string(value)` | Convierte cualquier valor a texto **[P]** |
| `len(value)` | Cantidad de elementos de una lista o diccionario, o de caracteres de un texto |
| `has(dict, key)` | Dice si la clave existe |
| `add(list, value)` | Agrega un valor al final de la lista **[P]** |
| `remove(target, key)` | Quita una posición de una lista o una clave de un diccionario **[P]** |

## 10. Errores

Los mensajes están en inglés. El programa se detiene en el primer error.

```
PASSING = 4
^^^^^^^
Error on line 15: 'PASSING' is sealed, so its value can't change.
Tip: use 'box' instead of 'seal' if it needs to change.
```

Todo error tiene cuatro partes: la línea de código, la marca `^`, la causa y, cuando corresponde, un `Tip`.

```ts
class SagoError extends Error {
  stage: "lexer" | "parser" | "types" | "runtime";
  line: number;
  column: number;
  length: number;
  tip?: string;
}
```

| Caso | Mensaje |
|---|---|
| Texto sin cerrar | `This text is missing its closing quote.` |
| Carácter desconocido | `I don't know what '@' means here.` Si es una letra, como `ñ`, Tip: `Names can only use letters without accents, numbers and _.` |
| Código en un orden inválido | `I expected a name here, but I found '='.` Si no hay nada más en la línea: `I expected a value here, but the line ended.` |
| Tipo desconocido | `I don't know the type 'numer'.` Tip: `The types are number, string, bool, list of ... and dict of ...` |
| Variable inexistente | `I can't find anything called 'nmae'.` Tip: `Did you mean 'name'?` |
| Reasignar un `seal` | `'PASSING' is sealed, so its value can't change.` |
| Valor que no coincide con el tipo | `'age' is a number, but this value is a string.` |
| Mezclar tipos | `You can't add a string and a number.` |
| Operador que necesita números | `'*' only works with numbers, but this value is a bool.` |
| Declarar dos veces el mismo nombre | `'age' already exists.` Tip: `Write age = ... to change its value, or choose another name.` Si es un `seal`, Tip: `Choose another name.` |
| Condición que no es `bool` | `This condition is a number, but it must be true or false.` |
| Posición inexistente | `This list has 3 items, so position 5 doesn't exist.` |
| Clave inexistente | `This dict has no key called "Ana".` |
| Argumentos de más o de menos | `'passed' needs 1 value, but you gave it 2.` |
| Función usada sin llamarla | `'passed' is a function, so it needs to be called.` Tip: `Write passed(...) to call it.` |
| Usar el resultado de una función que no devuelve nada | `'say' doesn't give back a value.` |
| Llamar a algo que no es una función | `'age' is not a function, so it can't be called.` |
| División por cero | `You can't divide by zero.` |

Los errores de tipos y de nombres (variable inexistente, nombre repetido, valor que no coincide, mezcla de tipos, operador que necesita números, condición que no es `bool`, cantidad de argumentos y función mal usada) usan `stage: "types"` y aparecen antes de ejecutar.

Nunca se muestra un error interno de JavaScript a quien usa Sago.

## 11. Línea de comandos

| Comando | Qué hace |
|---|---|
| `sago` | Abre la consola interactiva |
| `sago program.sago` | Ejecuta un archivo |
| `sago --version` | Muestra la versión |
| `sago --help` | Muestra la ayuda |

- **Códigos de salida:** `0` correcto, `1` error en el programa, `2` comando mal usado o archivo inexistente.
- **Archivo inexistente:** `I can't find the file 'program.sago'.`
- **Consola interactiva:** conserva las variables y sus tipos entre líneas, verifica los tipos de cada entrada antes de ejecutarla, muestra el valor de las expresiones, permite escribir bloques de varias líneas y sigue funcionando después de un error. Se cierra con `Ctrl + C`.

**Lectura de la consola:** `ask` lee de forma síncrona. Con teclado, un hilo aparte lee la consola y el programa espera, porque `readSync` rompe las tildes en Windows. Si la entrada no es una consola, se usa `readSync`. La consola interactiva usa el mismo lector. Falta probar `Ctrl + C` y la consola interactiva.

## 12. Tests

- **Lexer:** cada tipo de token, posiciones y casos límite, como `1..3`, `1.5` y textos sin cerrar.
- **Parser:** un test por cada regla de la gramática y la precedencia de operadores (`2 + 3 * 4` da `14`).
- **Type checker:** un caso válido y uno inválido por cada regla de la sección 7, y que un programa con un error de tipos no ejecute nada.
- **Intérprete:** scopes, acceso a variables de afuera, recursión y cada función incluida.
- **Errores:** mensaje, línea y columna de cada caso de la sección 10.
- **Completos:** cada archivo de `examples/` se ejecuta y se compara con su salida esperada.

## 13. Decisiones por confirmar

1. **`seal` con listas:** ¿solo impide reasignar el nombre, o también modificar el contenido? La propuesta es solo el nombre, que es más simple.
2. **Comparar listas y diccionarios con `==`:** la propuesta es dejarlo afuera de la v0.1.
3. **Funciones incluidas nuevas:** `string`, `add` y `remove`.
4. **Límite de 1000 llamadas anidadas.**
