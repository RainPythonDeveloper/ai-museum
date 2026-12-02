/** A user-facing input problem. Routes turn it into HTTP 400 with `{ error: { field, message } }`. */
export class InputError extends Error {
  constructor(
    readonly field: string | null,
    message: string,
  ) {
    super(message);
    this.name = "InputError";
  }
}
