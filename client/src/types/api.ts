export type ApiRecord = Record<string, unknown>;

export function toApiRecord(value: unknown): ApiRecord {
  if (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  ) {
    return value as ApiRecord;
  }

  return {};
}

export function toApiRows(value: unknown): ApiRecord[] {
  if (!Array.isArray(value)) return [];

  return value.filter(
    (item): item is ApiRecord =>
      typeof item === "object" &&
      item !== null &&
      !Array.isArray(item)
  );
}

export function apiString(
  value: unknown,
  fallback = ""
): string {
  return typeof value === "string" ? value : fallback;
}

export function apiNumber(
  value: unknown,
  fallback = 0
): number {
  const result = Number(value);

  return Number.isFinite(result) ? result : fallback;
}