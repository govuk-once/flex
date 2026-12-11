import { Stack } from "aws-cdk-lib";
import { AccessLogField, AccessLogFormat } from "aws-cdk-lib/aws-apigateway";
import { type IKey, Key } from "aws-cdk-lib/aws-kms";
import { StringParameter } from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

import { ENV_KEYS } from "../ssm-keys";

export const LOG_GROUP_KEY_ID = "LogGroupKey";

export function resolveLogGroupEncryptionKey(scope: Construct): IKey {
  const stack = Stack.of(scope);
  const existing = stack.node.tryFindChild(LOG_GROUP_KEY_ID);
  if (existing) return existing as IKey;

  const keyArn = StringParameter.valueForStringParameter(
    stack,
    ENV_KEYS.LogGroupKeyArn,
  );
  return Key.fromKeyArn(stack, LOG_GROUP_KEY_ID, keyArn);
}

export function apiAccessLogFormat(): AccessLogFormat {
  return AccessLogFormat.custom(
    JSON.stringify({
      requestId: AccessLogField.contextRequestId(),
      ip: AccessLogField.contextIdentitySourceIp(),
      user: AccessLogField.contextIdentityUser(),
      caller: AccessLogField.contextIdentityCaller(),
      requestTime: AccessLogField.contextRequestTime(),
      httpMethod: AccessLogField.contextHttpMethod(),
      resourcePath: AccessLogField.contextResourcePath(),
      status: AccessLogField.contextStatus(),
      protocol: AccessLogField.contextProtocol(),
      responseLength: AccessLogField.contextResponseLength(),
      errorResponseType: AccessLogField.contextErrorResponseType(),
      xrayTraceId: AccessLogField.contextXrayTraceId(),
    }),
  );
}
