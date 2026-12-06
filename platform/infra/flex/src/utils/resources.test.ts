import type { DomainResource } from "@flex/sdk";
import { App, Stack } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { Code } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { afterEach, describe, expect, it, vi } from "vitest";

async function importForStage(
  stage: string,
  resources: Record<string, DomainResource>,
) {
  vi.resetModules();
  vi.stubEnv("STAGE", stage);
  const { importResources } = await import("./resources");
  const stack = new Stack(new App(), "TestStack");

  return importResources(stack, new Map(Object.entries(resources)));
}

function resolvedName(resource?: { type: string; construct: unknown }) {
  const construct = resource?.construct as
    | { secretName?: string; parameterName?: string }
    | undefined;

  return construct?.secretName ?? construct?.parameterName;
}

describe("importResources", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.for<{
    type: DomainResource["type"];
    path: string;
    scope: DomainResource["scope"];
    expected: string;
  }>([
    {
      type: "secret",
      path: "/flex-secret/example",
      scope: "stage",
      expected: "/ljones/flex-secret/example",
    },
    {
      type: "secret",
      path: "/flex-secret/example",
      scope: undefined,
      expected: "/development/flex-secret/example",
    },
    {
      type: "ssm:runtime",
      path: "/flex/example",
      scope: "stage",
      expected: "/ljones/flex/example",
    },
    {
      type: "ssm:runtime",
      path: "/flex/example",
      scope: undefined,
      expected: "/development/flex/example",
    },
    {
      type: "kms:list",
      path: "/flex-param/example/key-arns",
      scope: undefined,
      expected: "/development/flex-param/example/key-arns",
    },
  ])(
    "resolves $type $path with scope $scope to $expected",
    async ({ type, path, scope, expected }) => {
      const resources = await importForStage("ljones", {
        resource: { type, path, scope },
      });

      expect(resolvedName(resources.get("resource"))).toBe(expected);
    },
  );
});

describe("grantRouteResources", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("grants a function decrypt on every key in a kms:list resource and passes it the list", async () => {
    vi.resetModules();
    vi.stubEnv("STAGE", "development");
    const { grantRouteResources, importResources } =
      await import("./resources");
    const stack = new Stack(new App(), "TestStack");
    const target = new NodejsFunction(stack, "Target", {
      code: Code.fromInline("exports.handler = () => {}"),
      handler: "index.handler",
    });

    grantRouteResources(target, {
      keys: ["keyArns"],
      resources: importResources(
        stack,
        new Map([
          [
            "keyArns",
            { type: "kms:list", path: "/flex-param/example/key-arns" },
          ],
        ]),
      ),
    });

    const template = Template.fromStack(stack);
    const keyArns = { Ref: Match.stringLikeRegexp("FlexParam") };

    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: [
          {
            Action: "kms:Decrypt",
            Effect: "Allow",
            Resource: { "Fn::Split": [",", keyArns] },
          },
        ],
      },
    });
    template.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: { keyArns } },
    });
  });
});
