import { getSecret } from "@aws-lambda-powertools/parameters/secrets";
import { addSecretValue, logger } from "@flex/logging";
import type { APIGatewayProxyResultV2 } from "aws-lambda";
import { z } from "zod";

const SecretSchema = z.object({
  n: z.string(),
  kid: z.string(),
});

interface JwkPublicKey {
  alg: string;
  e: string;
  kty: string;
  n: string;
  use: string;
  kid: string;
}

interface JwksResponse {
  keys: JwkPublicKey[];
}

const SECRET_NAME = "/development/flex-secret/auth/e2e/private_jwk";
const CACHE_MAX_AGE = 300;

// Private members per RFC 7518 §6.3.2
const PRIVATE_JWK_MEMBERS = ["d", "p", "q", "dp", "dq", "qi", "oth"] as const;

function registerPrivateMembers(jwk: unknown): void {
  if (!jwk || typeof jwk !== "object") return;

  const members = jwk as Record<string, unknown>;
  addSecretValue(PRIVATE_JWK_MEMBERS.map((member) => members[member]));
}

export const handler = async (): Promise<APIGatewayProxyResultV2> => {
  try {
    const rawSecret = await getSecret(SECRET_NAME, {
      maxAge: CACHE_MAX_AGE,
      transform: "json",
    });

    registerPrivateMembers(rawSecret);

    const validatedSecret = SecretSchema.parse(rawSecret);

    const jwks: JwksResponse = {
      keys: [
        {
          alg: "RS256",
          e: "AQAB",
          kty: "RSA",
          n: validatedSecret.n,
          use: "sig",
          kid: validatedSecret.kid,
        },
      ],
    };

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(jwks),
    };
  } catch (error) {
    logger.error("Error fetching or validating JWKS", { error });

    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Internal Server Error" }),
    };
  }
};
