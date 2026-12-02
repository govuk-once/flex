import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import {
  DEFAULT_DEV_SEED,
  readDevPaymentToken,
} from "../domains/dvla/src/services/payment-token-dev-keys";

/**
 * Decrypts and verifies a DVLA payment token from a personal or PR stage that
 * is using the dev fallback keys. See `.env.payment-token.example`.
 */
async function main() {
  const token = process.argv[2];

  if (!token) {
    console.error("Usage: pnpm payment-token:decrypt <token>");
    process.exit(1);
  }

  if (existsSync(".env")) loadEnvFile(".env");

  const seed = process.env.FLEX_DVLA_PAYMENT_TOKEN_DEV_SEED ?? DEFAULT_DEV_SEED;

  try {
    const { jweHeader, jwsHeader, payload } = await readDevPaymentToken(
      token,
      seed,
    );

    console.warn(
      "The claims include the linking ID - do not share or store this output.\n",
    );
    console.log(JSON.stringify({ jweHeader, jwsHeader, payload }, null, 2));
  } catch {
    console.error(
      "\nCould not decrypt or verify the token with the dev keys. Either it's" +
        " encrypted to DVLA's real key, it was made with a different seed," +
        " or it has expired.",
    );
    process.exit(1);
  }
}

void main();
