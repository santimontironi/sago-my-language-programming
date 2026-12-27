# Sago: especificación técnica v0.1

Los puntos marcados con **[P]** son propuestas que todavía hay que confirmar. Hoy no queda ninguno.

## 1. Tecnologías

| Área | Elección |
|---|---|
| Lenguaje | TypeScript en modo `strict` |
| Ejecución | Node.js, versión LTS |
| Dependencias en producción | Ninguna. El lexer y el parser se escriben a mano |
| Tests | Vitest |
| Compilación | `tsc` |
| Distribución v0.1 | npm: `npm install -g sago-lang`. El comando es `sago`; npm rechaza ese nombre para el paquete porque se parece a `s-ago` |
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
│       ├── console.ts   conecta say, ask y los errores con la consola
│       ├── input.ts     lee lo que se escribe
│       ├── keyboard.ts  hilo que lee el teclado
│       └── repl.ts      consola interactiva
├── tests/
├── examples/            programas .sago
└── vscode/              extensión de VS Code: colores, errores mientras se escribe y snippets
```

**Regla de dependencias:** todo lo que está fuera de `cli/` no usa Node directamente. La entrada y la salida se reciben por una interfaz, para poder testear sin consola y reutilizar el núcleo en un playground web:

```ts
interface SagoIO {
  write(text: string): void;
  read(prompt: string): string | undefined;  // undefined: no hay más entrada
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
| Palabras clave | `box` `seal` `as` `of` `fn` `return` `if` `else` `while` `stop` `for` `in` `and` `or` `not` `true` `false` |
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
            | stopStmt | forStmt | returnStmt | assignment | expression

boxDecl     = "box" IDENT "as" type "=" expression
sealDecl    = "seal" IDENT "as" type "=" expression
fnDecl      = "fn" IDENT "(" params? ")" ("as" type)? block
params      = param ("," param)*
param       = IDENT "as" type
type        = "number" | "string" | "bool"
            | "list" "of" type | "dict" "of" type

block       = "{" NL* (statement (NL+ statement)* NL*)? "}"
ifStmt      = "if" expression block ("else" (ifStmt | block))?
whileStmt   = "while" expression block
stopStmt    = "stop"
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
| `If` | `Unary` (`-` y `not`) |
| `While` | `Binary` |
| `ForIn` (lista o diccionario) | `Logical` (and, or) |
| `ForRange` | `Call` |
| `Return` | `Index` |
| `Stop` | `ListLiteral`, `DictLiteral` |
| `ExpressionStatement` | |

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

- **Variables:** el tipo es obligatorio en `box` y `seal`, y el valor tiene que coincidir con él. El tipo no cambia al reasignar. La variable de un `for` no lo lleva: toma el de lo que recorre.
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
- `seal` no se puede cambiar de ninguna forma: ni reasignar el nombre, ni modificar el contenido de una lista o un diccionario.
- Al declararlo, un `seal` guarda su propia copia. Así, la caja de donde salió el valor se puede seguir modificando sin afectarlo.
- El contenido sigue sellado aunque se use con otro nombre, como un parámetro. Si el nombre es el del `seal`, el error aparece antes de ejecutar. Si es otro, al ejecutar.

### Operadores

- `+` suma dos números o une dos textos. Cualquier otra mezcla es un error que sugiere usar `"{variable}"` o `number(...)`.
- `-` `*` `/` `%` y `<` `<=` `>` `>=` aceptan solo números.
- Los decimales se muestran con 15 cifras como máximo, para que `0.1 + 0.2` dé `0.3` y no `0.30000000000000004`. Las comparaciones, los rangos y las posiciones usan ese mismo valor: si dos números se ven iguales, son iguales. Las cuentas usan el valor completo.
- `7 / 2` da `3.5`. Dividir por cero, con `/` o `%`, es un error.
- `==` y `!=` comparan dos números, dos textos o dos `bool`. Comparar tipos distintos, listas o diccionarios es un error.
- `and`, `or` y `not` aceptan solo `bool`. `and` y `or` no evalúan el lado derecho si no hace falta.

### Condiciones y bucles

- La condición de `if` y `while` tiene que ser `bool`.
- `stop` termina el `while` más cercano, y el programa sigue después de su `}`. No funciona fuera de un `while` ni para cortar un `for`.
- `for x in 1..3` incluye los dos extremos, que deben ser enteros. Si el inicio es mayor que el final, no se ejecuta ninguna vuelta.
- `for` sobre una lista da sus valores. Sobre un diccionario, sus claves.
- La variable del `for` es nueva en cada vuelta.
- `for` recorre los valores que había al empezar, aunque adentro se agreguen o quiten.

### Listas y diccionarios

- Leer o asignar una posición que no existe en una lista es un error. No hay posiciones negativas.
- Leer una clave que no existe en un diccionario es un error que sugiere usar `has`. Asignarla la crea.

### Funciones

- Solo se declaran y se llaman. No se pueden guardar en una variable, pasar como argumento, devolver ni reasignar. Usar su nombre sin `( )` es un error.
- Se tienen que declarar antes de la línea que las ejecuta. Una función puede llamar a otra que está más abajo, si al ejecutarse ya está declarada.
- Pueden usar las variables del lugar donde se declararon.
- La cantidad de argumentos tiene que coincidir con la de parámetros.
- Los parámetros se comportan como `box`.
- Una función sin `return` no devuelve ningún valor. Usar su resultado es un error.
- `return` fuera de una función es un error.
- Límite de 1000 llamadas anidadas, para mostrar un error claro en lugar de cortar el intérprete. El comando inicia Node con `--stack-size=3900` para que entren.

### Texto con variables

- `"Hello {name}"` acepta cualquier expresión que no contenga comillas dobles ni llaves.
- El valor se convierte a texto igual que con `say`.
- Las listas y los diccionarios se muestran como se escriben: `[1, 2]`, `{"Ana": 9}`. Los textos que tienen adentro llevan comillas.

## 9. Funciones incluidas

| Función | Qué hace |
|---|---|
| `say(value)` | Muestra un valor y salta de línea |
| `ask(message)` | Muestra un mensaje y devuelve lo escrito, siempre como `string` |
| `number(value)` | Convierte texto a número. Si no se puede, da error |
| `string(value)` | Convierte cualquier valor a texto |
| `len(value)` | Cantidad de elementos de una lista o diccionario, o de caracteres de un texto |
| `has(dict, key)` | Dice si la clave existe |
| `add(list, value)` | Agrega un valor al final de la lista |
| `remove(target, key)` | Quita una posición de una lista o una clave de un diccionario |
| `random(from, to)` | Da un número entero al azar entre los dos, incluidos los extremos |
| `round(value)` | Redondea al entero más cercano. `2.5` da `3` y `-2.5` da `-3` |
| `upper(value)` | Pasa un texto a mayúsculas |
| `lower(value)` | Pasa un texto a minúsculas |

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
| `box`, `seal` o parámetro sin tipo | `I expected 'as' and a type here, but I found '='.` |
| Tipo desconocido | `I don't know the type 'numer'.` Tip: `The types are number, string, bool, list of ... and dict of ...` |
| Variable inexistente | `I can't find anything called 'nmae'.` Tip: `Did you mean 'name'?` |
| Reasignar un `seal` | `'PASSING' is sealed, so its value can't change.` |
| Valor que no coincide con el tipo | `'age' is a number, but this value is a string.` |
| Mezclar tipos | `You can't add a string and a number.` |
| Operador que necesita números | `'*' only works with numbers, but this value is a bool.` |
| Declarar dos veces el mismo nombre | `'age' already exists.` Tip: `Write age = ... to change its value, or choose another name.` Si es un `seal`, Tip: `Choose another name.` |
| Condición que no es `bool` | `This condition is a number, but it must be true or false.` |
| Posición inexistente | `This list has 3 items, so position 5 doesn't exist.` Tip: `Positions start at 0, so the last one is 2.` |
| Clave inexistente | `This dict has no key called "Ana".` Tip: `Use has(...) to check if a key exists.` |
| Argumentos de más o de menos | `'passed' needs 1 value, but you gave it 2.` |
| Función usada sin llamarla | `'passed' is a function, so it needs to be called.` Tip: `Write passed(...) to call it.` |
| Usar el resultado de una función que no devuelve nada | `'say' doesn't give back a value.` |
| Llamar a algo que no es una función | `'age' is not a function, so it can't be called.` |
| División por cero | `You can't divide by zero.` |

Mensajes para casos menos frecuentes:

| Etapa | Caso | Mensaje |
|---|---|---|
| Parser | Escape desconocido | `I don't know what '\q' means inside a text.` Tip: `Write '\\' if you want to show a backslash.` |
| Parser | Llave sin cerrar en un texto | `This '{' is missing its closing '}'.` Tip: `Write '\{' if you want to show the brace.` |
| Parser | Llave de más en un texto | `This '}' has no '{' before it.` Tip: `Write '\}' if you want to show the brace.` |
| Parser | Bloque sin cerrar | `This block is missing its closing '}'.` |
| Parser | `else` suelto | `This 'else' is not next to an 'if'.` Tip: `Write 'else' on the same line as the '}' that closes the 'if'.` |
| Parser | Comparaciones encadenadas | `You can't write one comparison right after another.` Tip: `Use 'and' to join them, like 1 < x and x < 5.` |
| Parser | Asignar a algo que no es una caja | `Only a box, or a place in a list or dict, can get a new value.` |
| Tipos | Modificar el contenido de un `seal` | `'grades' is sealed, so its content can't change.` |
| Tipos | Comparar tipos distintos | `You can't compare a number and a string.` |
| Tipos | Comparar listas o diccionarios | `'==' can't compare lists or dicts.` |
| Tipos | `and`, `or` o `not` sin `bool` | `'and' only works with true or false, but this value is a number.` |
| Tipos | Lista o diccionario con tipos mezclados | `All the values of a list must have the same type: the first is a number, but this one is a bool.` |
| Tipos | Lista o diccionario vacío sin tipo | `This list is empty, so I can't tell its type.` Tip: `Write the type, like box name as list of string = []` |
| Tipos | Guardar un valor de otro tipo en una lista | `This is a list of number, so it can't hold a bool.` |
| Tipos | Usar `[ ]` con otro tipo | `[ ] only works with lists and dicts, but this value is a string.` |
| Tipos | Posición que no es `number` | `A list position must be a number, but this value is a string.` |
| Tipos | Clave que no es `string` | `A dict key must be a string, but this value is a number.` |
| Tipos | `for` con otro tipo | `'for' needs a list, a dict or a range, but this value is a number.` |
| Tipos | Argumento de otro tipo | `'number' needs a string here, but this value is a number.` |
| Tipos | `stop` fuera de un `while` | `'stop' only works inside a 'while'.` |
| Tipos | `stop` dentro de un `for` | `'stop' can't end a 'for', only a 'while'.` |
| Tipos | `return` fuera de una función | `'return' only works inside a function.` |
| Tipos | `return` de otro tipo | `'f' must give back a number, but this value is a bool.` |
| Tipos | `return` sin valor | `'f' must give back a number, but this 'return' has no value.` |
| Tipos | Función que puede terminar sin `return` | `'f' must give back a number, but it can end without a 'return'.` |
| Tipos | `return` con valor en una función sin tipo | `'f' doesn't say what type it gives back, so it can't return a value.` Tip: `Write 'as number' after its ')'.` |
| Ejecución | Modificar algo sellado con otro nombre | `This list is sealed, so its content can't change.` |
| Ejecución | Rango con decimales | `A range needs whole numbers, but this value is 2.5.` |
| Ejecución | `random` con decimales | `'random' needs whole numbers, but this value is 2.5.` |
| Ejecución | `random` con los límites al revés | `'random' needs the smaller number first.` Tip: `Write random(1, 10).` |
| Ejecución | Texto que no es un número | `I can't turn "abc" into a number.` |
| Ejecución | Función llamada antes de declararla | `'f' is called before the line that declares it.` Tip: `Move 'fn f' above this line.` |
| Ejecución | Demasiadas llamadas anidadas | `There are too many calls inside other calls.` Tip: `Check that 'f' stops calling itself at some point.` |
| Ejecución | `ask` sin más entrada | `I was waiting for an answer, but there is nothing to read.` |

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
- **Opción desconocida:** `I don't know the option '--hlep'. Write sago --help to see what you can do.`
- **Falla del propio Sago:** `Something went wrong inside Sago. It's not a mistake in your program.`
- **Consola interactiva:** conserva las variables y sus tipos entre líneas, verifica los tipos de cada entrada antes de ejecutarla, muestra el valor de las expresiones (los textos, con comillas), permite escribir bloques de varias líneas y sigue funcionando después de un error. Se cierra con `Ctrl + C`. Empieza con `Sago <versión>. Press Ctrl + C to exit.`, y muestra `> ` para escribir y `... ` cuando falta cerrar una `{`, `(` o `[`. Una declaración que falla no deja el nombre creado.

**Lectura de la consola:** `ask` lee de forma síncrona. Con teclado, un hilo aparte lee la consola y el programa espera, porque `readSync` rompe las tildes en Windows. Si la entrada no es una consola, se usa `readSync`. La consola interactiva usa el mismo lector.

## 12. Extensión de VS Code

- **Colores:** pinta las palabras clave, los tipos, los textos y las funciones incluidas.
- **Errores mientras se escribe:** cada vez que cambia un archivo `.sago`, lo revisan el lexer, el parser y el type checker, sin ejecutarlo ni guardarlo. El error se subraya en su lugar, con el mismo mensaje y el mismo `Tip` que en la consola. Como en la consola, se muestra solo el primero: al arreglarlo aparece el siguiente. Los errores de ejecución no se muestran, porque dependen de los valores.
- **Snippets:** al escribir una palabra como `box`, `fn` o `while` se ofrece la estructura completa, con los lugares para completar. Las variantes agregan una palabra: `ifelse`, `forrange`.
- La extensión lleva adentro una copia compilada del núcleo (`vscode/core/`, que no se guarda en git), así que no necesita tener Sago instalado. Su versión es la misma que la del paquete de npm.
- Está escrita en JavaScript, en un solo archivo, para no sumar dependencias. Necesita VS Code 1.100 o más nuevo.

## 13. Tests

- **Lexer:** cada tipo de token, posiciones y casos límite, como `1..3`, `1.5` y textos sin cerrar.
- **Parser:** un test por cada regla de la gramática y la precedencia de operadores (`2 + 3 * 4` da `14`).
- **Type checker:** un caso válido y uno inválido por cada regla de la sección 7, y que un programa con un error de tipos no ejecute nada.
- **Intérprete:** scopes, acceso a variables de afuera, recursión y cada función incluida.
- **Errores:** mensaje, línea y columna de cada caso de la sección 10.
- **Extensión:** que pinte todas las palabras, que marque el error en su lugar y que cada snippet sea código válido.
- **Completos:** cada archivo de `examples/` se ejecuta y se compara con su salida esperada.
