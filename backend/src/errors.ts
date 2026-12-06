import type { ErrorRequestHandler, Response } from 'express';

// An error whose status, code and message are safe to show to the client.
export class AppError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

// The JSON body parser reports problems with a "type", for example "entity.parse.failed".
function parserErrorType(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'type' in error) {
    return typeof error.type === 'string' ? error.type : undefined;
  }
  return undefined;
}

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

// The one place where every error becomes the agreed JSON error format.
// Internal details are only logged on the server and never sent to the client.
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }

  const type = parserErrorType(error);
  if (type === 'entity.parse.failed') {
    sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    return;
  }
  if (type === 'entity.too.large') {
    sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
    return;
  }

  console.error(
    'Unhandled error:',
    error instanceof Error ? (error.stack ?? error.message) : error,
  );
  sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
};
