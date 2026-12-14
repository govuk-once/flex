import type { ValidatedGatewayConfig } from "@flex/service-gateway";
import { Environment, getEnvConfig } from "@flex/utils";
import { ArnFormat, CfnOutput, Duration } from "aws-cdk-lib";
import type { IResource } from "aws-cdk-lib/aws-apigateway";
import {
  AccessLogFormat,
  AuthorizationType,
  CfnRestApi,
  EndpointType,
  LogGroupLogDestination,
  MethodLoggingLevel,
  MockIntegration,
  ResponseType,
  RestApi,
} from "aws-cdk-lib/aws-apigateway";
import {
  AnyPrincipal,
  Effect,
  PermissionsBoundary,
  PolicyDocument,
  PolicyStatement,
} from "aws-cdk-lib/aws-iam";
import { FunctionUrlAuthType, Runtime } from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import { LogGroup, LogRetention, RetentionDays } from "aws-cdk-lib/aws-logs";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { CfnWebACL, CfnWebACLAssociation } from "aws-cdk-lib/aws-wafv2";
import type { Construct } from "constructs";

import { BaseStack } from "../base";
import { importAlarmActions } from "../constructs/alarms/actions";
import { CRITICAL_ALARM_ANNOTATION } from "../constructs/alarms/alarm-annotations";
import { ApiGatewayAlarms } from "../constructs/alarms/api-gateway";
import { AuthFailureAlarms } from "../constructs/alarms/auth-failure";
import { JourneyAlarms } from "../constructs/alarms/journeys";
import type { AlarmActionProps } from "../constructs/alarms/types";
import { WafAlarms } from "../constructs/alarms/waf";
import { FlexPrivateEgressFunction } from "../constructs/lambda/flex-private-egress-function";
import { WafRequestLogging } from "../constructs/waf/WafRequestLogging";
import { ENV_KEYS, STAGE_KEYS } from "../ssm-keys";
import { applyCheckovSkip } from "../utils/applyCheckovSkip";
import { getAuthorizerParameterKeys } from "../utils/auth-parameters";
import { createServiceGateway } from "../utils/create-service-gateway";
import { createPermissionsBoundary } from "../utils/createPermissionsBoundary";
import { getPlatformEntry } from "../utils/getEntry";

const { env, persistent, stage } = getEnvConfig();

const STAGE_NAME = "prod";

interface RouteBinding {
  readonly method: string;
  readonly path: string;
}

export class FlexPlatformStack extends BaseStack {
  public readonly privateRouteBindings: readonly RouteBinding[];

  #createStubJwksService() {
    const jwksEndpointStubFunction = new NodejsFunction(
      this,
      "JwksEndpointStubFunction",
      {
        entry: getPlatformEntry("auth", "functions/jwks-endpoint.ts"),
        runtime: Runtime.NODEJS_24_X,
        handler: "handler",
      },
    );

    const accountNumber = process.env.CDK_DEFAULT_ACCOUNT;
    if (accountNumber === undefined) {
      throw new Error("Account number undefined");
    }

    /**
     * Note:
     * - Keeping ARN hard coded as this is the only env this secret is kept in
     */
    jwksEndpointStubFunction.addToRolePolicy(
      new PolicyStatement({
        actions: ["secretsmanager:GetSecretValue"],
        resources: [
          `arn:aws:secretsmanager:eu-west-2:${accountNumber}:secret:/development/flex-secret/auth/e2e/private_jwk-*`,
        ],
      }),
    );

    const jwksEndpointStubFunctionUrl = jwksEndpointStubFunction.addFunctionUrl(
      {
        authType: FunctionUrlAuthType.NONE,
      },
    );
    applyCheckovSkip(
      jwksEndpointStubFunctionUrl,
      "CKV_AWS_258",
      "JWKS endpoint must be publicly accessible for JWT signature verification",
    );

    return jwksEndpointStubFunctionUrl.url;
  }

  #createAuthorizerFunction({
    userPoolId,
    clientId,
    jwksUri,
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: {
    userPoolId: string;
    clientId: string;
    jwksUri: string;
  } & AlarmActionProps) {
    const vpc = this.importVpc(ENV_KEYS.Vpc);
    const privateEgressSg = this.importSecurityGroup(ENV_KEYS.SgPrivateEgress);

    return new FlexPrivateEgressFunction(this, "AuthorizerFunction", {
      entry: getPlatformEntry("auth", "handler.ts"),
      timeout: Duration.seconds(10),
      environment: {
        USERPOOL_ID: userPoolId,
        CLIENT_ID: clientId,
        JWKS_URI: jwksUri,
      },
      privateEgressSg,
      vpc,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });
  }

  #getAuthorizerFunction({
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: AlarmActionProps) {
    const parameterKeys = getAuthorizerParameterKeys();
    const clientId = this.import(parameterKeys.clientId);
    const userPoolId = this.import(parameterKeys.userPoolId);

    // Only in the development env we stub the JWKS service
    const jwksUri =
      env === Environment.development
        ? this.#createStubJwksService()
        : `https://cognito-idp.eu-west-2.amazonaws.com/${userPoolId}/.well-known/jwks.json`;

    return this.#createAuthorizerFunction({
      clientId,
      userPoolId,
      jwksUri,
      criticalAction,
      warningAction,
    });
  }

  #createRestApi({
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: AlarmActionProps) {
    const accessLogGroup = new LogGroup(this, "ApiAccessLogs", {
      retention: RetentionDays.ONE_YEAR,
    });

    const restApi = new RestApi(this, "Api", {
      description: "Central API Gateway for the Flex Platform",
      deployOptions: {
        tracingEnabled: true,
        metricsEnabled: true,
        stageName: STAGE_NAME,
        loggingLevel: MethodLoggingLevel.ERROR,
        dataTraceEnabled: false,
        accessLogDestination: new LogGroupLogDestination(accessLogGroup),
        accessLogFormat: AccessLogFormat.jsonWithStandardFields({
          httpMethod: true,
          ip: true,
          protocol: true,
          requestTime: true,
          resourcePath: true,
          responseLength: true,
          status: true,
          user: true,
          caller: true,
        }),
      },
      endpointConfiguration: {
        types: [EndpointType.REGIONAL],
      },
    });
    applyCheckovSkip(
      restApi.deploymentStage,
      "CKV_AWS_120",
      "Disabled for now and will renable when caching strategy is defined",
    );

    new LogRetention(this, "ApiExecutionLogsRetention", {
      logGroupName: `API-Gateway-Execution-Logs_${restApi.restApiId}/${STAGE_NAME}`,
      retention: RetentionDays.ONE_YEAR,
    });

    const cfnApi = restApi.node.defaultChild as CfnRestApi;
    cfnApi.endpointAccessMode = "BASIC";
    cfnApi.securityPolicy = "SecurityPolicy_TLS13_1_2_2021_06";

    const healthEndpoint = restApi.root
      .addResource("health")
      .addMethod("GET", new MockIntegration());

    applyCheckovSkip(
      healthEndpoint,
      "CKV_AWS_59",
      "Ignored as this is a health endpoint only. Plus an endpoint is required to deploy the REST API",
    );

    const appRoot = restApi.root.addResource("app");

    restApi.addGatewayResponse("Unauthorized", {
      type: ResponseType.UNAUTHORIZED,
      statusCode: "401",
      templates: {
        "application/json": '{"message": "Unauthorized", "type": "auth_error"}',
      },
    });

    restApi.addGatewayResponse("AccessDenied", {
      type: ResponseType.ACCESS_DENIED,
      statusCode: "403",
      templates: {
        "application/json": '{"message": "Unauthorized", "type": "auth_error"}',
      },
    });

    new ApiGatewayAlarms(this, "GatewayAlarms", {
      alarmNamePrefix: `${stage}-apigw`,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
      api: restApi,
    });

    new AuthFailureAlarms(this, "AuthFailureAlarms", {
      alarmNamePrefix: `${stage}-apigw`,
      accessLogGroup,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });

    new JourneyAlarms(this, "JourneyAlarms", {
      alarmNamePrefix: `${stage}-journey`,
      accessLogGroup,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });

    return {
      restApi,
      appRoot,
    };
  }

  #createServiceGateways(
    gatewaysResource: IResource,
    serviceGatewayConfigs: readonly ValidatedGatewayConfig[],
    {
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    }: AlarmActionProps,
  ) {
    if (serviceGatewayConfigs.length === 0) return [];

    const vpc = this.importVpc(ENV_KEYS.Vpc);
    const securityGroups = {
      isolated: this.importSecurityGroup(ENV_KEYS.SgPrivateIsolated),
      private: this.importSecurityGroup(ENV_KEYS.SgPrivateEgress),
    };

    return serviceGatewayConfigs.map((config) =>
      createServiceGateway(this, {
        config,
        vpc,
        securityGroups,
        gatewaysResource,
        importValue: (key) => this.import(key),
        criticalAction,
        criticalAlarmNameSuffix,
        warningAction,
      }),
    );
  }

  #createPrivateRestApi({
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: AlarmActionProps) {
    const apiGatewayEndpoint = this.importInterfaceVpcEndpoint(
      ENV_KEYS.VpcEApiGateway,
    );
    const accessLogGroup = new LogGroup(this, "AccessLogGroup", {
      retention: RetentionDays.ONE_YEAR,
    });

    const privateGateway = new RestApi(this, "PrivateGateway", {
      description:
        "Private API Gateway - Internal service-to-service and domain-to-gateway routing",
      policy: new PolicyDocument({
        statements: [
          // Deny everything that doesn't arrive through the VPC interface endpoint.
          // No explicit Allow is present — for same-account principals this means
          // the IAM policy becomes the sole gate. Callers must have
          // execute-api:Invoke on the specific route ARN in their IAM role.
          new PolicyStatement({
            effect: Effect.DENY,
            principals: [new AnyPrincipal()],
            actions: ["execute-api:Invoke"],
            // Full ARN with a wildcard API ID rather than the `execute-api:/*`
            // shorthand. API Gateway stores the shorthand expanded, which
            // CloudFormation reports as permanent drift. A resource policy only
            // applies to its own API, so `*` here still means this API only.
            resources: [
              this.formatArn({
                service: "execute-api",
                resource: "*",
                resourceName: "*",
                arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
              }),
            ],
            conditions: {
              StringNotEquals: {
                "aws:SourceVpce": apiGatewayEndpoint.vpcEndpointId,
              },
            },
          }),
        ],
      }),
      deployOptions: {
        stageName: STAGE_NAME,
        accessLogDestination: new LogGroupLogDestination(accessLogGroup),
        accessLogFormat: AccessLogFormat.jsonWithStandardFields({
          caller: true,
          httpMethod: true,
          ip: true,
          protocol: true,
          requestTime: true,
          resourcePath: true,
          responseLength: true,
          status: true,
          user: true,
        }),
        loggingLevel: MethodLoggingLevel.INFO,
        dataTraceEnabled: false,
        metricsEnabled: true,
        tracingEnabled: true,
      },
      defaultMethodOptions: {
        authorizationType: AuthorizationType.IAM,
      },
      disableExecuteApiEndpoint: false,
      endpointConfiguration: {
        types: [EndpointType.PRIVATE],
        vpcEndpoints: [apiGatewayEndpoint],
      },
    });

    privateGateway.root
      .addResource("health")
      .addMethod("GET", new MockIntegration());

    applyCheckovSkip(
      privateGateway.deploymentStage,
      "CKV_AWS_120",
      "Disabled for now and will renable when caching strategy is defined",
    );

    new LogRetention(this, "PrivateGatewayExecutionLogsRetention", {
      logGroupName: `API-Gateway-Execution-Logs_${privateGateway.restApiId}/${STAGE_NAME}`,
      retention: RetentionDays.ONE_YEAR,
    });

    const domainsRoot = privateGateway.root.addResource("domains");
    const gatewaysRoot = privateGateway.root.addResource("gateways");

    const privateGatewayUrl = privateGateway.url.replace(/\/$/, ""); // remove trailing slash

    new ApiGatewayAlarms(this, "PrivateGatewayAlarms", {
      alarmNamePrefix: `${stage}-apigw-private`,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
      api: privateGateway,
      authFailureAccessLogGroup: accessLogGroup,
    });

    return {
      privateGateway,
      privateGatewayUrl,
      domainsRoot,
      gatewaysRoot,
    };
  }

  #createWebAcl({
    restApiStageArn,
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: { restApiStageArn: string } & AlarmActionProps) {
    const originVerifySecret = new Secret(this, "OriginVerifySecret", {
      secretName: `/${stage}/flex-secret/origin-verify-secret`,
      generateSecretString: {
        excludePunctuation: true,
        passwordLength: 32,
      },
      replicaRegions: [{ region: "us-east-1" }],
    });
    applyCheckovSkip(
      originVerifySecret,
      "CKV_AWS_149",
      "Using AWS managed keys is fine in this case and lets us replicate cross region without issues",
    );

    const webAclMetricName = "OriginVerifyWebAcl";
    const metricName = {
      AWSManagedRulesKnownBadInputsRuleSet:
        "AWSManagedRulesKnownBadInputsRuleSet",
      AWSManagedRulesSQLiRuleSet: "AWSManagedRulesSQLiRuleSet",
    };

    const webAcl = new CfnWebACL(this, "ApiWebAcl", {
      scope: "REGIONAL",
      defaultAction: {
        block: {},
      },
      visibilityConfig: {
        sampledRequestsEnabled: true,
        cloudWatchMetricsEnabled: true,
        metricName: webAclMetricName,
      },
      dataProtectionConfig: {
        dataProtections: [
          {
            action: "SUBSTITUTION",
            field: {
              fieldType: "SINGLE_HEADER",
              fieldKeys: ["authorization"],
            },
            excludeRuleMatchDetails: false,
            excludeRateBasedDetails: false,
          },
        ],
      },
      rules: [
        {
          name: metricName.AWSManagedRulesKnownBadInputsRuleSet,
          priority: 0,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: "AWS",
              name: metricName.AWSManagedRulesKnownBadInputsRuleSet,
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: metricName.AWSManagedRulesKnownBadInputsRuleSet,
            sampledRequestsEnabled: true,
          },
        },
        {
          name: metricName.AWSManagedRulesSQLiRuleSet,
          priority: 1,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: "AWS",
              name: metricName.AWSManagedRulesSQLiRuleSet,
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: metricName.AWSManagedRulesSQLiRuleSet,
            sampledRequestsEnabled: true,
          },
        },
        {
          name: "RequireOriginSecret",
          priority: 2,
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            sampledRequestsEnabled: false,
            metricName: "RequireOriginSecret",
          },
          action: {
            allow: {},
          },
          statement: {
            byteMatchStatement: {
              fieldToMatch: {
                singleHeader: { Name: "x-origin-verify" },
              },
              positionalConstraint: "EXACTLY",
              searchString: originVerifySecret.secretValue.unsafeUnwrap(),
              textTransformations: [{ priority: 0, type: "NONE" }],
            },
          },
        },
      ],
    });

    new CfnWebACLAssociation(this, "WebAclAssociation", {
      webAclArn: webAcl.attrArn,
      resourceArn: restApiStageArn,
    });

    if (persistent) {
      new WafRequestLogging(this, "ApiWafRequestLogging", {
        webAcl,
        bucketNameSuffix: `flex-${stage}-api`,
      });
    }

    new WafAlarms(this, "WafApiAlarms", {
      alarmNamePrefix: `${stage}-api-waf`,
      webAclScope: "REGIONAL",
      webAclMetricName,
      managedRuleMetricNames: ["ALL"],
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });

    return { originVerifySecret };
  }

  constructor(
    scope: Construct,
    id: string,
    serviceGatewayConfigs: readonly ValidatedGatewayConfig[],
  ) {
    super(scope, id, {
      tags: {
        Product: "GOV.UK",
        System: "FLEX",
        Owner: "N/A",
        ResourceOwner: "flex-platform",
        Source: "https://github.com/govuk-once/flex",
      },
      env: {
        region: "eu-west-2",
      },
    });

    const alarmActions = importAlarmActions(this, {
      criticalTopicArn: this.import(ENV_KEYS.TopicCriticalAlarms),
      warningTopicArn: this.import(ENV_KEYS.TopicWarningAlarms),
      criticalAlarmNameSuffix:
        env === Environment.production ? CRITICAL_ALARM_ANNOTATION : undefined,
    });
    const { criticalAction, warningAction } = alarmActions;

    const { restApi, appRoot } = this.#createRestApi(alarmActions);

    const { originVerifySecret } = this.#createWebAcl({
      restApiStageArn: restApi.deploymentStage.stageArn,
      ...alarmActions,
    });

    const authorizerFn = this.#getAuthorizerFunction(alarmActions);

    const { domainsRoot, gatewaysRoot, privateGateway, privateGatewayUrl } =
      this.#createPrivateRestApi(alarmActions);

    this.privateRouteBindings = this.#createServiceGateways(
      gatewaysRoot,
      serviceGatewayConfigs,
      alarmActions,
    );

    const permissionsBoundary = createPermissionsBoundary(
      this,
      "PlatformPermissionsBoundary",
      privateGateway,
    );
    PermissionsBoundary.of(this).apply(permissionsBoundary);

    this.exports({
      [STAGE_KEYS.ApigwPublicRestId]: restApi.restApiId,
      [STAGE_KEYS.ApigwPublicAppRoot]: appRoot.resourceId,
      [STAGE_KEYS.ApigwPublicAuthorizerFn]: authorizerFn.function.functionArn,
      [STAGE_KEYS.ApigwPrivateGatewaysRoot]: gatewaysRoot.resourceId,
      [STAGE_KEYS.ApigwPrivateGatewayUrl]: privateGatewayUrl,
      [STAGE_KEYS.ApigwPrivateRestId]: privateGateway.restApiId,
      [STAGE_KEYS.ApigwPrivateDomainRoot]: domainsRoot.resourceId,
      [STAGE_KEYS.WafCfSecretHeaderArn]: originVerifySecret.secretArn,
    });

    new CfnOutput(this, "PrivateGatewayUrl", { value: privateGatewayUrl });

    this.#skipLogRetentionProviderPolicyCheck();
  }

  // CDK grants Put/DeleteRetentionPolicy on * unconditionally that I can't seem too override
  // src: https://github.com/aws/aws-cdk/blob/v2.261.0/packages/aws-cdk-lib/aws-logs/lib/log-retention.ts#L165-L171
  #skipLogRetentionProviderPolicyCheck() {
    const provider = this.node.children.find((child) =>
      child.node.id.startsWith("LogRetention"),
    );
    if (!provider) throw new Error("LogRetention provider not found");

    applyCheckovSkip(
      provider.node.findChild("ServiceRole").node.findChild("DefaultPolicy"),
      "CKV_AWS_111",
      "CDK LogRetention provider requires Put/DeleteRetentionPolicy on *",
    );
  }
}
