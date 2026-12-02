/* SMART-Q validation helpers */

export const uuidLike = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89ab][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;

export function isUuidLike(value: unknown): value is string {
  return typeof value === 'string' && uuidLike.test(value);
}

export const tokenLabel = /^[A-Z]{1,3}-[0-9]{3,6}$/;

export function isTokenLabel(value: unknown): value is string {
  return typeof value === 'string' && tokenLabel.test(value);
}

export function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${field} is required`);
  }
  return value.trim();
}

export function nonNegativeInteger(value: unknown, field: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new Error(`${field} must be a non-negative integer`);
  }
  return n;
}
