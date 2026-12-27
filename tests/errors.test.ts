import { expect, test } from "vitest";
import { formatError, SagoError } from "../src/errors.js";

test("shows the code line, the mark, the cause and the tip", () => {
  const error = new SagoError({
    stage: "types",
    message: "'PASSING' is sealed, so its value can't change.",
    line: 2,
    column: 1,
    length: 7,
    tip: "use 'box' instead of 'seal' if it needs to change.",
  });

  expect(formatError(error, "seal PASSING as number = 6\nPASSING = 4")).toBe(
    [
      "PASSING = 4",
      "^^^^^^^",
      "Error on line 2: 'PASSING' is sealed, so its value can't change.",
      "Tip: use 'box' instead of 'seal' if it needs to change.",
    ].join("\n"),
  );
});

test("aligns the mark after tabs and leaves out a missing tip", () => {
  const error = new SagoError({
    stage: "runtime",
    message: "You can't divide by zero.",
    line: 1,
    column: 6,
    length: 5,
  });

  expect(formatError(error, "\tsay(1 / 0)\r\n")).toBe(
    ["\tsay(1 / 0)", "\t    ^^^^^", "Error on line 1: You can't divide by zero."].join("\n"),
  );
});
