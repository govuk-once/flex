import { App, ArnFormat, type CfnElement, Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { MockIntegration, RestApi } from "aws-cdk-lib/aws-apigateway";
import { describe, expect, it } from "vitest";

import {
  apiGatewayExecutionLogGroupsArn,
  createPermissionsBoundary,
} from "./createPermissionsBoundary";

interface PolicyStatementJson {
  Sid?: string;
  Effect: string;
  Action: string | string[];
  Resource: unknown;
}

interface PolicyResource {
  Properties: {
    PolicyDocument: {
      Statement: PolicyStatementJson[];
    };
  };
}

const LOG_GROUP_ACTIONS = [
  "logs:CreateLogGroup",
  "logs:PutRetentionPolicy",
  "logs:DeleteRetentionPolicy",
];

function synthesiseBoundary(
  options?: Parameters<typeof createPermissionsBoundary>[3],
) {
  const app = new App();
  const stack = new Stack(app, "TestStack");
  const api = new RestApi(stack, "Api");
  api.root.addMethod("GET", new MockIntegration());

  const policy = createPermissionsBoundary(stack, "Boundary", api, options);
  const logicalId = stack.getLogicalId(policy.node.defaultChild as CfnElement);
  const boundary = Template.fromStack(stack).findResources(
    "AWS::IAM::ManagedPolicy",
  )[logicalId] as PolicyResource;

  return {
    statements: boundary.Properties.PolicyDocument.Statement,
    privateApiArn: stack.resolve(
      api.arnForExecuteApi("*", "/*", "*"),
    ) as unknown,
    executionLogGroupsArn: stack.resolve(
      apiGatewayExecutionLogGroupsArn(stack),
    ) as unknown,
    logRetentionLogGroupArn: stack.resolve(
      stack.formatArn({
        service: "logs",
        resource: "log-group",
        resourceName: "/aws/lambda/*LogRetention*",
        arnFormat: ArnFormat.COLON_RESOURCE_NAME,
      }),
    ) as unknown,
  };
}

function logsStatements(statements: PolicyStatementJson[]) {
  return statements.filter(({ Action }) =>
    [Action].flat().some((action) => action.startsWith("logs:")),
  );
}

describe("createPermissionsBoundary", () => {
  const { statements, privateApiArn } = synthesiseBoundary();

  it.each([
    { sid: "DenyDirectLambdaInvoke", action: "lambda:InvokeFunction" },
    { sid: "DenyIamActions", action: "iam:*" },
    {
      sid: "DenyLambdaReconfig",
      action: [
        "lambda:CreateFunction",
        "lambda:UpdateFunctionConfiguration",
        "lambda:UpdateFunctionCode",
        "lambda:AddPermission",
      ],
    },
  ])("$sid denies on every resource without conditions", ({ sid, action }) => {
    expect(statements.filter(({ Sid }) => Sid === sid)).toEqual([
      { Sid: sid, Effect: "Deny", Action: action, Resource: "*" },
    ]);
  });

  it("allows execute-api:Invoke on the private API only", () => {
    expect(
      statements.filter(({ Action }) =>
        [Action].flat().some((action) => action.startsWith("execute-api:")),
      ),
    ).toEqual([
      {
        Sid: "AllowFlexPrivateApiInvoke",
        Effect: "Allow",
        Action: "execute-api:Invoke",
        Resource: privateApiArn,
      },
    ]);
  });

  it("allows sts:AssumeRole on IAM roles only", () => {
    expect(
      statements.filter(({ Action }) =>
        [Action].flat().some((action) => action.startsWith("sts:")),
      ),
    ).toEqual([
      {
        Sid: "AllowAssumeRole",
        Effect: "Allow",
        Action: "sts:AssumeRole",
        Resource: {
          "Fn::Join": [
            "",
            ["arn:", { Ref: "AWS::Partition" }, ":iam::*:role/*"],
          ],
        },
      },
    ]);
  });

  it("lets Lambda roles write logs but not create log groups or change retention", () => {
    expect(logsStatements(statements)).toEqual([
      {
        Sid: "AllowLambdaBasicExecution",
        Effect: "Allow",
        Action: ["logs:CreateLogStream", "logs:PutLogEvents"],
        Resource: "*",
      },
    ]);
  });
});

describe("createPermissionsBoundary with API Gateway execution logs", () => {
  const { statements, executionLogGroupsArn, logRetentionLogGroupArn } =
    synthesiseBoundary({ apiGatewayExecutionLogs: true });

  it("allows creating log groups and setting retention on the execution and LogRetention log groups only", () => {
    expect(
      logsStatements(statements).filter(({ Action }) =>
        [Action].flat().some((action) => LOG_GROUP_ACTIONS.includes(action)),
      ),
    ).toEqual([
      {
        Sid: "AllowApiGatewayExecutionLogGroups",
        Effect: "Allow",
        Action: LOG_GROUP_ACTIONS,
        Resource: [executionLogGroupsArn, logRetentionLogGroupArn],
      },
    ]);
  });
});
