import { getSecret } from "@aws-lambda-powertools/parameters/secrets";
import { getStackOutputs, sanitiseStageName } from "@flex/utils";
import { config } from "dotenv";

import { e2eEnvSchema } from "../config/env";
import { invalidJwt } from "../fixtures/auth";
import { getStubTokenGenerator } from "../fixtures/StubTokenGenerator";
import {
  type BaseTokenGenerator,
  DEFAULT_TEST_USER,
  getTokenGenerator,
  type TestUser,
  TestUserError,
} from "../fixtures/TokenGenerator";

config({ quiet: true });

async function getE2eBypassToken(stage: string): Promise<string> {
  const token = await getSecret(`/${stage}/flex-secret/waf/e2e-bypass`);

  if (!token) {
    throw new Error(`E2E bypass secret not found for stage "${stage}"`);
  }

  return token as string;
}

export default async function setup({
  provide,
}: {
  provide: (key: "e2eEnv", value: unknown) => void;
}) {
  const manualApiUrl = process.env.FLEX_API_URL;
  const manualGatewayUrl = process.env.FLEX_PRIVATE_GATEWAY_URL;

  const envStage = sanitiseStageName(process.env.STAGE);

  let stage: string;
  let apiUrl: string;
  let privateGatewayUrl: string;

  if (manualApiUrl || manualGatewayUrl) {
    if (!manualApiUrl || !manualGatewayUrl || envStage === undefined) {
      throw new Error(
        "Manual Override Error: To provide a manual URL, you must provide FLEX_API_URL, FLEX_PRIVATE_GATEWAY_URL, and STAGE in your .env or command line.",
      );
    }

    stage = envStage;
    apiUrl = manualApiUrl;
    privateGatewayUrl = manualGatewayUrl;
  } else {
    stage = envStage ?? sanitiseStageName(process.env.USER) ?? "development";

    const [{ PrivateGatewayUrl }, { FlexApiUrl }] = await Promise.all([
      getStackOutputs(`${stage}-FlexPlatform`),
      getStackOutputs(`${stage}-FlexGlobal`, "us-east-1"),
    ]);

    if (!PrivateGatewayUrl) {
      throw new Error(
        "PrivateGatewayUrl missing from FlexPlatform stack CloudFormation outputs",
      );
    }
    if (!FlexApiUrl) {
      throw new Error(
        "FlexApiUrl missing from FlexGlobal stack CloudFormation outputs",
      );
    }

    apiUrl = FlexApiUrl;
    privateGatewayUrl = PrivateGatewayUrl;
  }

  const [validJwtToken, e2eBypassToken] = await Promise.all([
    getJwtClient(stage).then((c) => c.getToken()),
    getE2eBypassToken(stage),
  ]);

  const unknownUserJwtToken = await getUnknownUserToken(stage);

  provide(
    "e2eEnv",
    e2eEnvSchema.parse({
      FLEX_API_URL: apiUrl,
      FLEX_PRIVATE_GATEWAY_URL: privateGatewayUrl,
      STAGE: stage,
      JWT: {
        VALID: validJwtToken,
        INVALID: invalidJwt,
        UNKNOWN_USER: unknownUserJwtToken,
      },
      E2E_BYPASS_TOKEN: e2eBypassToken,
    }),
  );
}

export async function getJwtClient(
  stage: string,
  user: TestUser = DEFAULT_TEST_USER,
): Promise<BaseTokenGenerator> {
  if (stage === "staging" || stage === "production") {
    return await getTokenGenerator(stage, user);
  }
  if (user !== DEFAULT_TEST_USER) {
    throw new TestUserError(
      `Test user "${user}" needs a real stage (staging or production), but STAGE is "${stage}"`,
    );
  }
  return await getStubTokenGenerator();
}

/**
 * Mints a token for a random subject that has never been registered in UDP.
 * Only possible with the stub generator: staging/production use a real
 * One Login user, so there is no way to sign in as an unknown one.
 */
async function getUnknownUserToken(stage: string): Promise<string | undefined> {
  if (stage === "staging" || stage === "production") {
    return undefined;
  }
  const generator = await getStubTokenGenerator();
  return generator.getToken(crypto.randomUUID());
}
