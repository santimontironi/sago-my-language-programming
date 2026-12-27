# Sago: contexto

## 1. Qué es

Sago es un lenguaje de programación interpretado, con sintaxis en inglés y tipado, que se usa desde la consola. Busca que alguien que recién empieza pueda leer un programa y entenderlo, y que cada error le explique qué pasó y cómo arreglarlo.

- **Autor:** Santiago Montironi
- **Extensión de archivos:** `.sago`
- **Estado:** v0.1 en desarrollo: el lenguaje y la consola interactiva ya funcionan, falta publicarlo

## 2. Problema

Quien aprende a programar choca con dos barreras:

1. **Sintaxis poco evidente.** Palabras como `const` o símbolos como `===` y `&&` no dicen por sí solos qué hacen.
2. **Errores que no enseñan.** Muchos mensajes describen el fallo en términos internos del lenguaje, sin indicar cómo resolverlo.

Además, varios lenguajes para principiantes dejan los tipos afuera, y pasar después a uno tipado se siente como empezar de nuevo.

## 3. Propuesta

| Pilar | Cómo se ve en Sago |
|---|---|
| Se lee solo | `box`, `seal`, `say`, `ask`, `and`, `or`, `not` |
| Tipos desde el principio | `box age as number = 20` |
| Errores que enseñan | Línea, lugar exacto, causa y sugerencia |
| Sin sorpresas | Sin conversiones automáticas y con un solo `==` |

La idea central es una metáfora: **una variable es una caja** (`box`) y **una constante es una caja sellada** (`seal`).

## 4. Para quién

- **Principal:** personas que están aprendiendo a programar.
- **Secundario:** desarrolladores curiosos que quieran probarlo o ver cómo se construye un lenguaje.

## 5. Objetivos

1. Tener un lenguaje que funcione de punta a punta y se instale con un comando.
2. Entender por dentro cómo funciona un lenguaje: lexer, parser, intérprete y type checker.
3. Sumar un proyecto fuerte al portfolio.
4. Poder usar el proceso como contenido para el canal En Compilación.

**No es un objetivo** competir con Python o JavaScript ni usarse en producción.

## 6. Alcance

### Incluido en la v0.1

- Variables (`box`) y constantes (`seal`)
- Tipos `number`, `string`, `bool`, `list` y `dict`
- Verificación de tipos antes de ejecutar (type checker)
- Operadores aritméticos, de comparación y lógicos
- Condicionales `if / else if / else`
- Bucles `while`, que se pueden cortar con `stop`, y `for ... in`, con rangos
- Funciones con parámetros, retorno, recursión y acceso a las variables de afuera
- Texto con variables: `"Hello {name}"`
- Entrada y salida por consola: `ask` y `say`
- Consola interactiva (REPL) y ejecución de archivos
- Errores didácticos

### Fuera de la v0.1

- `null` y tipos opcionales
- Clases, módulos, genéricos propios, uniones de tipos y async
- Funciones anónimas y funciones como valores: solo se declaran y se llaman
- Compilación a bytecode o a código nativo
- Lectura y escritura de archivos, red y librerías externas

## 7. Etapas

| Versión | Qué suma |
|---|---|
| **v0.1** | Lenguaje completo y ejecutable, con type checker: los errores de tipo aparecen antes de ejecutar. Instalación por npm. |
| **Más adelante** | Ejecutable propio sin Node, comando de instalación y playground web. La extensión de VS Code ya está publicada, con colores, errores mientras se escribe y snippets; su código está en `vscode/`. |

## 8. Principios de diseño

Sirven para decidir cuando aparezca una duda:

1. **Claridad antes que brevedad.** Si una palabra se entiende mejor que un símbolo, gana la palabra.
2. **Original, pero entendible.** Una palabra propia vale solo si se entiende sin explicación o con una sola frase.
3. **Una sola forma de hacer cada cosa.**
4. **Fallar temprano y explicar.** Mejor un error claro que un resultado raro.
5. **Alcance chico y terminado.** Lo que no está en la v0.1 se anota y se deja para después.

## 9. Identidad

- **Símbolo:** una S con un punto, con facetas en diagonal.
- **Colores:** azul noche `#0B1F4B`, blanco `#FFFFFF`, celeste `#A9C0F5`, amarillo `#FFC83D`.
- **Tono:** cercano y directo. Los errores nunca culpan a la persona.

## 10. Riesgos

| Riesgo | Cómo se maneja |
|---|---|
| Agrandar el alcance y no terminar | La lista de "fuera de la v0.1" se respeta |
| Que el parser se vuelva complejo | Gramática escrita en el spec antes de programar y tests por cada regla |
| Choque de nombre: en PyPI ya existe una herramienta `sago` que usa el mismo comando | Se acepta: solo afecta a quien tenga las dos instaladas |
| npm no acepta el nombre `sago`, porque ya existe `s-ago` | El paquete se llama `sago-lang`. El lenguaje y el comando siguen siendo `sago` |

## 11. Cuándo está terminada la v0.1

- Los programas de ejemplo del repositorio corren y dan el resultado esperado.
- Un programa con un error de tipos no llega a ejecutarse: el error aparece antes.
- Se instala con un comando en una computadora que tenga Node.
- Cada error previsto en el spec muestra línea, lugar, causa y, cuando corresponde, una sugerencia.
- Una persona que no participó del proyecto puede escribir un programa corto leyendo solo el README.

## 12. Glosario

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
