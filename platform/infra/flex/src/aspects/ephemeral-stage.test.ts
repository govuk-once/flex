import { Aspects, Duration, Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import {
  Alarm,
  AlarmRule,
  AlarmState,
  CompositeAlarm,
  Metric,
} from "aws-cdk-lib/aws-cloudwatch";
import { Key } from "aws-cdk-lib/aws-kms";
import { LogGroup } from "aws-cdk-lib/aws-logs";
import { Topic } from "aws-cdk-lib/aws-sns";
import { describe, expect, it } from "vitest";

import {
  createAlarmActions,
  createTestStack,
} from "../__tests__/alarm-actions";
import {
  DestroyEphemeralKeys,
  DestroyEphemeralLogGroups,
  OmitEphemeralAlarms,
} from "./ephemeral-stage";

function alarm(stack: Stack, id: string) {
  return new Alarm(stack, id, {
    metric: new Metric({
      namespace: "AWS/Lambda",
      metricName: "Errors",
      period: Duration.minutes(5),
    }),
    threshold: 1,
    evaluationPeriods: 1,
  });
}

function synthesise(stack: Stack) {
  return Template.fromStack(stack).toJSON() as {
    Resources: Record<string, { Type: string }>;
  };
}

describe("DestroyEphemeralKeys", () => {
  it("deletes keys with the shortest pending window", () => {
    const stack = createTestStack();
    new Key(stack, "LogGroupKey", { enableKeyRotation: true });
    Aspects.of(stack).add(new DestroyEphemeralKeys());

    const keys = Template.fromStack(stack).findResources("AWS::KMS::Key");

    const [key] = Object.values(keys) as {
      DeletionPolicy?: string;
      UpdateReplacePolicy?: string;
      Properties: { PendingWindowInDays?: number };
    }[];

    expect(key?.DeletionPolicy).toBe("Delete");
    expect(key?.UpdateReplacePolicy).toBe("Delete");
    expect(key?.Properties.PendingWindowInDays).toBe(7);
  });
});

describe("DestroyEphemeralLogGroups", () => {
  it("deletes log groups with their stack", () => {
    const stack = createTestStack();
    new LogGroup(stack, "FunctionLogGroup");
    Aspects.of(stack).add(new DestroyEphemeralLogGroups());

    const groups = Template.fromStack(stack).findResources(
      "AWS::Logs::LogGroup",
    );
    const [group] = Object.values(groups) as {
      DeletionPolicy?: string;
      UpdateReplacePolicy?: string;
    }[];

    expect(group?.DeletionPolicy).toBe("Delete");
    expect(group?.UpdateReplacePolicy).toBe("Delete");
  });
});

describe("OmitEphemeralAlarms", () => {
  it("removes alarms and the composite alarms that read them", () => {
    const stack = createTestStack();
    const { warningAction } = createAlarmActions(stack);

    const short = alarm(stack, "ShortWindow");
    const long = alarm(stack, "LongWindow");
    short.addAlarmAction(warningAction);
    new CompositeAlarm(stack, "Composite", {
      alarmRule: AlarmRule.allOf(
        AlarmRule.fromAlarm(short, AlarmState.ALARM),
        AlarmRule.fromAlarm(long, AlarmState.ALARM),
      ),
    }).addAlarmAction(warningAction);
    new Topic(stack, "Unrelated");

    Aspects.of(stack).add(new OmitEphemeralAlarms());
    const { Resources } = synthesise(stack);

    const types = Object.values(Resources).map((r) => r.Type);
    expect(types).not.toContain("AWS::CloudWatch::Alarm");
    expect(types).not.toContain("AWS::CloudWatch::CompositeAlarm");
    // Everything else is kept, and nothing points at a removed alarm
    expect(types.filter((t) => t === "AWS::SNS::Topic")).toHaveLength(3);
    expect(JSON.stringify(Resources)).not.toMatch(
      /ShortWindow|LongWindow|Composite/,
    );
  });
});
