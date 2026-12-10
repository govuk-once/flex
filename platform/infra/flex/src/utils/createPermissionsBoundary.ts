import { ArnFormat, Stack } from "aws-cdk-lib";
import type { IRestApi } from "aws-cdk-lib/aws-apigateway";
import { Effect, ManagedPolicy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";

import { applyCheckovSkips } from "./applyCheckovSkip";

/**
 * The ARN of every API Gateway execution log group in the scope's account and region.
 * API Gateway creates these groups itself, through the account's CloudWatch role, so
 * the platform can't create them up front.
 */
export function apiGatewayExecutionLogGroupsArn(scope: Construct): string {
  return logGroupArn(scope, "API-Gateway-Execution-Logs_*");
}

function logGroupArn(scope: Construct, logGroupName: string): string {
  return Stack.of(scope).formatArn({
    service: "logs",
    resource: "log-group",
    resourceName: logGroupName,
    arnFormat: ArnFormat.COLON_RESOURCE_NAME,
  });
}

interface PermissionsBoundaryOptions {
  /**
   * Allow the roles that manage API Gateway execution log groups: API Gateway's
   * CloudWatch role creates them, and CDK's LogRetention provider creates them and sets
   * their retention. Only the stack that owns the REST APIs needs this.
   */
  readonly apiGatewayExecutionLogs?: boolean;
}

/**
 * Creates an IAM Managed Policy for use as a permissions boundary on Domain Service and Service Gateway Lambda function roles.
 * This policy includes the baseline permissions required for Lambda execution, allows invoking the Flex private API, and denies
 * direct invocation of Lambda functions to enforce the use of API Gateway.
 *
 * @param scope The scope in which to define this construct.
 * @param id The scoped construct ID.
 * @param privateApi The Flex private API to which Lambda functions are allowed to invoke.
 * @param options Extra permissions for roles in the stack that aren't Flex Lambda roles.
 * @returns The created ManagedPolicy.
 */
export function createPermissionsBoundary(
  scope: Construct,
  id: string,
  privateApi: IRestApi,
  { apiGatewayExecutionLogs = false }: PermissionsBoundaryOptions = {},
): ManagedPolicy {
  const policy = new ManagedPolicy(scope, id, {
    description:
      "Permissions boundary for Flex Domain Service and Service Gateway Lambda roles. Denies lambda:InvokeFunction and restricts execute-api:Invoke to the Flex private API.",
    statements: [
      // Writing to a log group is all a Flex function needs. Each one has a log group
      // that CDK creates, with its retention set, so none can create a log group or
      // change its retention.
      new PolicyStatement({
        sid: "AllowLambdaBasicExecution",
        effect: Effect.ALLOW,
        actions: ["logs:CreateLogStream", "logs:PutLogEvents"],
        resources: ["*"],
      }),
      ...(apiGatewayExecutionLogs
        ? [
            // CDK's LogRetention function also creates its own log group, and sets
            // its retention, the first time it runs.
            new PolicyStatement({
              sid: "AllowApiGatewayExecutionLogGroups",
              effect: Effect.ALLOW,
              actions: [
                "logs:CreateLogGroup",
                "logs:PutRetentionPolicy",
                "logs:DeleteRetentionPolicy",
              ],
              resources: [
                apiGatewayExecutionLogGroupsArn(scope),
                logGroupArn(scope, "/aws/lambda/*LogRetention*"),
              ],
            }),
          ]
        : []),
      new PolicyStatement({
        sid: "AllowXRayTracing",
        effect: Effect.ALLOW,
        actions: ["xray:PutTraceSegments", "xray:PutTelemetryRecords"],
        resources: ["*"],
      }),
      // Required for Lambdas with VPC configuration
      new PolicyStatement({
        sid: "AllowVpcNetworking",
        effect: Effect.ALLOW,
        actions: [
          "ec2:CreateNetworkInterface",
          "ec2:DescribeNetworkInterfaces",
          "ec2:DeleteNetworkInterface",
          "ec2:AssignPrivateIpAddresses",
          "ec2:UnassignPrivateIpAddresses",
        ],
        resources: ["*"],
      }),
      // We need these for the platform constructs to be able to grant permissions for secrets, parameters and KMS keys.
      new PolicyStatement({
        sid: "AllowServiceIntegrations",
        effect: Effect.ALLOW,
        actions: [
          "secretsmanager:GetSecretValue",
          "secretsmanager:DescribeSecret",
          "ssm:GetParameter",
          "ssm:GetParameters",
          "ssm:DeleteParameter",
          "ssm:DescribeParameters",
          "ssm:GetParameterHistory",
          "ssm:PutParameter",
          "kms:Decrypt",
        ],
        resources: ["*"],
      }),
      // Gateways assume roles in other accounts, so the account stays open. The resource is
      // limited to IAM roles; identity-based policies name the exact role ARNs.
      new PolicyStatement({
        sid: "AllowAssumeRole",
        effect: Effect.ALLOW,
        actions: ["sts:AssumeRole"],
        resources: [`arn:${Stack.of(scope).partition}:iam::*:role/*`],
      }),
      // execute-api:Invoke is restricted to the Flex private API gateway only.
      // Inline policies further scope this down to specific routes and methods.
      new PolicyStatement({
        sid: "AllowFlexPrivateApiInvoke",
        effect: Effect.ALLOW,
        actions: ["execute-api:Invoke"],
        resources: [privateApi.arnForExecuteApi("*", "/*", "*")],
      }),
      new PolicyStatement({
        sid: "DenyDirectLambdaInvoke",
        effect: Effect.DENY,
        actions: ["lambda:InvokeFunction"],
        resources: ["*"],
      }),
      new PolicyStatement({
        sid: "DenyIamActions",
        effect: Effect.DENY,
        actions: ["iam:*"],
        resources: ["*"],
      }),
      new PolicyStatement({
        sid: "DenyLambdaReconfig",
        effect: Effect.DENY,
        actions: [
          "lambda:CreateFunction",
          "lambda:UpdateFunctionConfiguration",
          "lambda:UpdateFunctionCode",
          "lambda:AddPermission",
        ],
        resources: ["*"],
      }),
    ],
  });

  // Suppress Checkov checks that flag broad resource scopes in this permissions boundary.
  // A permissions boundary intentionally uses wildcard resources to define the maximum
  // permissions allowed.
  applyCheckovSkips(policy, [
    {
      id: "CKV_AWS_108",
      comment:
        "Permissions boundary: secretsmanager:GetSecretValue on * is intentional; identity-based policies constrain the actual scope.",
    },
    {
      id: "CKV_AWS_111",
      comment:
        "Permissions boundary: write actions on * are required for Lambda execution baseline; identity-based policies constrain the actual scope.",
    },
  ]);

  return policy;
}
