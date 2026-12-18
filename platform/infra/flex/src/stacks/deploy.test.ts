import { Template } from "aws-cdk-lib/assertions";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadInfra } from "../__tests__/load-infra";

const ROUTES = [{ method: "GET", path: "/app/udp/v2/identity" }];

async function synthesise(deployedAt: string) {
  const { SsmApp, STAGE_KEYS } = await loadInfra("development");
  const { FlexApiDeploymentStack } = await import("./deploy");

  const app = new SsmApp();
  app.addExternalExports("eu-west-2", [
    STAGE_KEYS.ApigwPublicRestId,
    STAGE_KEYS.ApigwPrivateRestId,
  ]);

  return Template.fromStack(
    new FlexApiDeploymentStack(app, "development-FlexApiDeployment", {
      deployedDomains: [],
      publicRouteBindings: ROUTES,
      privateRouteBindings: ROUTES,
      deployedAt,
    }),
  );
}

function deploymentDescriptions(template: Template) {
  return Object.values(template.findResources("Custom::AWS")).map(
    (resource) => {
      const create = (resource as { Properties: { Create: unknown } })
        .Properties.Create;
      const serialised = JSON.stringify(create);
      const match = /routes:[0-9a-f]+ deployedAt:[^\\"]+/.exec(serialised);

      return match?.[0];
    },
  );
}

describe("FlexApiDeploymentStack", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stamps the deploy time into both gateway deployments", async () => {
    const template = await synthesise("2026-12-18T12:00:00.000Z");

    const descriptions = deploymentDescriptions(template);

    expect(descriptions).toHaveLength(2);
    for (const description of descriptions) {
      expect(description).toMatch(/deployedAt:2026-12-18T12:00:00.000Z$/);
    }
  });

  it("changes the deployment between runs when routes are unchanged", async () => {
    const first = deploymentDescriptions(
      await synthesise("2026-12-18T12:00:00.000Z"),
    );
    const second = deploymentDescriptions(
      await synthesise("2026-12-18T13:00:00.000Z"),
    );

    expect(second).not.toEqual(first);
  });
});
