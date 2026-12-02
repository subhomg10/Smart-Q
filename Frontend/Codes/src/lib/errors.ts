/* SMART-Q error mapping — maps HTTP/status errors to a uniform ApiError shape.
   Real API mode uses the standard error envelope { error: { code, message, details, request_id } }.
   Mock mode produces the same shape so UI code never branches on the source. */

export interface ApiError {
  code: string;
  message: string;
  details: Record<string, unknown>;
  requestId: string;
}

export function mapHttpError(
  err: unknown,
  fallbackCode = 'REQUEST_FAILED',
  fallbackMessage = 'The request could not be completed. Please try again.',
): ApiError {
  // Already a mapped ApiError
  if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
    const e = err as ApiError;
    return {
      code: e.code,
      message: e.message,
      details: e.details ?? {},
      requestId: e.requestId ?? crypto.randomUUID(),
    };
  }

  // Axios-style error
  if (err && typeof err === 'object' && 'response' in err) {
    const axiosErr = err as { response?: { status?: number; data?: unknown } };
    const data = axiosErr.response?.data;
    const status = axiosErr.response?.status;

    if (data && typeof data === 'object' && 'error' in data) {
      const env = (data as { error: unknown }).error;
      if (env && typeof env === 'object') {
        const e = env as {
          code?: string;
          message?: string;
          details?: Record<string, unknown>;
          request_id?: string;
        };
        return {
          code: e.code ?? fallbackCode,
          message: e.message ?? fallbackMessage,
          details: e.details ?? {},
          requestId: e.request_id ?? crypto.randomUUID(),
        };
      }
    }

    const codeByStatus: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE_ENTITY',
      500: 'SERVER_ERROR',
      503: 'SERVICE_UNAVAILABLE',
    };
    const detail = data && typeof data === 'object' && 'detail' in data
      ? (data as { detail?: unknown }).detail
      : undefined;
    const message = typeof detail === 'string'
      ? detail
      : Array.isArray(detail)
        ? detail.map((item) => {
            if (item && typeof item === 'object' && 'msg' in item) return String((item as { msg: unknown }).msg);
            return String(item);
          }).join(', ')
        : fallbackMessage;
    return {
      code: codeByStatus[status ?? 0] ?? fallbackCode,
      message,
      details: { status, detail },
      requestId: crypto.randomUUID(),
    };
  }

  // Network / offline
  if (err instanceof TypeError && (err as Error).message?.includes('network')) {
    return {
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your connection.',
      details: {},
      requestId: crypto.randomUUID(),
    };
  }

  return {
    code: fallbackCode,
    message: (err as Error)?.message ?? fallbackMessage,
    details: {},
    requestId: crypto.randomUUID(),
  };
}

export function isConflictError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    return (err as { code: string }).code === 'CONFLICT';
  }
  return false;
}

export function isNotFoundError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    return (err as { code: string }).code === 'NOT_FOUND';
  }
  return false;
}

export function isUnauthorizedError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    return (err as { code: string }).code === 'UNAUTHORIZED';
  }
  return false;
}

export function errorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    return String((err as { message?: unknown }).message ?? fallback);
  }
  return String(err ?? fallback);
}
