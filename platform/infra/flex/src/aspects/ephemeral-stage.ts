import { IAspect, RemovalPolicy } from "aws-cdk-lib";
import { CfnAlarm, CfnCompositeAlarm } from "aws-cdk-lib/aws-cloudwatch";
import { CfnKey } from "aws-cdk-lib/aws-kms";
import { CfnLogGroup } from "aws-cdk-lib/aws-logs";
import { IConstruct } from "constructs";

/** The shortest waiting period KMS allows before it deletes a key */
const KEY_PENDING_WINDOW_DAYS = 7;

/**
 * KMS keys default to RETAIN, so every torn-down ephemeral stage used to
 * leave its keys behind at $1 a month each. Ephemeral stages delete them.
 */
export class DestroyEphemeralKeys implements IAspect {
  public visit(node: IConstruct): void {
    if (node instanceof CfnKey) {
      node.applyRemovalPolicy(RemovalPolicy.DESTROY);
      node.pendingWindowInDays = KEY_PENDING_WINDOW_DAYS;
    }
  }
}

/**
 * Log groups default to RETAIN, so every torn-down ephemeral stage used to
 * leave ~60 behind. Each one is re-checked daily by AWS Config rules and
 * keeps its KMS key alive. Ephemeral stages delete them, with their logs.
 */
export class DestroyEphemeralLogGroups implements IAspect {
  public visit(node: IConstruct): void {
    if (node instanceof CfnLogGroup) {
      node.applyRemovalPolicy(RemovalPolicy.DESTROY);
    }
  }
}

/**
 * Nobody acts on alarms in an ephemeral stage, but each one is billed by the
 * metric for as long as the stage exists. Composite alarms are removed with
 * the alarms they read, so nothing is left referencing a removed alarm.
 */
export class OmitEphemeralAlarms implements IAspect {
  public visit(node: IConstruct): void {
    if (node instanceof CfnAlarm || node instanceof CfnCompositeAlarm) {
      node.node.scope?.node.tryRemoveChild(node.node.id);
    }
  }
}
