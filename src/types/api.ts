/**
 * The API's `StandardResponse` wrapper, plus the list fields that sit next to
 * `data` on GET /games.
 */
export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  message?: string;
  has_more?: boolean;
  failed_leagues?: string[] | null;
}

/** Error body returned by the API */
export interface ApiError {
  error: {
    code: number; // HTTP status code
    message: string;
    details: Record<string, unknown>;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Type guard to check if response is an API error
 */
export function isApiError(response: unknown): response is ApiError {
  return (
    isRecord(response) &&
    isRecord(response.error) &&
    'code' in response.error &&
    'message' in response.error
  );
}

/** Type guard for a successful wrapper with a non-null `data`. */
export function isSuccessEnvelope<T>(response: unknown): response is ApiEnvelope<T> & { data: T } {
  return isRecord(response) && response.success === true && response.data != null;
}
