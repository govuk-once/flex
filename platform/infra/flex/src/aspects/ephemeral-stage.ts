import { IAspect, RemovalPolicy } from "aws-cdk-lib";
import { CfnAlarm, CfnCompositeAlarm } from "aws-cdk-lib/aws-cloudwatch";
import { CfnKey } from "aws-cdk-lib/aws-kms";
import { CfnLogGroup } from "aws-cdk-lib/aws-logs";
import { IConstruct } from "constructs";

/** The shortest waiting period KMS allows before it deletes a key */
const KEY_PENDING_WINDOW_DAYS = 7;

/**
 * KMS keys default to RETAIN, we need to explicitly remove them for
 * ephemeral environments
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
 * Log groups default to RETAIN, we need to explicitly remove them for
 * ephemeral environments.
 */
export class DestroyEphemeralLogGroups implements IAspect {
  public visit(node: IConstruct): void {
    if (node instanceof CfnLogGroup) {
      node.applyRemovalPolicy(RemovalPolicy.DESTROY);
    }
  }
}

/**
 * We don't need alarms in ephemeral envs
 */
export class OmitEphemeralAlarms implements IAspect {
  public visit(node: IConstruct): void {
    if (node instanceof CfnAlarm || node instanceof CfnCompositeAlarm) {
      node.node.scope?.node.tryRemoveChild(node.node.id);
    }
  }
}
