import { Duration } from "aws-cdk-lib";
import {
  Alarm,
  ComparisonOperator,
  Metric,
  Stats,
  TreatMissingData,
} from "aws-cdk-lib/aws-cloudwatch";
import { Construct } from "constructs";

import { withAlarmSuffix } from "./alarm-annotations";
import { BaseAlarmsProps } from "./types";

export interface ShieldAlarmsProps extends BaseAlarmsProps {
  readonly resourceArn: string;
}

export class ShieldAlarms extends Construct {
  public readonly ddosDetectedAlarm: Alarm;
  public readonly ddosAttackRequestsPerSecondAlarm: Alarm;

  constructor(scope: Construct, id: string, props: ShieldAlarmsProps) {
    super(scope, id);

    const {
      resourceArn,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
      alarmNamePrefix,
    } = props;

    const dimensions = { ResourceArn: resourceArn };

    // The -v2 alarm names replace alarms that were deleted outside
    // CloudFormation, so CloudFormation creates new alarms instead of updating
    // ones that no longer exist. Changing the logical ID instead would not
    // work: global.ts pins it, and a new logical ID with the same alarm name
    // has CloudFormation delete the alarm it just created during cleanup
    this.ddosDetectedAlarm = new Alarm(this, "DDoSDetected", {
      alarmName: withAlarmSuffix(
        `${alarmNamePrefix}-ddos-detected-v2`,
        criticalAlarmNameSuffix,
      ),
      alarmDescription:
        "Critical: UNDER ATTACK: Shield Advanced has detected a DDoS attack against the CloudFront distribution.",
      metric: new Metric({
        namespace: "AWS/DDoSProtection",
        metricName: "DDoSDetected",
        dimensionsMap: dimensions,
        statistic: Stats.MAXIMUM,
        period: Duration.minutes(1),
      }),
      threshold: 0,
      evaluationPeriods: 1,
      comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: TreatMissingData.NOT_BREACHING,
    });
    this.ddosDetectedAlarm.addAlarmAction(criticalAction);

    this.ddosAttackRequestsPerSecondAlarm = new Alarm(
      this,
      "DDoSAttackRequestsPerSecond",
      {
        alarmName: `${alarmNamePrefix}-ddos-attack-requests-per-second-v2`,
        alarmDescription:
          "Warning: Shield Advanced is reporting layer 7 attack request volume against the CloudFront distribution",
        metric: new Metric({
          namespace: "AWS/DDoSProtection",
          metricName: "DDoSAttackRequestsPerSecond",
          dimensionsMap: dimensions,
          statistic: Stats.MAXIMUM,
          period: Duration.minutes(1),
        }),
        threshold: 0,
        evaluationPeriods: 1,
        comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
        treatMissingData: TreatMissingData.NOT_BREACHING,
      },
    );
    this.ddosAttackRequestsPerSecondAlarm.addAlarmAction(warningAction);
  }
}
