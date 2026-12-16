import querystring from "node:querystring";

import { getSecret } from "@aws-lambda-powertools/parameters/secrets";
import { getParameter } from "@aws-lambda-powertools/parameters/ssm";
import axios from "axios";
import { wrapper } from "axios-cookiejar-support";
import { load } from "cheerio/slim";
import pkceChallenge from "pkce-challenge";
import { TOTP } from "totp-generator";
import { CookieJar } from "tough-cookie";
import { z } from "zod";

export interface BaseTokenGenerator {
  getToken(): Promise<string>;
}

export interface JwtAuthConfig {
  email: string;
  password: string;
  totp: string;
  clientId: string;
  authUrl: string;
  tokenUrl: string;
  redirectUri: string;
  oneLoginEnvironment: string;
  attestationToken?: string;
}

export type OneLoginAuthConfig = JwtAuthConfig;

export async function getAccessToken(
  config: OneLoginAuthConfig,
): Promise<string> {
  const jar = new CookieJar();

  const client = wrapper(
    axios.create({
      jar,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
  );

  const { code_verifier, code_challenge } = await pkceChallenge();

  const query = querystring.stringify({
    client_id: config.clientId,
    response_type: "code",
    redirect_uri: config.redirectUri,
    scope: "openid email",
    code_challenge,
    code_challenge_method: "S256",
    state: "smoke-test",
    idpidentifier: "onelogin",
  });

  const initResponse = await client.get<string>(
    `https://${config.authUrl}/oauth2/authorize?${query}`,
    {
      headers: {
        ...(config.attestationToken && {
          "X-Firebase-App-Check": config.attestationToken,
        }),
      },
    },
  );

  const $ = load(initResponse.data);

  // Capture the final response URL after Axios follows redirects.
  // Do not log query parameters, cookies or tokens.
  const request = initResponse.request as
    | { res?: { responseUrl?: string } }
    | undefined;

  const finalResponseUrl = request?.res?.responseUrl;

  let finalHostname = "unknown";
  let finalPathname = "unknown";

  if (finalResponseUrl) {
    try {
      const finalUrl = new URL(finalResponseUrl);
      finalHostname = finalUrl.hostname;
      finalPathname = finalUrl.pathname;
    } catch {
      // Diagnostics must not interrupt authentication.
    }
  }

  // Read HTTP headers safely for strict TypeScript linting.
  const getResponseHeader = (name: string): string => {
    const value: unknown = initResponse.headers[name.toLowerCase()];

    return typeof value === "string" ? value : "not present";
  };

  console.log("Cognito response diagnostics:", {
    status: initResponse.status,
    contentType: getResponseHeader("content-type"),
    csrfPresent: $('input[name="_csrf"]').length > 0,
    htmlReceived: typeof initResponse.data === "string",
    finalHostname,
    finalPathname,

    // AWS WAF diagnostics
    wafAction: getResponseHeader("x-amzn-waf-action"),
    wafRule: getResponseHeader("x-amzn-waf-rule"),

    // HTTP infrastructure diagnostics
    server: getResponseHeader("server"),
    via: getResponseHeader("via"),
    xCache: getResponseHeader("x-cache"),
    requestId: getResponseHeader("x-amzn-requestid"),
    retryAfter: getResponseHeader("retry-after"),
  });

  const csrfToken = $('input[name="_csrf"]').val() as string | undefined;

  if (!csrfToken) {
    throw new Error("Could not find CSRF token in auth response");
  }

  const oneLoginDomain =
    config.oneLoginEnvironment === "production"
      ? "signin.account.gov.uk"
      : `signin.${config.oneLoginEnvironment}.account.gov.uk`;

  const post = (path: string, data: object) =>
    client.post(
      `https://${oneLoginDomain}${path}`,
      querystring.stringify({ _csrf: csrfToken, ...data }),
    );

  await post("/sign-in-or-create?", {});
  await post("/enter-email?", { email: config.email });
  await post("/enter-password?", { password: config.password });

  const { otp } = await TOTP.generate(config.totp);

  let codeRedirectUrl: string | undefined;

  try {
    await client.post(
      `https://${oneLoginDomain}/enter-authenticator-app-code?`,
      querystring.stringify({ _csrf: csrfToken, code: otp }),
      {
        beforeRedirect: (
          _options: Record<string, unknown>,
          responseDetails: { headers: Record<string, string> },
        ) => {
          codeRedirectUrl = responseDetails.headers["location"];
        },
      },
    );
  } catch (error) {
    if (!codeRedirectUrl) throw error;
  }

  if (!codeRedirectUrl) {
    throw new Error("TOTP step did not produce a redirect");
  }

  const code = new URL(codeRedirectUrl).searchParams.get("code");

  if (!code) {
    throw new Error("No code found in redirect URL");
  }

  const response = await fetch(`https://${config.tokenUrl}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(config.attestationToken && {
        "x-attestation-token": config.attestationToken,
      }),
    },
    body: querystring.stringify({
      grant_type: "authorization_code",
      client_id: config.clientId,
      code,
      redirect_uri: config.redirectUri,
      code_verifier,
      scope: "email openid",
    }),
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${await response.text()}`);
  }

  const { access_token } = (await response.json()) as {
    access_token: string;
  };

  return access_token;
}

class TokenGenerator implements BaseTokenGenerator {
  constructor(private readonly config: OneLoginAuthConfig) {}

  async getToken(): Promise<string> {
    try {
      return await getAccessToken(this.config);
    } catch (error) {
      console.error("Failed to execute E2E login flow:", error);
      throw error;
    }
  }
}

const UserSecretSchema = z.object({
  email: z.email(),
  password: z.string(),
  totp: z.string(),
});

/** Test user name -> secret name under `/${stage}/flex-secret/`. */
const TEST_USER_SECRETS = {
  e2e: "e2e/test_user",
  local: "local/test_user",
} as const;

export type TestUser = keyof typeof TEST_USER_SECRETS;

export const DEFAULT_TEST_USER: TestUser = "e2e";

/** Message is safe to show to the user: never contains secret values. */
export class TestUserError extends Error {}

const isTestUser = (value: string): value is TestUser =>
  Object.hasOwn(TEST_USER_SECRETS, value);

export function parseTestUser(value: string | undefined): TestUser {
  if (!value) return DEFAULT_TEST_USER;
  if (isTestUser(value)) return value;

  throw new TestUserError(
    `Unknown test user "${value}". Expected one of: ${Object.keys(TEST_USER_SECRETS).join(", ")}`,
  );
}

async function getUserSecret(stage: string, user: TestUser) {
  const secretName = `/${stage}/flex-secret/${TEST_USER_SECRETS[user]}`;

  let raw: unknown;
  try {
    raw = await getSecret(secretName, { transform: "json" });
  } catch (error) {
    if (error instanceof Error && error.name === "ResourceNotFoundException") {
      throw new TestUserError(`Secret not found: ${secretName}`, {
        cause: error,
      });
    }
    throw error;
  }

  const parsed = UserSecretSchema.safeParse(raw);

  if (!parsed.success) {
    throw new TestUserError(
      `Secret ${secretName} is empty or not in the expected shape (email, password, totp)`,
    );
  }

  return parsed.data;
}

export async function getTokenGenerator(
  stage: "staging" | "production",
  user: TestUser = DEFAULT_TEST_USER,
): Promise<TokenGenerator> {
  const [userSecret, clientId, oneLoginEnvironment, authUrl, tokenUrl] =
    await Promise.all([
      getUserSecret(stage, user),
      getParameter(`/${stage}/flex-param/auth/client-id`),
      getParameter(`/${stage}/flex-param/auth/one-login-environment`),
      getParameter(`/${stage}/flex-param/auth/auth-url`),
      getParameter(`/${stage}/flex-param/auth/token-url`),
    ]);

  return new TokenGenerator({
    email: userSecret.email,
    password: userSecret.password,
    totp: userSecret.totp,
    clientId: clientId as string,
    oneLoginEnvironment: oneLoginEnvironment as string,
    authUrl: authUrl as string,
    tokenUrl: tokenUrl as string,
    redirectUri: "govuk://govuk/login-auth-callback",
  });
}

export function createTokenGeneratorFromConfig(
  config: JwtAuthConfig,
): TokenGenerator {
  return new TokenGenerator(config);
}
