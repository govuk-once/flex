import { App, Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, it } from "vitest";

import { createVpc } from "./vpc";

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

  beforeAll(() => {
    const stack = new Stack(new App(), "TestStack", {
      env: { account: "123456789012", region: "eu-west-2" },
    });
    createVpc(stack);
    template = Template.fromStack(stack);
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
