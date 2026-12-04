// Dois "tipos de problema" que a API sabe traduzir para códigos HTTP:
//   ValidationError -> HTTP 400 (o cliente mandou algo inválido)
//   NotFoundError   -> HTTP 404 (o que foi pedido não existe)
// Qualquer outro erro vira HTTP 500 (bug nosso ou banco fora do ar).
export class ValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}
