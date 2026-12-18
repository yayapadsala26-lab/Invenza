export interface DatabaseError extends Error {
  code?: string;
}

export function getDatabaseError(
  error: unknown
): DatabaseError | undefined {
  if (error instanceof Error) {
    return error as DatabaseError;
  }

  return undefined;
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}