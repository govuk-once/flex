import { Environment, getEnvConfig } from "@flex/utils";
import { Aspects } from "aws-cdk-lib";

import { EncryptLogGroups } from "./aspects/encrypt-log-groups";
import { EnforceS3Https } from "./aspects/enforce-s3-https";
import {
  DestroyEphemeralKeys,
  DestroyEphemeralLogGroups,
  OmitEphemeralAlarms,
} from "./aspects/ephemeral-stage";
import { SsmApp } from "./base";
import { ENV_KEYS, PLATFORM_KEYS } from "./ssm-keys";
import { FlexCloudWatchDashboardsStack } from "./stacks/cloudwatch-dashboards";
import { FlexCoreStack } from "./stacks/core/stack";
import { FlexCredentialMonitorStack } from "./stacks/credential-monitor";
import { FlexApiDeploymentStack } from "./stacks/deploy";
import { FlexDomainStack } from "./stacks/domain";
import { FlexGlobalStack } from "./stacks/global";
import { FlexMacieStack } from "./stacks/macie";
import { FlexPlatformStack } from "./stacks/platform";
import { FlexSmokeTestStack } from "./stacks/smoke-test";
import { getServiceGatewayConfigs } from "./utils/config-loader";
import {
  getDeployableDomains,
  getDeployableServiceGateways,
} from "./utils/deployment";
import { getDomainConfigs } from "./utils/getDomainConfigs";
import { getServiceGatewayParamKeys } from "./utils/param-keys";

const { env, persistent, stage } = getEnvConfig();

const app = new SsmApp();
Aspects.of(app).add(new EnforceS3Https());
Aspects.of(app).add(new EncryptLogGroups());

if (!persistent) {
  Aspects.of(app).add(new DestroyEphemeralKeys());
  Aspects.of(app).add(new DestroyEphemeralLogGroups());
  // Set DEPLOY_ALARMS=true to deploy alarms to a personal stage, e.g. to
  // work on them
  if (process.env.DEPLOY_ALARMS !== "true") {
    Aspects.of(app).add(new OmitEphemeralAlarms());
  }
}

const region = "eu-west-2";

const [allDomainConfigs, allServiceGatewayConfigs] = await Promise.all([
  getDomainConfigs(),
  getServiceGatewayConfigs(),
]);

const deployableDomainConfigs = getDeployableDomains(allDomainConfigs, stage);
const deployableServiceGatewayConfigs = getDeployableServiceGateways(
  allServiceGatewayConfigs,
  stage,
);

const externalExports = [
  // Provided by platform team
  PLATFORM_KEYS.HostedZoneId,
  PLATFORM_KEYS.HostedZoneName,
  // Provided by flex-params repo
  ENV_KEYS.AuthClientId,
  ENV_KEYS.AuthClientIdStub,
  ENV_KEYS.AuthUserPoolId,
  ENV_KEYS.AuthUserPoolIdStub,
  ENV_KEYS.MonitoringSlackWorkspaceId,
  ENV_KEYS.MonitoringSlackChannelId,
  ENV_KEYS.MonitoringCriticalSlackChannelId,
  ...(env === Environment.production
    ? [ENV_KEYS.MonitoringConnectCriticalSlackChannelId]
    : []),
  // Release Slack notifications only exist in the development environment
  ...(env === Environment.development ? [ENV_KEYS.ReleaseSlackChannelId] : []),

  // All keys should be derived from each gateway config `resources` definitions, not hardcoded
  ...getServiceGatewayParamKeys(deployableServiceGatewayConfigs),
];

app.addExternalExports(region, [...new Set(externalExports)]);

if (persistent) {
  new FlexCoreStack(app, `${env}-FlexCore`);
  new FlexSmokeTestStack(app, `${env}-FlexSmokeTest`);
  new FlexCloudWatchDashboardsStack(app, `${env}-FlexCloudWatchDashboards`);
} else if (env === Environment.development) {
  // Add these as external deps as we reuse the development env vpc
  app.addExternalExports(region, [
    ENV_KEYS.SgPrivateEgress,
    ENV_KEYS.SgPrivateIsolated,
    ENV_KEYS.TopicCriticalAlarms,
    ENV_KEYS.TopicWarningAlarms,
    ENV_KEYS.AlarmTopicKeyArn,
    ENV_KEYS.VpcEApiGateway,
    // Vpc exports are extensive
    `${ENV_KEYS.Vpc}/vpc-id`,
    `${ENV_KEYS.Vpc}/vpc-cidr`,
    `${ENV_KEYS.Vpc}/availability-zones`,
    `${ENV_KEYS.Vpc}/public-subnet-ids`,
    `${ENV_KEYS.Vpc}/public-subnet-route-table-ids`,
    `${ENV_KEYS.Vpc}/private-subnet-ids`,
    `${ENV_KEYS.Vpc}/private-subnet-route-table-ids`,
    `${ENV_KEYS.Vpc}/isolated-subnet-ids`,
    `${ENV_KEYS.Vpc}/isolated-subnet-route-table-ids`,
  ]);
}

const platformStack = new FlexPlatformStack(
  app,
  `${stage}-FlexPlatform`,
  deployableServiceGatewayConfigs,
);

new FlexGlobalStack(app, `${stage}-FlexGlobal`);

if (persistent) {
  new FlexMacieStack(app, `${env}-FlexMacie`);
  new FlexCredentialMonitorStack(app, `${env}-FlexCredentialMonitor`);
}

const targetDomain = process.env.domain;

const deployedDomains: string[] = [];
const domainStacks: FlexDomainStack[] = [];

for (const domain of deployableDomainConfigs) {
  if (targetDomain && targetDomain !== domain.name) continue;

  const stackName = `${stage}-${domain.name}`;

  const stack = new FlexDomainStack(app, stackName, domain, stage);

  domainStacks.push(stack);
  deployedDomains.push(stackName);
}

new FlexApiDeploymentStack(app, `${stage}-FlexApiDeployment`, {
  deployedDomains,
  publicRouteBindings: domainStacks.flatMap((s) => s.publicRouteBindings),
  privateRouteBindings: [
    ...domainStacks.flatMap((s) => s.privateRouteBindings),
    ...platformStack.privateRouteBindings,
  ],
});
