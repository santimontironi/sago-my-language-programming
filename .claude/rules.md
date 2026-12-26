# Sago: reglas de desarrollo

## 1. El spec y el context mandan

- **Siempre** se siguen `.claude/context.md` y `.claude/spec.md`. Se leen antes de escribir o modificar código.
- Si algo que se quiere desarrollar **no está en esos archivos, se le consulta al usuario antes de escribirlo**. Esto incluye funcionalidades, sintaxis, mensajes de error, dependencias y cambios de arquitectura.
- También se consulta si el spec es ambiguo, se contradice o tiene un punto marcado con **[P]** que afecta a la tarea. No se asume una respuesta.
- Los detalles internos que no cambian el comportamiento ni la arquitectura, como el nombre de una variable o una función auxiliar, no necesitan consulta.
- Si el usuario aprueba un cambio, primero se actualiza la documentación y después se escribe el código.

## 2. Sin sobreingeniería

- Se implementa la solución más simple que cumple el spec.
- No se agregan abstracciones, opciones ni parámetros pensando en un uso futuro.
- Una abstracción se crea cuando resuelve un problema que ya existe en el código.

## 3. Código legible y prolijo

- Los nombres dicen qué es o qué hace cada cosa, sin abreviaturas confusas.
- Cada función hace una sola cosa.
- Cada sección de código (tipo, clase, función o constante importante) lleva arriba un comentario breve, en español, que explica para qué sirve.
- Dentro de las funciones, solo se comenta lo que no es evidente, explicando el porqué. No se comenta línea por línea.
- Se mantiene el estilo del código existente.

## 4. Código modular y escalable

- Cada archivo tiene una sola responsabilidad, según la estructura de la sección 2 del spec.
- Se respeta la regla de dependencias: fuera de `cli/` no se usa Node directamente.
- La lógica no se duplica: antes de escribir algo nuevo, se revisa si ya existe.
- Escalable significa que sumar algo nuevo, como un operador o una función incluida, requiera pocos cambios y en lugares claros. No significa construirlo por adelantado.

## 5. Sin código muerto

- No se dejan funciones, variables, imports, parámetros ni archivos sin usar.
- No se deja código comentado: para eso está el historial de git.
- Al reemplazar algo, se borra la versión anterior en el mismo cambio.

## 6. Antes de dar una tarea por terminada

- El comportamiento coincide con el spec.
- El proyecto compila y los tests pasan, incluidos los de lo que se agregó (sección 12 del spec).
- No quedó código muerto ni nada que el usuario no haya aprobado.
