<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/sago-palabra-fondo-oscuro.svg">
    <img src="assets/sago-palabra-fondo-claro.svg" alt="Sago" width="320">
  </picture>
</p>

# Sago

Un lenguaje de programación para quienes están aprendiendo: se lee solo, tiene tipos desde el principio y sus errores explican qué pasó y cómo arreglarlo.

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

```
Ana passed
Luis needs more practice
```

## Instalación

Necesitás [Node.js](https://nodejs.org) 22 o más nuevo y este comando:

```
npm install -g sago-lang
```

Para usarlo desde el repositorio:

```
npm install
npm run build
npm link
```

## Uso

| Comando | Qué hace |
|---|---|
| `sago` | Abre la consola interactiva (se cierra con `Ctrl + C`) |
| `sago program.sago` | Ejecuta un archivo |
| `sago --version` | Muestra la versión |
| `sago --help` | Muestra la ayuda |

En la consola interactiva escribís una línea y ves el resultado en el momento. Las cajas se conservan, y si hay un error podés seguir escribiendo:

```
> box age as number = 20
> age + 1
21
> if age > 18 {
...   say("Adult")
... }
Adult
```

Para tu primer programa, guardá esto en `hello.sago` y ejecutá `sago hello.sago`:

```
box name as string = ask("What's your name? ")
say("Hello {name}")
```

## Extensión de VS Code

La extensión [Sago](https://marketplace.visualstudio.com/items?itemName=SantiagoMontironi.sago) hace tres cosas con los archivos `.sago`:

- **Pinta el código.**
- **Marca los errores mientras escribís**, sin guardar ni ejecutar, con el mismo mensaje y la misma sugerencia que la consola. Muestra de a uno: al arreglarlo aparece el siguiente. Los que dependen de los valores, como dividir por cero, aparecen recién al ejecutar.
- **Completa estructuras (snippets):** escribí una de estas palabras, elegila en la lista y pasá de un lugar a otro con `Tab`.

| Escribís | Completa |
|---|---|
| `box`, `seal` | Una caja o una caja sellada |
| `list`, `dict` | Una caja con una lista o un diccionario |
| `fn`, `fnas` | Una función, o una que devuelve un valor |
| `if`, `ifelse` | Una condición, sin o con `else` |
| `while` | Un bucle que se repite mientras se cumple una condición |
| `for`, `forrange` | Un bucle que recorre una lista o diccionario, o un rango como `1..10` |
| `say`, `ask`, `asknumber` | Mostrar un valor, o preguntar un texto o un número |

Funciona sin tener Sago instalado; solo hace falta para ejecutar los programas. Para instalarla, buscá "Sago" en el panel de extensiones de VS Code o ejecutá:

```
code --install-extension SantiagoMontironi.sago
```

Su código está en la carpeta `vscode`. Para probar un cambio antes de publicarlo:

```
npm install
cd vscode
npx @vscode/vsce package -o sago.vsix
code --install-extension sago.vsix
```

## El lenguaje

### Variables

Una variable es una caja (`box`). Una constante es una caja sellada (`seal`): no se puede cambiar, y si es una lista o un diccionario, tampoco se puede modificar su contenido.

```
box age as number = 20
seal COUNTRY as string = "Argentina"

age = 21
age += 1
```

El tipo es obligatorio: `box age = 20` es un error, porque falta decir qué se guarda en la caja. El tipo de una variable no cambia nunca. La única que no lo lleva es la variable de un `for`, que toma el tipo de lo que recorre.

Los comentarios empiezan con `//`.

### Tipos

| Tipo | Ejemplo |
|---|---|
| `number` | `20`, `3.5` |
| `string` | `"Hello"` |
| `bool` | `true`, `false` |
| `list of ...` | `[1, 2, 3]` |
| `dict of ...` | `{"Ana": 9, "Luis": 4}` |

Sago revisa los tipos **antes de ejecutar**. Si hay un error de tipos, el programa no arranca.

### Operadores

| Grupo | Operadores |
|---|---|
| Aritméticos | `+` `-` `*` `/` `%` |
| Comparación | `==` `!=` `<` `<=` `>` `>=` |
| Lógicos | `and` `or` `not` |

`+` suma dos números o une dos textos, pero no los mezcla. Para combinarlos, poné la variable dentro del texto:

```
box age as number = 20
say("You are {age} years old")
```

### Decimales

En muchos lenguajes, `0.1 + 0.2` muestra `0.30000000000000004`, por cómo guardan los números las computadoras. Sago muestra lo que esperás, y compara los números tal como se ven:

```
say(0.1 + 0.2)          // 0.3
say(0.1 + 0.2 == 0.3)   // true
say(1 / 3)              // 0.333333333333333
```

Los decimales se muestran con 15 cifras como máximo.

### Condiciones

```
box grade as number = 8

if grade >= 9 {
  say("Excellent")
} else if grade >= 6 {
  say("Passed")
} else {
  say("Keep practicing")
}
```

La condición siempre tiene que ser `true` o `false`, y el `else` va en la misma línea que la `}`.

### Bucles

```
for number_of_turn in 1..3 {
  say(number_of_turn)
}

box lives as number = 3
while lives > 0 {
  lives -= 1
}
```

`1..3` incluye los dos extremos: 1, 2 y 3. Con `for` también se recorren los valores de una lista y las claves de un diccionario.

Con `stop` se corta un `while` antes de tiempo, y el programa sigue en la línea que está después de su `}`:

```
while true {
  box answer as string = ask("Password: ")
  if answer == "sago" {
    stop
  }
  say("Try again")
}

say("Welcome!")
```

Si hay un `while` dentro de otro, `stop` corta solo el de adentro. En un `for` no se puede usar.

### Listas y diccionarios

```
box fruits as list of string = ["apple", "pear"]
add(fruits, "grape")
say(fruits[0])

box ages as dict of number = {"Ana": 30}
ages["Luis"] = 25

if has(ages, "Luis") {
  say(ages["Luis"])
}
```

Las posiciones empiezan en 0 y todos los valores son del mismo tipo. Una lista o un diccionario también puede empezar vacío: `box names as list of string = []`.

### Funciones

```
fn double(value as number) as number {
  return value * 2
}

fn greet(name as string) {
  say("Hello {name}")
}

say(double(4))
greet("Ana")
```

Los parámetros siempre llevan tipo. Si la función devuelve un valor, su tipo va después de los paréntesis. Las funciones se declaran antes de llamarlas.

### Funciones incluidas

| Función | Qué hace |
|---|---|
| `say(value)` | Muestra un valor |
| `ask(message)` | Hace una pregunta y devuelve la respuesta como texto |
| `number(value)` | Convierte un texto a número |
| `string(value)` | Convierte un valor a texto |
| `len(value)` | Cantidad de elementos, o de caracteres de un texto |
| `has(dict, key)` | Dice si una clave existe |
| `add(list, value)` | Agrega un valor al final de una lista |
| `remove(target, key)` | Quita una posición de una lista o una clave de un diccionario |
| `random(from, to)` | Da un número entero al azar entre los dos, incluidos los extremos |
| `round(value)` | Redondea al entero más cercano |
| `upper(value)` | Pasa un texto a mayúsculas |
| `lower(value)` | Pasa un texto a minúsculas |

`ask` siempre devuelve texto. Para usar la respuesta como número, convertila:

```
box age as number = number(ask("How old are you? "))
```

Las de números y textos se usan así:

```
say(round(3.7))        // 4
say(round(2.5))        // 3
say(upper("ana"))      // ANA
say(lower("ANA"))      // ana
```

Con `random` se puede hacer un juego que cambia cada vez:

```
seal SECRET as number = random(1, 10)
box guess as number = number(ask("Guess a number from 1 to 10: "))

while guess != SECRET {
  guess = number(ask("Try again: "))
}

say("You got it! It was {SECRET}")
```

`random` necesita números enteros, con el más chico primero.

## Errores que enseñan

Cada error muestra la línea, el lugar exacto, la causa y, cuando se puede, una sugerencia:

```
PASSING = 4
^^^^^^^
Error on line 15: 'PASSING' is sealed, so its value can't change.
Tip: use 'box' instead of 'seal' if it needs to change.
```

## Glosario

Palabras que aparecen al hablar de cómo funciona Sago por dentro. No hace falta saberlas para usarlo.

Todos los ejemplos parten de la misma línea: `box age as number = 20 + 1`.

- **Token:** la unidad mínima con significado.
  - *En criollo:* es una palabra suelta de la oración.
  - *Ejemplo:* la línea tiene ocho: `box`, `age`, `as`, `number`, `=`, `20`, `+` y `1`.
- **Lexer:** convierte el texto en tokens.
  - *En criollo:* es el que corta la oración en palabras. No sabe si la oración tiene sentido, solo separa.
  - *Ejemplo:* recibe `box age as number = 20 + 1` y devuelve esos ocho tokens.
- **AST:** árbol que representa la estructura del programa.
  - *En criollo:* es como el análisis sintáctico de la escuela: muestra qué es cada parte y de quién depende.
  - *Ejemplo:*

    ```
    crear la caja "age"
    └── suma
        ├── 20
        └── 1
    ```

- **Parser:** convierte los tokens en un AST.
  - *En criollo:* es el profe de lengua: mira si la oración está bien armada y arma el árbol.
  - *Ejemplo:* acepta `box age as number = 20 + 1`, pero se queja de `box = age 20`, porque las palabras están en cualquier orden.
- **Type checker:** revisa los tipos antes de ejecutar.
  - *En criollo:* es el que controla en la puerta: si algo no cierra, el programa ni arranca.
  - *Ejemplo:* `20 + 1` pasa. `20 + "hola"` no, porque no se puede sumar un número y un texto.
- **Intérprete:** recorre el AST y lo ejecuta.
  - *En criollo:* es el cocinero: los demás prepararon la receta y él la hace.
  - *Ejemplo:* suma `20 + 1`, le da `21` y lo guarda en la caja `age`.
- **REPL:** consola interactiva que ejecuta línea por línea.
  - *En criollo:* es como chatear con el lenguaje: escribís algo, te contesta y se queda esperando lo que sigue.
  - *Ejemplo:* escribís `box age as number = 20 + 1`, después `age`, y te muestra `21`.

## Archivos de `src`

Están en el orden en que participan cuando se ejecuta un programa. Los ejemplos también parten de `box age as number = 20 + 1`.

- **`cli/main.ts`:** el comando `sago`. Lee el archivo, lo pasa por todas las etapas y muestra el resultado o el error.
  - *En criollo:* es el encargado: no hace el trabajo, pero llama a cada uno cuando le toca.
  - *Ejemplo:* con `sago program.sago`, llama al lexer, al parser, al type checker y al intérprete, en ese orden.
- **`cli/repl.ts`:** la consola interactiva. Lee una instrucción, la ejecuta y espera la siguiente.
  - *En criollo:* es el chat con Sago: escribís algo, te contesta y se queda esperando.
  - *Ejemplo:* escribís `box age as number = 20 + 1`, después `age`, y te muestra `21`.
- **`cli/console.ts`:** conecta `say`, `ask` y los errores con la consola.
  - *En criollo:* es la boca de Sago: todo lo que se ve en pantalla sale por ahí.
  - *Ejemplo:* cuando `say(age)` quiere mostrar `21`, lo escribe en la consola.
- **`cli/input.ts`:** espera lo que se escribe en la consola y se lo da al programa.
  - *En criollo:* es el mozo: espera a que decidas y lleva el pedido.
  - *Ejemplo:* con `box age as number = number(ask("Age? "))`, espera a que escribas `21` y aprietes Enter.
- **`cli/keyboard.ts`:** lee el teclado en un hilo aparte, para que las tildes lleguen bien en Windows.
  - *En criollo:* es el oído: escucha lo que se escribe y le avisa a `input.ts`.
  - *Ejemplo:* si escribís `José`, llega `José` y no `Jos?`.
- **`token.ts`:** define qué tokens existen: palabras clave, símbolos y la forma de cada token.
  - *En criollo:* es el diccionario: dice qué palabras hay, pero no lee nada.
  - *Ejemplo:* ahí figura que `box` es una palabra clave y que `+` es un símbolo.
- **`lexer.ts`:** convierte el texto en una lista de tokens.
  - *En criollo:* es el que corta la oración en palabras.
  - *Ejemplo:* recibe la línea y devuelve `box`, `age`, `as`, `number`, `=`, `20`, `+` y `1`, cada uno con su línea y su columna. Al final agrega un token que marca el fin del programa.
- **`ast.ts`:** define qué nodos puede tener el árbol y qué datos guarda cada uno.
  - *En criollo:* es el formulario en blanco que después completa el parser.
  - *Ejemplo:* dice que crear una caja lleva un nombre, si está sellada, un tipo y un valor.
- **`parser.ts`:** convierte los tokens en el AST y revisa que estén en un orden válido.
  - *En criollo:* es el que completa el formulario con lo que dice el programa.
  - *Ejemplo:* arma "crear la caja `age`" con la suma de `20` y `1` adentro. Con `box = 20` avisa que falta el nombre.
- **`checker.ts`:** el type checker. Revisa los tipos y los nombres antes de ejecutar.
  - *En criollo:* es el que controla en la puerta: si algo no cierra, el programa ni arranca.
  - *Ejemplo:* sabe que `20 + 1` da un `number`, sin calcular cuánto. Si después escribís `aeg` en lugar de `age`, te pregunta si quisiste decir `age`.
- **`interpreter.ts`:** recorre el AST y lo ejecuta.
  - *En criollo:* es el cocinero: los demás prepararon la receta y él la hace.
  - *Ejemplo:* suma `20 + 1` y guarda `21` en la caja `age`.
- **`environment.ts`:** guarda las variables y las funciones, y sabe desde dónde se puede usar cada una.
  - *En criollo:* es el que se acuerda de las cajas. Las que se crean en una pieza (un bloque `{ }`) no se ven desde el living.
  - *Ejemplo:* si `age` se crea dentro de un `if`, deja de existir cuando el `if` termina.
- **`builtins.ts`:** las funciones que ya vienen con Sago: `say`, `ask`, `number`, `string`, `len`, `has`, `add`, `remove`, `random`, `round`, `upper` y `lower`.
  - *En criollo:* son los electrodomésticos que ya vienen con la cocina: se usan sin tener que armarlos.
  - *Ejemplo:* `say(age)` muestra `21`.
- **`values.ts`:** define qué valores existen mientras el programa se ejecuta y cómo se convierten en texto.
  - *En criollo:* dice qué se puede guardar en una caja y cómo se ve al mostrarlo.
  - *Ejemplo:* el `21` guardado en `age` es un número, y para mostrarlo se convierte en el texto `21`.
- **`errors.ts`:** define `SagoError`, el error que usan todas las etapas, y cómo se muestra.
  - *En criollo:* es la ficha del problema: qué pasó, dónde y cómo arreglarlo.
  - *Ejemplo:* con `box age as number = 20 / 0`, marca `20 / 0` y explica que no se puede dividir por cero.

## Tests

Se ejecutan con `npm test`, que antes compila el proyecto. Hay un archivo por cada parte.

### `errors.test.ts`

| Test | Qué comprueba |
|---|---|
| `shows the code line, the mark, the cause and the tip` | El error se muestra con sus cuatro partes |
| `aligns the mark after tabs and leaves out a missing tip` | La marca `^` queda alineada si la línea empieza con un tab, y no aparece `Tip` si no hay sugerencia |

### `lexer.test.ts`

| Test | Qué comprueba |
|---|---|
| `splits a declaration into tokens` | `box age = 20 + 1` da los tokens exactos, con su línea y su columna |
| `recognizes every keyword and symbol` | Reconoce todas las palabras clave y todos los símbolos |
| `does not need spaces between tokens` | `a>=1==b` se corta bien sin espacios |
| `reads built-in names and names that contain a keyword as identifiers` | `say`, `boxes` y `Box` son nombres, no palabras clave |
| `tells decimals and ranges apart` | `1.5` es un número y `1..3` es un rango |
| `keeps strings exactly as they are written` | Los textos se guardan tal como están escritos |
| `ignores comments` | Los comentarios no generan tokens |
| `joins repeated newlines and keeps the positions right` | Varios saltos de línea cuentan como uno, sin perder el número de línea |
| `ignores newlines inside ( ) and [ ], but not inside { }` | Los saltos de línea se ignoran solo dentro de `( )` y `[ ]` |
| `reports a string without its closing quote` | Avisa si falta la comilla de cierre |
| `reports an unknown character` | Avisa si hay un carácter que Sago no conoce, como `@` |
| `explains which letters a name can use` | Con `año`, explica qué letras se pueden usar |

### `parser.test.ts`

| Test | Qué comprueba |
|---|---|
| `builds the tree of a declaration` | `box age as number = 20 + 1` arma el árbol exacto |
| `tells seal and box apart` | Una caja creada con `seal` queda marcada como sellada |
| `reads every type` | Lee todos los tipos, incluso uno dentro de otro, como `dict of list of number` |
| `respects the order of operations` | En `2 + 3 * 4` la multiplicación va primero, y los paréntesis cambian el orden |
| `reads calls with any number of values` | Lee llamadas sin valores, con varios y una dentro de otra |
| `marks only the first line of an expression that takes several` | Si una expresión ocupa varias líneas, el error marca solo la primera |
| `reads one statement per line` | Separa las instrucciones por línea e ignora las líneas vacías |
| `reads lists and dicts, also in several lines` | Lee listas y diccionarios, en una o en varias líneas |
| `splits a text into its parts` | Separa `"Hello {name}"` en el texto y la variable, y resuelve los escapes |
| `knows where the code inside a text is` | Un error dentro de `{ }` marca el lugar exacto |
| `reads every statement` | Lee funciones, `if`, `while`, `stop`, `for`, `return` y asignaciones |
| `explains what is wrong in ...` | Veintisiete programas mal escritos, cada uno con su mensaje y su columna |
| `reports an unknown type` | Con `numer`, avisa que el tipo no existe y muestra los que hay |

### `checker.test.ts`

| Test | Qué comprueba |
|---|---|
| `accepts ...` | Catorce programas correctos pasan sin errores |
| `rejects ...` | Cuarenta y siete programas con errores de tipos, de nombres o de llamadas, cada uno con su mensaje y su lugar |
| `remembers the type of each box` | El tipo de una caja se recuerda en las líneas siguientes |
| `rejects the program ...` | Once programas de varias líneas con errores, como usar una caja fuera de su bloque |
| `a seal can't change its value or its content` | Un `seal` no se puede reasignar ni modificar por dentro |
| `does not declare the same name twice` | No se puede crear dos veces la misma caja, y la sugerencia cambia si es un `seal` |
| `tells boxes and functions apart` | No se puede usar `say` como una caja ni llamar a una caja como si fuera una función |
| `suggests a similar name for ...` | Con seis errores de tipeo, como `nmae`, sugiere el nombre correcto |
| `does not suggest names that are not similar` | Si no hay un nombre parecido, no sugiere nada |

### `interpreter.test.ts`

| Test | Qué comprueba |
|---|---|
| `solves ...` | Dieciséis cuentas, comparaciones y condiciones dan el resultado correcto |
| `does not solve the right side of 'and' and 'or' when it is not needed` | Si el lado izquierdo ya decide el resultado, el derecho no se ejecuta |
| `shows texts, escapes and variables inside a text` | Une textos, resuelve los escapes y muestra `{age + 1}` con su valor |
| `shows lists and dicts` | Las listas y los diccionarios se muestran como se escriben |
| `changes the value of a box` | Funcionan `=`, `+=`, `-=`, `*=` y `/=` |
| `changes the content of lists and dicts` | Se puede cambiar una posición o una clave, incluso en una lista dentro de otra |
| `shares lists between boxes` | Si dos cajas tienen la misma lista, el cambio se ve en las dos |
| `a seal keeps its own copy, which can't change through another name` | El contenido de un `seal` no cambia, ni siquiera usando otro nombre |
| `chooses the right branch of an if` | Se ejecuta solo la rama que corresponde |
| `repeats with while and for` | Funcionan `while`, los rangos y recorrer listas y diccionarios |
| `stop ends only the nearest while` | `stop` corta el `while` más cercano, y nada de lo que lo rodea |
| `a for ends even if its list grows` | Agregar valores a la lista que se recorre no hace un bucle infinito |
| `each block has its own boxes` | Una caja creada en un bloque no afecta a la de afuera |
| `calls functions with values, return and recursion` | Las funciones reciben valores, devuelven un resultado y se llaman a sí mismas |
| `return leaves the loops around it` | `return` termina la función aunque esté dentro de bucles |
| `functions use the variables from where they were declared` | Una función usa las variables del lugar donde se declaró |
| `a function can call another one that is below` | Una función puede llamar a otra declarada más abajo |
| `does not call a function before the line that declares it` | Avisa si se llama a una función que todavía no se declaró |
| `uses the built-in functions` | Funcionan `ask`, `number`, `string`, `len`, `has`, `add` y `remove` |
| `shows decimals without JavaScript's rounding noise` | `0.1 + 0.2` se muestra como `0.3`, y los enteros grandes no cambian |
| `numbers that look the same are the same` | Los números se comparan tal como se muestran |
| `rounds numbers and changes the case of texts` | Funcionan `round`, `upper` y `lower` |
| `random gives every whole number between its limits, and no other` | `random` da todos los enteros entre sus límites, y ninguno de afuera |
| `fails while running ...` | Catorce errores que solo aparecen al ejecutar, cada uno con su mensaje y su lugar |
| `assigning a list position that does not exist is an error` | No se puede asignar una posición que la lista no tiene |
| `explains a stack that fills up before the limit` | Si JavaScript se queda sin lugar, se muestra un error de Sago |
| `stops at the first error` | Se muestra lo anterior al error y nada de lo que sigue |

### `examples.test.ts`

| Test | Qué comprueba |
|---|---|
| `runs examples/....sago` | Cada programa de `examples/` muestra lo mismo que su archivo de `tests/expected/`. Si usa `ask`, las respuestas están en un archivo `.input.txt` |

### `cli.test.ts`

Prueba el comando `sago` ya compilado, como lo usaría una persona.

| Test | Qué comprueba |
|---|---|
| `sago --version shows the package version` | Muestra la versión que figura en `package.json` |
| `a type error stops the program before it runs` | Con un error de tipos no se ejecuta nada, ni siquiera las líneas anteriores |
| `a runtime error keeps what was already shown` | Con un error al ejecutar, queda en pantalla lo que ya se había mostrado |
| `reports a file that does not exist` | Avisa si el archivo no existe |
| `ask reads one line at a time from the input` | `ask` lee una línea por vez, con tildes, y avisa si no hay más |
| `allows 1000 calls inside each other, but not more` | Entran 1000 llamadas anidadas, y con una más aparece el error |
| `sago --help shows every command` | La ayuda muestra todos los comandos |
| `reports an option that does not exist` | Avisa si la opción no existe, como `--hlep` |

### `repl.test.ts`

Prueba la consola interactiva, escribiendo líneas como lo haría una persona.

| Test | Qué comprueba |
|---|---|
| `keeps the boxes and functions between lines` | Lo que se declara en una línea se puede usar en las siguientes |
| `shows the value of an expression, but nothing else` | Muestra el valor de una expresión, y nada al crear una caja |
| `waits for the rest of a block` | Si falta cerrar una llave o un corchete, espera las líneas que siguen |
| `keeps working after an error` | Después de un error se puede seguir escribiendo |
| `a declaration that fails does not leave the box created` | Si falla `box a as number = 1 / 0`, la caja `a` no existe y se puede crear de nuevo |
| `ask reads its answer from the same input` | `ask` funciona dentro de la consola interactiva |

### `vscode.test.ts`

| Test | Qué comprueba |
|---|---|
| `the VS Code extension colors '...'` | La extensión pinta todas las palabras clave y las funciones incluidas. Si se agrega una y falta en la extensión, avisa |
| `marks the error while typing and clears it when it is fixed` | El error se marca en su lugar, con su sugerencia, y desaparece al arreglarlo o al cerrar el archivo |
| `marks the last character when the line ended too soon` | Si falta algo al final de la línea, se marca el último carácter para que se vea |
| `the snippet '...' is valid Sago` | Cada snippet es código que el parser acepta |
| `the extension has the same version as Sago` | La extensión y el paquete de npm tienen la misma versión |

## Documentación del proyecto

- [Contexto](.claude/context.md): qué es Sago, para quién y qué incluye la v0.1.
- [Especificación](.claude/spec.md): gramática, tipos, reglas de ejecución y errores.
- [Reglas](.claude/rules.md): cómo se trabaja en el código.

## Autor

Santiago Montironi

## Licencia

[MIT](LICENSE)
