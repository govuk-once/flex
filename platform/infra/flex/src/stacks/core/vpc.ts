import { Environment, getEnvConfig } from "@flex/utils";
import { ArnFormat, Stack } from "aws-cdk-lib";
import {
  AclCidr,
  AclTraffic,
  Action,
  FlowLogDestination,
  FlowLogFileFormat,
  FlowLogMaxAggregationInterval,
  FlowLogTrafficType,
  IpAddresses,
  IVpc,
  LogFormat,
  NetworkAcl,
  SecurityGroup,
  SubnetType,
  TrafficDirection,
  Vpc,
} from "aws-cdk-lib/aws-ec2";
import {
  Effect,
  PolicyStatement,
  Role,
  ServicePrincipal,
} from "aws-cdk-lib/aws-iam";
import { Key } from "aws-cdk-lib/aws-kms";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Bucket } from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

import { FlowLogBucket } from "../../constructs/s3/FlowLogBucket";

const { env } = getEnvConfig();

// The central log-delivery bucket, owned by the sandbox account. Its bucket
// policy already accepts writes from this account's VPC flow log delivery,
// and it is SSE-S3 encrypted, so no destination key is passed. The bucket
// lives in eu-west-2, the same region as the VPC (flow logs cannot be
// delivered cross-region).
const CENTRAL_LOG_DELIVERY_BUCKET_ARN =
  "arn:aws:s3:::gds-vpc-flow-logs-sandbox-bucket";

// Shared field set so every flow log in the VPC records the same columns:
// every field available up to VPC Flow Logs version 5, in the order AWS
// documents them (the threat-detection team requires the full v1-v5 set).
// Later-version fields (ECS/EKS metadata, tags, next-hop) are deliberately
// excluded.
const FLOW_LOG_FORMAT = [
  // Version 2: the default fields, expanded by CDK to
  // version account-id interface-id srcaddr dstaddr srcport dstport protocol
  // packets bytes start end action log-status
  LogFormat.ALL_DEFAULT_FIELDS,
  // Version 3
  LogFormat.VPC_ID,
  LogFormat.SUBNET_ID,
  LogFormat.INSTANCE_ID,
  LogFormat.TCP_FLAGS,
  LogFormat.TRAFFIC_TYPE,
  LogFormat.PKT_SRC_ADDR,
  LogFormat.PKT_DST_ADDR,
  // Version 4
  LogFormat.REGION,
  LogFormat.AZ_ID,
  LogFormat.SUBLOCATION_TYPE,
  LogFormat.SUBLOCATION_ID,
  // Version 5
  LogFormat.PKT_SRC_AWS_SERVICE,
  LogFormat.PKT_DST_AWS_SERVICE,
  LogFormat.FLOW_DIRECTION,
  LogFormat.TRAFFIC_PATH,
];

function addInboundDenies90to100(prefix: string, nacl: NetworkAcl) {
  nacl.addEntry(`${prefix}DenyInboundSystemPortsTcp`, {
    ruleNumber: 90,
    cidr: AclCidr.anyIpv4(),
    traffic: AclTraffic.tcpPortRange(0, 1023),
    direction: TrafficDirection.INGRESS,
    ruleAction: Action.DENY,
  });

  nacl.addEntry(`${prefix}DenyInboundSystemPortsUdp`, {
    ruleNumber: 91,
    cidr: AclCidr.anyIpv4(),
    traffic: AclTraffic.udpPortRange(0, 1023),
    direction: TrafficDirection.INGRESS,
    ruleAction: Action.DENY,
  });

  nacl.addEntry(`${prefix}DenyInboundRdp`, {
    ruleNumber: 92,
    cidr: AclCidr.anyIpv4(),
    traffic: AclTraffic.tcpPort(3389),
    direction: TrafficDirection.INGRESS,
    ruleAction: Action.DENY,
  });
}

function addVpcLoopback80(prefix: string, nacl: NetworkAcl, vpc: Vpc) {
  nacl.addEntry(`${prefix}AllowOutboundToVpc`, {
    ruleNumber: 80,
    cidr: AclCidr.ipv4(vpc.vpcCidrBlock),
    traffic: AclTraffic.allTraffic(),
    direction: TrafficDirection.EGRESS,
    ruleAction: Action.ALLOW,
  });

  nacl.addEntry(`${prefix}AllowInboundFromVpc`, {
    ruleNumber: 80,
    cidr: AclCidr.ipv4(vpc.vpcCidrBlock),
    traffic: AclTraffic.allTraffic(),
    direction: TrafficDirection.INGRESS,
    ruleAction: Action.ALLOW,
  });
}

function allowEphemeralReturn200(prefix: string, nacl: NetworkAcl) {
  nacl.addEntry(`${prefix}AllowInboundEphemeralReturn`, {
    ruleNumber: 200,
    cidr: AclCidr.anyIpv4(),
    traffic: AclTraffic.tcpPortRange(1024, 65535),
    direction: TrafficDirection.INGRESS,
    ruleAction: Action.ALLOW,
  });
}

function allowHttpsOutbound100(prefix: string, nacl: NetworkAcl) {
  nacl.addEntry(`${prefix}AllowOutboundHttps`, {
    ruleNumber: 100,
    cidr: AclCidr.anyIpv4(),
    traffic: AclTraffic.tcpPort(443),
    direction: TrafficDirection.EGRESS,
    ruleAction: Action.ALLOW,
  });
}

function applyPublicRules(scope: Construct, vpc: Vpc) {
  const prefix = "Public";

  const publicNacl = new NetworkAcl(scope, `${prefix}Nacl`, {
    vpc,
    subnetSelection: { subnetType: SubnetType.PUBLIC },
  });

  addVpcLoopback80(prefix, publicNacl, vpc);
  addInboundDenies90to100(prefix, publicNacl);
  allowEphemeralReturn200(prefix, publicNacl);
  allowHttpsOutbound100(prefix, publicNacl);
}

function applyPrivateEgressRules(scope: Construct, vpc: Vpc) {
  const prefix = "PrivateEgress";

  const privateEgressNacl = new NetworkAcl(scope, `${prefix}Nacl`, {
    vpc,
    subnetSelection: { subnetType: SubnetType.PRIVATE_WITH_EGRESS },
  });

  addVpcLoopback80(prefix, privateEgressNacl, vpc);
  addInboundDenies90to100(prefix, privateEgressNacl);
  allowEphemeralReturn200(prefix, privateEgressNacl);
  allowHttpsOutbound100(prefix, privateEgressNacl);
}

function applyPrivateIsolatedRules(scope: Construct, vpc: Vpc) {
  const prefix = "PrivateIsolated";

  const privateIsolatedNacl = new NetworkAcl(scope, `${prefix}Nacl`, {
    vpc,
    subnetSelection: { subnetType: SubnetType.PRIVATE_ISOLATED },
  });

  addVpcLoopback80(prefix, privateIsolatedNacl, vpc);
  addInboundDenies90to100(prefix, privateIsolatedNacl);
}

// Enables VPC-wide flow logs. In development they go to the central
// cross-account log-delivery bucket plus a CloudWatch copy (3-month
// retention); everywhere else to the dedicated, KMS-encrypted in-account
// bucket.
function createFlowLogs(scope: Construct, vpc: IVpc) {
  const stack = Stack.of(scope);

  // Same resolution convention as stack.ts and the S3 constructs. Ephemeral
  // stages also resolve to development, but they never deploy the FlexCore
  // VPC, so this only matches the persistent development stack.
  const isDevelopment = env === Environment.development;

  const flowLogKey = new Key(scope, "FlowLogKey", {
    alias: "alias/flex-vpc-flow-logs-key",
    description: "KMS key for VPC flow log encryption",
    enableKeyRotation: true,
  });

  // Only grants the write path used by log delivery. Read access
  // (kms:Decrypt) is intentionally not granted to any role here - grant it to
  // a specific role in a follow-up once a reader (e.g. an investigator role
  // or Athena) is needed.
  flowLogKey.addToResourcePolicy(
    new PolicyStatement({
      sid: "AllowVpcFlowLogDelivery",
      effect: Effect.ALLOW,
      principals: [new ServicePrincipal("delivery.logs.amazonaws.com")],
      actions: ["kms:Encrypt", "kms:GenerateDataKey*", "kms:DescribeKey"],
      resources: ["*"],
      conditions: {
        StringEquals: { "aws:SourceAccount": stack.account },
        ArnLike: {
          "aws:SourceArn": stack.formatArn({ service: "logs", resource: "*" }),
        },
      },
    }),
  );

  // In development this bucket and key stay deployed but no longer receive
  // logs (the flow log is re-pointed at the cross-account bucket below).
  // They are deliberately not removed: the bucket holds a 365-day compliance
  // object lock, so CloudFormation could not destroy it before retention
  // expires.
  const { bucket } = new FlowLogBucket(scope, "FlowLogBucket", flowLogKey);

  vpc.addFlowLog("FlowLog", {
    destination: isDevelopment
      ? FlowLogDestination.toS3(
          Bucket.fromBucketArn(
            scope,
            "CentralLogDeliveryBucket",
            CENTRAL_LOG_DELIVERY_BUCKET_ARN,
          ),
          undefined,
          { fileFormat: FlowLogFileFormat.PLAIN_TEXT },
        )
      : FlowLogDestination.toS3(bucket, undefined, {
          fileFormat: FlowLogFileFormat.PLAIN_TEXT,
        }),
    trafficType: FlowLogTrafficType.ALL,
    maxAggregationInterval: FlowLogMaxAggregationInterval.ONE_MINUTE,
    logFormat: FLOW_LOG_FORMAT,
  });

  if (isDevelopment) {
    // Dedicated key (not the shared log-group key) so the EncryptLogGroups
    // aspect skips this log group - the aspect only fills in undefined keys -
    // while still carrying the grants flow-log delivery needs.
    const flowLogCloudWatchKey = new Key(scope, "FlowLogCloudWatchKey", {
      alias: "alias/flex-vpc-flow-logs-cloudwatch-key",
      description: "KMS key for VPC flow log CloudWatch log group encryption",
      enableKeyRotation: true,
    });

    flowLogCloudWatchKey.addToResourcePolicy(
      new PolicyStatement({
        sid: "AllowCloudWatchLogsUse",
        effect: Effect.ALLOW,
        principals: [
          new ServicePrincipal(`logs.${stack.region}.amazonaws.com`),
        ],
        actions: [
          "kms:Encrypt*",
          "kms:Decrypt*",
          "kms:ReEncrypt*",
          "kms:GenerateDataKey*",
          "kms:Describe*",
        ],
        resources: ["*"],
        conditions: {
          ArnLike: {
            "kms:EncryptionContext:aws:logs:arn": stack.formatArn({
              service: "logs",
              resource: "log-group",
              resourceName: "*",
              arnFormat: ArnFormat.COLON_RESOURCE_NAME,
            }),
          },
        },
      }),
    );

    const flowLogCloudWatchGroup = new LogGroup(
      scope,
      "FlowLogCloudWatchGroup",
      {
        logGroupName: `/vpc/flow-logs/${Environment.development}`,
        retention: RetentionDays.THREE_MONTHS,
        encryptionKey: flowLogCloudWatchKey,
      },
    );

    // vpc-flow-logs.amazonaws.com delivers through this role; grantWrite also
    // grants it the KMS use of the log group's CMK.
    const flowLogCloudWatchRole = new Role(scope, "FlowLogCloudWatchRole", {
      assumedBy: new ServicePrincipal("vpc-flow-logs.amazonaws.com"),
    });
    flowLogCloudWatchGroup.grantWrite(flowLogCloudWatchRole);

    vpc.addFlowLog("FlowLogToCloudWatch", {
      destination: FlowLogDestination.toCloudWatchLogs(
        flowLogCloudWatchGroup,
        flowLogCloudWatchRole,
      ),
      trafficType: FlowLogTrafficType.ALL,
      maxAggregationInterval: FlowLogMaxAggregationInterval.ONE_MINUTE,
      logFormat: FLOW_LOG_FORMAT,
    });
  }
}

export function createVpc(scope: Construct) {
  const vpc = new Vpc(scope, "Vpc", {
    ipAddresses: IpAddresses.cidr("10.0.0.0/16"),
    natGateways: 3,
    availabilityZones: ["eu-west-2a", "eu-west-2b", "eu-west-2c"],
    subnetConfiguration: [
      {
        name: "Public",
        subnetType: SubnetType.PUBLIC,
        cidrMask: 24,
      },
      {
        name: "PrivateEgress",
        subnetType: SubnetType.PRIVATE_WITH_EGRESS,
        cidrMask: 19,
      },
      {
        name: "PrivateIsolated",
        subnetType: SubnetType.PRIVATE_ISOLATED,
        cidrMask: 19,
      },
    ],
  });

  applyPublicRules(scope, vpc);
  applyPrivateEgressRules(scope, vpc);
  applyPrivateIsolatedRules(scope, vpc);
  createFlowLogs(scope, vpc);

  const privateEgress = new SecurityGroup(scope, "PrivateEgress", {
    vpc,
    description: "SecurityGroup with allow outbound",
    allowAllOutbound: true,
  });

  const privateIsolated = new SecurityGroup(scope, "PrivateIsolated", {
    vpc,
    description: "SecurityGroup with deny outbound",
    allowAllOutbound: false,
  });

  return {
    vpc,
    securityGroups: {
      privateEgress,
      privateIsolated,
    },
  };
}
