import { Template } from "aws-cdk-lib/assertions";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { CRITICAL_ALARM_ANNOTATION } from "../constructs/alarms/alarm-annotations";
import { loadInfra } from "./load-infra";

interface AlarmResource {
  Properties: {
    AlarmName?: string;
    CompositeAlarmName?: string;
    AlarmActions?: unknown[];
  };
}

function findCriticalAlarmsMissingAnnotation(
  template: Template,
  criticalTopicRef: unknown,
) {
  const alarms = template.findResources("AWS::CloudWatch::Alarm");
  const composites = template.findResources("AWS::CloudWatch::CompositeAlarm");
  const criticalJson = JSON.stringify(criticalTopicRef);

  const missing: string[] = [];

  for (const [id, resource] of Object.entries({
    ...alarms,
    ...composites,
  }) as [string, AlarmResource][]) {
    const actions = resource.Properties.AlarmActions ?? [];
    const isCritical = actions.some(
      (a) => JSON.stringify(a) === criticalJson,
    );
    if (isCritical) {
      const name =
        resource.Properties.AlarmName ??
        resource.Properties.CompositeAlarmName ??
        id;
      if (!String(name).includes(CRITICAL_ALARM_ANNOTATION)) {
        missing.push(String(name));
      }
    }
  }

  return missing;
}

function findCriticalTopicRef(template: Template, ssmKey: string) {
  const [parameterId] = Object.entries(
    template.toJSON().Parameters as Record<string, { Default?: string }>,
  ).find(([, parameter]) => parameter.Default === ssmKey) ?? [undefined];
  return parameterId ? { Ref: parameterId } : undefined;
}

const VPC_EXPORTS = [
  "vpc-id",
  "vpc-cidr",
  "availability-zones",
  "public-subnet-ids",
  "public-subnet-route-table-ids",
  "private-subnet-ids",
  "private-subnet-route-table-ids",
  "isolated-subnet-ids",
  "isolated-subnet-route-table-ids",
];

describe("Production critical alarm annotations", () => {
  describe("FlexCoreStack", () => {
    let template: Template;
    let criticalTopicRef: unknown;

    beforeAll(async () => {
      const { SsmApp, ENV_KEYS } = await loadInfra("production");
      const { FlexCoreStack } = await import("../stacks/core/stack");

      const app = new SsmApp();
      app.addExternalExports("eu-west-2", [
        ENV_KEYS.DvlaConfigSecretArn,
        ENV_KEYS.MonitoringSlackWorkspaceId,
        ENV_KEYS.MonitoringSlackChannelId,
        ENV_KEYS.MonitoringCriticalSlackChannelId,
      ]);

      const stack = new FlexCoreStack(app, "production-FlexCore");
      template = Template.fromStack(stack);

      const criticalTopicId = Object.keys(
        template.findResources("AWS::SNS::Topic", {
          Properties: { TopicName: "flex-alerts-critical" },
        }),
      )[0];
      criticalTopicRef = { Ref: criticalTopicId };
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it("annotates every critical alarm", () => {
      const missing = findCriticalAlarmsMissingAnnotation(
        template,
        criticalTopicRef,
      );
      expect(
        missing,
        `Critical alarms missing annotation: ${missing.join(", ")}`,
      ).toHaveLength(0);
    });
  });

  describe("FlexPlatformStack", () => {
    let template: Template;
    let criticalTopicRef: unknown;

    beforeAll(async () => {
      const { SsmApp, ENV_KEYS } = await loadInfra("production");
      const { FlexPlatformStack } = await import("../stacks/platform");

      const app = new SsmApp();
      app.addExternalExports("eu-west-2", [
        ENV_KEYS.AuthClientId,
        ENV_KEYS.AuthUserPoolId,
        ENV_KEYS.SgPrivateEgress,
        ENV_KEYS.SgPrivateIsolated,
        ENV_KEYS.TopicCriticalAlarms,
        ENV_KEYS.TopicWarningAlarms,
        ENV_KEYS.VpcEApiGateway,
        ...VPC_EXPORTS.map((key) => `${ENV_KEYS.Vpc}/${key}`),
      ]);

      template = Template.fromStack(
        new FlexPlatformStack(app, "production-FlexPlatform", []),
      );
      criticalTopicRef = findCriticalTopicRef(
        template,
        ENV_KEYS.TopicCriticalAlarms,
      );
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it("annotates every critical alarm", () => {
      expect(criticalTopicRef).toBeDefined();
      const missing = findCriticalAlarmsMissingAnnotation(
        template,
        criticalTopicRef,
      );
      expect(
        missing,
        `Critical alarms missing annotation: ${missing.join(", ")}`,
      ).toHaveLength(0);
    });
  });

  describe("FlexGlobalStack", () => {
    let template: Template;
    let criticalRelayRef: unknown;

    beforeAll(async () => {
      const { SsmApp, ENV_KEYS, PLATFORM_KEYS, STAGE_KEYS } =
        await loadInfra("production");
      const { FlexGlobalStack } = await import("../stacks/global");

      const app = new SsmApp();
      app.addExternalExports("eu-west-2", [
        ENV_KEYS.TopicCriticalAlarms,
        ENV_KEYS.TopicWarningAlarms,
        ENV_KEYS.AlarmTopicKeyArn,
        PLATFORM_KEYS.HostedZoneId,
        PLATFORM_KEYS.HostedZoneName,
        STAGE_KEYS.ApigwPublicRestId,
        STAGE_KEYS.ApigwPublicAppRoot,
        STAGE_KEYS.WafCfSecretHeaderArn,
      ]);

      template = Template.fromStack(
        new FlexGlobalStack(app, "production-FlexGlobal"),
      );

      const criticalRelayId = Object.keys(
        template.findResources("AWS::SNS::Topic"),
      ).find((id) => id.startsWith("CriticalRelayTopic"));
      criticalRelayRef = { Ref: criticalRelayId };
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it("annotates every critical alarm", () => {
      const missing = findCriticalAlarmsMissingAnnotation(
        template,
        criticalRelayRef,
      );
      expect(
        missing,
        `Critical alarms missing annotation: ${missing.join(", ")}`,
      ).toHaveLength(0);
    });
  });

  describe("FlexSmokeTestStack", () => {
    let template: Template;
    let criticalTopicRef: unknown;

    beforeAll(async () => {
      const { SsmApp, ENV_KEYS } = await loadInfra("production");
      const { FlexSmokeTestStack } = await import("../stacks/smoke-test");

      const app = new SsmApp();
      app.addExternalExports("eu-west-2", [
        ENV_KEYS.TopicCriticalAlarms,
        ENV_KEYS.TopicWarningAlarms,
      ]);

      template = Template.fromStack(
        new FlexSmokeTestStack(app, "production-FlexSmokeTest"),
      );
      criticalTopicRef = findCriticalTopicRef(
        template,
        ENV_KEYS.TopicCriticalAlarms,
      );
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it("annotates every critical alarm", () => {
      expect(criticalTopicRef).toBeDefined();
      const missing = findCriticalAlarmsMissingAnnotation(
        template,
        criticalTopicRef,
      );
      expect(
        missing,
        `Critical alarms missing annotation: ${missing.join(", ")}`,
      ).toHaveLength(0);
    });
  });

  describe("FlexCredentialMonitorStack", () => {
    let template: Template;
    let criticalTopicRef: unknown;

    beforeAll(async () => {
      const { SsmApp, ENV_KEYS, STAGE_KEYS } = await loadInfra("production");
      const { FlexCredentialMonitorStack } = await import(
        "../stacks/credential-monitor"
      );

      const app = new SsmApp();
      app.addExternalExports("eu-west-2", [
        ENV_KEYS.DvlaConfigSecretArn,
        ENV_KEYS.TopicCriticalAlarms,
        ENV_KEYS.TopicWarningAlarms,
        ENV_KEYS.FlexEncryptionKey,
        STAGE_KEYS.ApigwPublicAuthorizerFn,
      ]);

      template = Template.fromStack(
        new FlexCredentialMonitorStack(
          app,
          "production-FlexCredentialMonitor",
        ),
      );
      criticalTopicRef = findCriticalTopicRef(
        template,
        ENV_KEYS.TopicCriticalAlarms,
      );
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it("annotates every critical alarm", () => {
      expect(criticalTopicRef).toBeDefined();
      const missing = findCriticalAlarmsMissingAnnotation(
        template,
        criticalTopicRef,
      );
      expect(
        missing,
        `Critical alarms missing annotation: ${missing.join(", ")}`,
      ).toHaveLength(0);
    });
  });
});
