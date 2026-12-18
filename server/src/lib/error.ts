
export interface DatabaseError extends Error {
  code?: string;
  constraint?: string;
}

export function getDatabaseError(
  error: unknown
): DatabaseError | undefined {
  if (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error as DatabaseError;
  }

  return undefined;
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}
