/**
 * Standard API response wrapper used by Northscore API
 */
export interface StandardResponse<T> {
  success: boolean;
  data: T | null;
  error_message?: string;
  request_id: string;
  timestamp: string; // ISO timestamp in America/Toronto
  message?: string;
}

/** Wrapper plus the list-endpoint fields that sit next to `data` (GET /games). */
export interface ApiEnvelope<T> extends StandardResponse<T> {
  has_more?: boolean;
  failed_leagues?: string[] | null;
}

/**
 * API Error structure returned by Northscore API
 */
export interface ApiError {
  error: {
    code: number; // HTTP status code
    message: string; // Human-readable error message
    timestamp: string; // ISO timestamp of when error occurred
    details: Record<string, unknown>; // Additional error details
  };
  type?: string; // Internal error type for easier handling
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
