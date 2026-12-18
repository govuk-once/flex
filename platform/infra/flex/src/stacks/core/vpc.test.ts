import { App, Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { loadInfra, TEST_ACCOUNT } from "../../__tests__/load-infra";

// vpc.ts resolves the environment at import time via getEnvConfig(), so it is
// imported dynamically after stubbing STAGE, like stack.test.ts does.
const synthVpc = async (stage: string): Promise<Template> => {
  await loadInfra(stage);
  const { createVpc } = await import("./vpc");

  const stack = new Stack(new App(), `${stage}-FlexCore`, {
    env: { account: TEST_ACCOUNT, region: "eu-west-2" },
  });
  createVpc(stack);
  return Template.fromStack(stack);
};

interface NaclEntry {
  NetworkAclId: { Ref: string };
  CidrBlock: string;
  Egress: boolean;
  Protocol: number;
  RuleAction: string;
  RuleNumber: number;
  PortRange?: { From: number; To: number };
}

const ALL_PROTOCOLS = -1;
const TCP = 6;
const ANYWHERE = "0.0.0.0/0";

describe("VPC network ACLs", () => {
  let template: Template;

  const entriesFor = (tier: string): NaclEntry[] =>
    Object.values(template.findResources("AWS::EC2::NetworkAclEntry"))
      .map(({ Properties }) => Properties as NaclEntry)
      .filter(({ NetworkAclId }) => NetworkAclId.Ref.startsWith(`${tier}Nacl`));

  const internetAllows = (tier: string, direction: "in" | "out") =>
    entriesFor(tier).filter(
      ({ Egress, CidrBlock, RuleAction }) =>
        Egress === (direction === "out") &&
        CidrBlock === ANYWHERE &&
        RuleAction === "allow",
    );

  beforeAll(async () => {
    template = await synthVpc("development");
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it.each([{ tier: "Public" }, { tier: "PrivateEgress" }])(
    "the $tier NACL only lets traffic out to the internet on TCP 443",
    ({ tier }) => {
      expect(internetAllows(tier, "out")).toEqual([
        expect.objectContaining({
          Protocol: TCP,
          PortRange: { From: 443, To: 443 },
        }),
      ]);
    },
  );

  it.each([{ tier: "Public" }, { tier: "PrivateEgress" }])(
    "the $tier NACL only accepts internet return traffic on TCP ephemeral ports",
    ({ tier }) => {
      expect(internetAllows(tier, "in")).toEqual([
        expect.objectContaining({
          Protocol: TCP,
          PortRange: { From: 1024, To: 65535 },
        }),
      ]);
    },
  );

  it("the PrivateIsolated NACL allows no traffic to or from the internet", () => {
    expect(internetAllows("PrivateIsolated", "out")).toEqual([]);
    expect(internetAllows("PrivateIsolated", "in")).toEqual([]);
  });

  it.each([
    { tier: "Public" },
    { tier: "PrivateEgress" },
    { tier: "PrivateIsolated" },
  ])(
    "the $tier NACL only allows every protocol and port inside the VPC",
    ({ tier }) => {
      const allowAll = entriesFor(tier).filter(
        ({ Protocol, RuleAction }) =>
          Protocol === ALL_PROTOCOLS && RuleAction === "allow",
      );

      expect(allowAll).toHaveLength(2);
      expect(allowAll.map(({ CidrBlock }) => CidrBlock)).not.toContain(
        ANYWHERE,
      );
    },
  );
});

describe("VPC flow logs", () => {
  interface FlowLogProps {
    LogDestinationType: string;
    LogDestination?: unknown;
    TrafficType?: string;
    MaxAggregationInterval?: number;
    LogFormat?: string;
  }

  const findFlowLogs = (template: Template): FlowLogProps[] =>
    Object.values(template.findResources("AWS::EC2::FlowLog")).map(
      ({ Properties }) => Properties as FlowLogProps,
    );

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("outside development writes a single flow log to the in-account bucket", async () => {
    const template = await synthVpc("staging");
    const flowLogs = findFlowLogs(template);

    expect(flowLogs).toHaveLength(1);
    expect(flowLogs[0]).toEqual(
      expect.objectContaining({ LogDestinationType: "s3" }),
    );
    // In-account managed bucket: a reference, not a literal ARN.
    expect(typeof flowLogs[0]?.LogDestination).not.toBe("string");
    template.resourceCountIs("AWS::Logs::LogGroup", 0);
  });

  it("in development writes one flow log to the central cross-account bucket and one to CloudWatch with 3-month retention", async () => {
    const template = await synthVpc("development");
    const flowLogs = findFlowLogs(template);

    expect(flowLogs).toHaveLength(2);

    const s3FlowLog = flowLogs.find(
      ({ LogDestinationType }) => LogDestinationType === "s3",
    );
    // Cross-account bucket: a plain ARN, not a reference to a managed bucket.
    expect(s3FlowLog?.LogDestination).toEqual(expect.stringContaining("arn:"));
    // No BucketPolicy may be synthesized for the imported cross-account bucket.
    const bucketPolicies = Object.values(
      template.findResources("AWS::S3::BucketPolicy"),
    ).map(({ Properties }) => Properties as { Bucket: unknown });
    for (const { Bucket } of bucketPolicies) {
      expect(Bucket).not.toBe(s3FlowLog?.LogDestination);
    }

    const cloudWatchFlowLog = flowLogs.find(
      ({ LogDestinationType }) => LogDestinationType === "cloud-watch-logs",
    );
    expect(cloudWatchFlowLog).toBeDefined();

    template.hasResourceProperties("AWS::Logs::LogGroup", {
      LogGroupName: "/vpc/flow-logs/development",
      RetentionInDays: 90,
    });
    template.resourceCountIs("AWS::Logs::LogGroup", 1);
    // CMK-encrypted (the EncryptLogGroups aspect must not be what does it).
    const logGroups = Object.values(
      template.findResources("AWS::Logs::LogGroup"),
    ).map(
      ({ Properties }) =>
        Properties as { LogGroupName: string; KmsKeyId?: unknown },
    );
    expect(logGroups[0]?.KmsKeyId).toBeDefined();
  });

  // Every field available up to VPC Flow Logs version 5 (the default fields
  // are version 2), which the threat-detection team requires.
  const V5_FIELDS = [
    "version",
    "account-id",
    "interface-id",
    "srcaddr",
    "dstaddr",
    "srcport",
    "dstport",
    "protocol",
    "packets",
    "bytes",
    "start",
    "end",
    "action",
    "log-status",
    "vpc-id",
    "subnet-id",
    "instance-id",
    "tcp-flags",
    "type",
    "pkt-srcaddr",
    "pkt-dstaddr",
    "region",
    "az-id",
    "sublocation-type",
    "sublocation-id",
    "pkt-src-aws-service",
    "pkt-dst-aws-service",
    "flow-direction",
    "traffic-path",
  ];

  it.each(["development", "staging"])(
    "the %s flow logs record every field up to version 5 and nothing newer",
    async (stage) => {
      const template = await synthVpc(stage);

      for (const flowLog of findFlowLogs(template)) {
        const fields = (flowLog.LogFormat ?? "").match(/\$\{([a-z0-9-]+)\}/g);

        expect(fields).toHaveLength(V5_FIELDS.length);
        expect(fields).toEqual(
          expect.arrayContaining(V5_FIELDS.map((field) => `\${${field}}`)),
        );
      }
    },
  );

  it.each(["development", "staging"])(
    "the %s flow logs record all traffic aggregated every minute",
    async (stage) => {
      const template = await synthVpc(stage);

      for (const flowLog of findFlowLogs(template)) {
        expect(flowLog).toEqual(
          expect.objectContaining({
            TrafficType: "ALL",
            MaxAggregationInterval: 60,
          }),
        );
        expect(flowLog.LogFormat).toContain("${version}");
      }
    },
  );
});
