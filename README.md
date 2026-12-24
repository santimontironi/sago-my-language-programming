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

> **Estado:** Sago está en diseño. La v0.1 todavía no se puede instalar: este README describe cómo va a funcionar.

## Instalación

Cuando se publique la v0.1, vas a necesitar [Node.js](https://nodejs.org) (versión LTS) y este comando:

```
npm install -g sago
```

## Uso

| Comando | Qué hace |
|---|---|
| `sago` | Abre la consola interactiva (se cierra con `Ctrl + C`) |
| `sago program.sago` | Ejecuta un archivo |
| `sago --version` | Muestra la versión |
| `sago --help` | Muestra la ayuda |

Para tu primer programa, guardá esto en `hello.sago` y ejecutá `sago hello.sago`:

```
box name = ask("What's your name? ")
say("Hello {name}")
```

## El lenguaje

### Variables

Una variable es una caja (`box`). Una constante es una caja sellada (`seal`): no se puede cambiar.

```
box age as number = 20
seal COUNTRY as string = "Argentina"

age = 21
age += 1
```

El tipo es opcional. Si no lo escribís, Sago lo deduce del valor: `box age = 20` también es un `number`. El tipo de una variable no cambia nunca.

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
box age = 20
say("You are {age} years old")
```

### Condiciones

```
box grade = 8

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

box lives = 3
while lives > 0 {
  lives -= 1
}
```

`1..3` incluye los dos extremos: 1, 2 y 3. Con `for` también se recorren los valores de una lista y las claves de un diccionario.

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

Las posiciones empiezan en 0 y todos los valores son del mismo tipo. Si la lista o el diccionario empieza vacío, hay que escribir el tipo: `box names as list of string = []`.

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

`ask` siempre devuelve texto. Para usar la respuesta como número, convertila:

```
box age = number(ask("How old are you? "))
```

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

Todos los ejemplos parten de la misma línea: `box age = 20 + 1`.

- **Token:** la unidad mínima con significado.
  - *En criollo:* es una palabra suelta de la oración.
  - *Ejemplo:* la línea tiene seis: `box`, `age`, `=`, `20`, `+` y `1`.
- **Lexer:** convierte el texto en tokens.
  - *En criollo:* es el que corta la oración en palabras. No sabe si la oración tiene sentido, solo separa.
  - *Ejemplo:* recibe `box age = 20 + 1` y devuelve esos seis tokens.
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
  - *Ejemplo:* acepta `box age = 20 + 1`, pero se queja de `box = age 20`, porque las palabras están en cualquier orden.
- **Type checker:** revisa los tipos antes de ejecutar.
  - *En criollo:* es el que controla en la puerta: si algo no cierra, el programa ni arranca.
  - *Ejemplo:* `20 + 1` pasa. `20 + "hola"` no, porque no se puede sumar un número y un texto.
- **Intérprete:** recorre el AST y lo ejecuta.
  - *En criollo:* es el cocinero: los demás prepararon la receta y él la hace.
  - *Ejemplo:* suma `20 + 1`, le da `21` y lo guarda en la caja `age`.
- **REPL:** consola interactiva que ejecuta línea por línea.
  - *En criollo:* es como chatear con el lenguaje: escribís algo, te contesta y se queda esperando lo que sigue.
  - *Ejemplo:* escribís `box age = 20 + 1`, después `age`, y te muestra `21`.

## Documentación del proyecto

- [Contexto](.claude/context.md): qué es Sago, para quién y qué incluye la v0.1.
- [Especificación](.claude/spec.md): gramática, tipos, reglas de ejecución y errores.
- [Reglas](.claude/rules.md): cómo se trabaja en el código.

## Autor

Santiago Montironi
