const REDACTED = "***REDACTED***";

const secretKeyPatterns: Array<RegExp> = [
  /secret/i,
  /token/i,
  /password/i,
  /passwd/i,
  /authorization/i,
  /apikey/i,
  /api_key/i,
  /credential/i,
  /private.?key/i,
  /access.?key/i,
  /client.?secret/i,
  /signing/i,
  /card.?number/i,
  /\bpan\b/i,
  /\bcvv2?\b/i,
  /\bcvc2?\b/i,
  /\bcsc\b/i,
  /card.?security.?code/i,
  /card.?verification/i,
  /card.?expir/i,
];

const piiKeyPatterns: Array<RegExp> = [
  /\bemail\b/i,
  /\bphone\b/i,
  /\bmobile\b/i,
  /\bforename\b/i,
  /\bsurname\b/i,
  /\bfirst.?name\b/i,
  /\blast.?name\b/i,
  /\bfull.?name\b/i,
  /\bdate.?of.?birth\b/i,
  /\bdob\b/i,
  /\bnino\b/i,
  /\bnational.?insurance\b/i,
  /\bpostcode\b/i,
  /\bzip.?code\b/i,
  /\bsort.?code\b/i,
  /\baccount.?number\b/i,
  /\bip.?address\b/i,
];

const secretValuePatterns: Array<RegExp> = [
  /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/, // JWT tokens
];

const piiValuePatterns: Array<RegExp> = [
  /(?<![a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}/, // Email addresses (lookbehind keeps matching linear)
  /(?:\+44|0)\d{9,10}/, // UK phone numbers
  /\b[A-Z]{2}\d{6}[A-D]\b/, // National Insurance numbers
  /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i, // UK postcodes
  /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, // IPv4 addresses
];

const secretValues = new Set<string>();
let secretValuesRegex: RegExp | null = null;

function rebuildSecretRegex(): void {
  if (!secretValues.size) {
    secretValuesRegex = null;
    return;
  }

  const pattern = [...secretValues]
    .sort((a, b) => b.length - a.length) // Longest first to avoid partial matches
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)) // Escape regex chars
    .join("|");

  secretValuesRegex = new RegExp(pattern, "gi");
}

function isPiiDebugEnabled(): boolean {
  if (process.env.FLEX_ENVIRONMENT === "production") return false;
  return process.env.FLEX_LOG_PII_DEBUG === "true";
}

function matchesKeyPattern(key: string): boolean {
  if (secretKeyPatterns.some((pattern) => pattern.test(key))) return true;
  if (isPiiDebugEnabled()) return false;
  return piiKeyPatterns.some((pattern) => pattern.test(key));
}

const VALID_CARD_NUMBERS: Array<RegExp> = [
  /^4/,
  /^5[1-5]/,
  /^2(?:2[2-9]|[3-6]\d|7[01]|720)/,
  /^3[47]/,
  /^6(?:011|5|4[4-9]|22)/,
  /^3(?:0[0-5]|[689])/,
  /^35(?:2[89]|[3-8]\d)/,
];

function isLuhn(digits: string) {
  const sum = Array.from(digits)
    .reverse()
    .reduce((acc, char, index) => {
      const digit = Number(char);
      const weighted = index % 2 === 1 ? digit * 2 : digit;
      return acc + (weighted > 9 ? weighted - 9 : weighted);
    }, 0);
  return sum % 10 === 0;
}

function isLikelyPan(value: string) {
  const candidates = value.match(/\d(?:[ -]?\d){12,18}/g);
  if (!candidates) return false;
  return candidates
    .map((candidate) => candidate.replace(/[ -]/g, ""))
    .filter((digits) => digits.length >= 13 && digits.length <= 19)
    .filter((digits) =>
      VALID_CARD_NUMBERS.some((prefix) => prefix.test(digits)),
    )
    .some(isLuhn);
}

function matchesValuePattern(value: string): boolean {
  if (
    isLikelyPan(value) ||
    secretValuePatterns.some((pattern) => pattern.test(value))
  )
    return true;
  if (isPiiDebugEnabled()) return false;
  return piiValuePatterns.some((pattern) => pattern.test(value));
}

/**
 * Marks a key name as sensitive so its value is redacted from logs.
 * Follows PII rules: bypassed by FLEX_LOG_PII_DEBUG in non-production.
 */
export function addSensitiveKey(pattern: RegExp) {
  piiKeyPatterns.push(pattern);
}

/**
 * Adds a pattern to detect sensitive data in log values.
 * Follows PII rules: bypassed by FLEX_LOG_PII_DEBUG in non-production.
 */
export function addSensitivePattern(pattern: RegExp) {
  piiValuePatterns.push(pattern);
}

/**
 * Adds a secret value to be redacted from logs. Objects and arrays are walked
 * so a JSON secret registers each of its string values.
 *
 * The SDK calls this for every `secret` resource a route loads, and service
 * gateways for every `secret` resource they resolve. Call it yourself for
 * secrets fetched by any other means.
 */
export function addSecretValue(value: unknown): void {
  if (typeof value === "string") {
    registerSecretString(value);
    return;
  }

  if (value && typeof value === "object") {
    Object.values(value).forEach(addSecretValue);
  }
}

function registerSecretString(value: string): void {
  const stringValue = value.trim();
  if (!stringValue) return;

  const sizeBefore = secretValues.size;
  secretValues.add(stringValue);
  if (secretValues.size > sizeBefore) rebuildSecretRegex();
}

/**
 * Creates a JSON replacer function for sanitizing log output.
 */
export function createSanitizer(): (key: string, value: unknown) => unknown {
  return (key: string, value: unknown): unknown => {
    if (key && matchesKeyPattern(key)) {
      return REDACTED;
    }

    if (typeof value !== "string") {
      return value;
    }

    if (matchesValuePattern(value)) {
      return REDACTED;
    }

    if (secretValuesRegex) {
      const replaced = value.replace(secretValuesRegex, REDACTED);
      if (replaced !== value) {
        return replaced;
      }
    }

    return value;
  };
}
