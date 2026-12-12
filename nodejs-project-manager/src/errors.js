export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function fail(status, message) { throw new HttpError(status, message); }
export function text(value, field, max = 200, required = true) {
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') fail(400, `${field} must be a string`);
  const result = value.trim();
  if ((required && !result) || result.length > max) fail(400, `${field} must contain ${required ? '1' : '0'}–${max} characters`);
  return result;
}
export function integer(value, field) {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) fail(400, `${field} must be a positive integer`);
  return Number(value);
}
export function choice(value, field, choices) {
  if (!choices.includes(value)) fail(400, `${field} must be one of: ${choices.join(', ')}`);
  return value;
}
export function fields(body, allowed) {
  const unknown = Object.keys(body).filter(key => !allowed.includes(key));
  if (unknown.length) fail(400, `Unknown fields: ${unknown.join(', ')}`);
}
