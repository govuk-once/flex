import path from "node:path";

import { Environment, findProjectRoot, getEnvConfig } from "@flex/utils";
import { CfnOutput, Duration, RemovalPolicy } from "aws-cdk-lib";
import { IRestApi, RestApi } from "aws-cdk-lib/aws-apigateway";
import {
  Certificate,
  CertificateValidation,
} from "aws-cdk-lib/aws-certificatemanager";
import {
  AllowedMethods,
  CachePolicy,
  CfnDistribution,
  CfnMonitoringSubscription,
  Distribution,
  FunctionEventType,
  OriginRequestPolicy,
  PriceClass,
  SecurityPolicyProtocol,
  ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { HttpOrigin, S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { CfnAlarm } from "aws-cdk-lib/aws-cloudwatch";
import { ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { Key } from "aws-cdk-lib/aws-kms";
import {
  ARecord,
  CfnRecordSet,
  HostedZone,
  IHostedZone,
  RecordTarget,
} from "aws-cdk-lib/aws-route53";
import { CloudFrontTarget } from "aws-cdk-lib/aws-route53-targets";
import {
  BlockPublicAccess,
  Bucket,
  BucketEncryption,
} from "aws-cdk-lib/aws-s3";
import { BucketDeployment, Source } from "aws-cdk-lib/aws-s3-deployment";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { CfnProtection } from "aws-cdk-lib/aws-shield";
import { CfnWebACL } from "aws-cdk-lib/aws-wafv2";
import { Construct } from "constructs";

import { BaseStack } from "../base";
import { importAlarmActions } from "../constructs/alarms/actions";
import { CRITICAL_ALARM_ANNOTATION } from "../constructs/alarms/alarm-annotations";
import { createAlarmRelay } from "../constructs/alarms/alarm-relay";
import { CertificateAlarms } from "../constructs/alarms/certificate";
import { CloudFrontAlarms } from "../constructs/alarms/cloudfront";
import { CloudFrontFunctionAlarms } from "../constructs/alarms/cloudfront-function";
import { createIamChangeAlerts } from "../constructs/alarms/iam-change-alerts";
import { createKeyChangeAlerts } from "../constructs/alarms/key-change-alerts";
import { LogVolumeAlarms } from "../constructs/alarms/log-volume";
import { createRelayHealthAction } from "../constructs/alarms/relay-health";
import { ShieldAlarms } from "../constructs/alarms/shield";
import { AlarmActionProps } from "../constructs/alarms/types";
import { WafAlarms } from "../constructs/alarms/waf";
import { FlexCloudfrontFunction } from "../constructs/cloudfront/flex-cloudfront-function";
import { FlexResponseHeadersPolicy } from "../constructs/cloudfront/flex-response-headers-policy";
import { createLogGroupKey } from "../constructs/kms/log-group-key";
import { AccessLogBucket } from "../constructs/s3/AccessLogBucket";
import { WafRequestLogging } from "../constructs/waf/WafRequestLogging";
import { ENV_KEYS, PLATFORM_KEYS, STAGE_KEYS } from "../ssm-keys";
import { applyCheckovSkip } from "../utils/applyCheckovSkip";
import { getPlatformEntry } from "../utils/getEntry";
import { hasGeneratedSpecs } from "../utils/openapi-specs";

interface DomainNames {
  domainName: string;
  subdomainName?: string;
}

const { env, persistent, stage } = getEnvConfig();

export class FlexGlobalStack extends BaseStack {
  #createAlarmActions() {
    const criticalTargetArn = this.import(
      ENV_KEYS.TopicCriticalAlarms,
      "eu-west-2",
    );
    const warningTargetArn = this.import(
      ENV_KEYS.TopicWarningAlarms,
      "eu-west-2",
    );
    const targetTopicKeyArn = this.import(
      ENV_KEYS.AlarmTopicKeyArn,
      "eu-west-2",
    );

    const alarmTopicKey = new Key(this, "AlarmTopicRelayKey", {
      alias: `alias/${stage}-flex-alerts-relay-key`,
      description: "KMS key for alarm SNS topics",
      enableKeyRotation: true,
    });
    alarmTopicKey.grantEncryptDecrypt(
      new ServicePrincipal("cloudwatch.amazonaws.com"),
    );

    const relayProps = {
      stage,
      targetTopicKeyArn,
      relayTopicKey: alarmTopicKey,
      ...createRelayHealthAction(this, stage),
    };

    const criticalRelay = createAlarmRelay(this, {
      ...relayProps,
      severity: "Critical",
      targetTopicArn: criticalTargetArn,
    });
    const warningRelay = createAlarmRelay(this, {
      ...relayProps,
      severity: "Warning",
      targetTopicArn: warningTargetArn,
    });

    return {
      ...importAlarmActions(this, {
        criticalTopicArn: criticalRelay.topicArn,
        warningTopicArn: warningRelay.topicArn,
        criticalAlarmNameSuffix:
          env === Environment.production
            ? CRITICAL_ALARM_ANNOTATION
            : undefined,
      }),
      criticalTopic: criticalRelay,
    };
  }

  #getDomainName(): DomainNames {
    const domainName = this.import(PLATFORM_KEYS.HostedZoneName, "eu-west-2");
    const subdomainName = persistent ? undefined : `${stage}.${domainName}`;

    return { domainName, subdomainName };
  }

  #createCertificate({ domainName, subdomainName = domainName }: DomainNames) {
    const hostedZone = HostedZone.fromHostedZoneAttributes(this, "Zone", {
      hostedZoneId: this.import(PLATFORM_KEYS.HostedZoneId, "eu-west-2"),
      zoneName: this.import(PLATFORM_KEYS.HostedZoneName, "eu-west-2"),
    });

    const cert = new Certificate(this, "FlexCert", {
      domainName: subdomainName,
      validation: CertificateValidation.fromDns(hostedZone),
    });

    return { cert, hostedZone };
  }

  #getPublicRestApi() {
    const restApiId = this.import(STAGE_KEYS.ApigwPublicRestId, "eu-west-2");
    const rootResourceId = this.import(
      STAGE_KEYS.ApigwPublicAppRoot,
      "eu-west-2",
    );

    const restApi = RestApi.fromRestApiAttributes(this, "PublicRestApi", {
      restApiId,
      rootResourceId,
    });

    return { restApi };
  }

  #createCloudfrontWebAcl({
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: AlarmActionProps) {
    const e2eBypassSecret = new Secret(this, "E2EBypassSecret", {
      secretName: `/${stage}/flex-secret/waf/e2e-bypass`,
      generateSecretString: {
        excludePunctuation: true,
        passwordLength: 32,
      },
      replicaRegions: [{ region: "eu-west-2" }],
    });
    applyCheckovSkip(
      e2eBypassSecret,
      "CKV_AWS_149",
      "Using AWS managed keys is fine in this case and lets us keep the pattern consistent with origin-verify-secret",
    );

    const webAclMetricName = "CfWebAcl";
    const metricName = {
      AWSManagedRulesCommonRuleSet: "AWSManagedRulesCommonRuleSet",
      AWSManagedRulesKnownBadInputsRuleSet:
        "AWSManagedRulesKnownBadInputsRuleSet",
      AWSManagedRulesAmazonIpReputationList:
        "AWSManagedRulesAmazonIpReputationList",
      AWSManagedRulesSQLiRuleSet: "AWSManagedRulesSQLiRuleSet",
    };

    const webAcl = new CfnWebACL(this, "CfWebAcl", {
      scope: "CLOUDFRONT",
      defaultAction: { allow: {} },
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: webAclMetricName,
        sampledRequestsEnabled: true,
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
          name: metricName.AWSManagedRulesCommonRuleSet,
          priority: 0,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: "AWS",
              name: metricName.AWSManagedRulesCommonRuleSet,
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: metricName.AWSManagedRulesCommonRuleSet,
            sampledRequestsEnabled: true,
          },
        },
        {
          name: metricName.AWSManagedRulesKnownBadInputsRuleSet,
          priority: 1,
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
          priority: 2,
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
          name: "BypassForE2ETests",
          priority: 3,
          action: { allow: {} },
          statement: {
            byteMatchStatement: {
              fieldToMatch: {
                singleHeader: { Name: "x-flex-e2e-bypass" },
              },
              positionalConstraint: "EXACTLY",
              searchString: e2eBypassSecret.secretValue.unsafeUnwrap(),
              textTransformations: [{ priority: 0, type: "NONE" }],
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: "BypassForE2ETests",
            sampledRequestsEnabled: true,
          },
        },
        {
          name: metricName.AWSManagedRulesAmazonIpReputationList,
          priority: 4,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: "AWS",
              name: metricName.AWSManagedRulesAmazonIpReputationList,
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: metricName.AWSManagedRulesAmazonIpReputationList,
            sampledRequestsEnabled: true,
          },
        },
        {
          name: "RateLimit",
          priority: 5,
          action: { block: {} },
          statement: {
            rateBasedStatement: {
              limit: 2000,
              aggregateKeyType: "IP",
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: "RateLimit",
            sampledRequestsEnabled: true,
          },
        },
      ],
    });

    if (persistent) {
      new WafRequestLogging(this, "CloudFrontWafRequestLogging", {
        webAcl,
        bucketNameSuffix: `flex-${stage}-cloudfront`,
      });
    }

    new WafAlarms(this, "CloudFrontWafAlarms", {
      alarmNamePrefix: `${stage}-cloudfront-waf`,
      webAclScope: "CLOUDFRONT",
      webAclMetricName,
      managedRuleMetricNames: Object.values(metricName),
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });

    return { e2eBypassSecret, webAcl };
  }

  #createCloudfrontDistribution({
    cert,
    criticalAction,
    criticalAlarmNameSuffix,
    domainName,
    openApiSpecBucket,
    restApi,
    secretHeaderArn,
    subdomainName = domainName,
    warningAction,
    webAcl,
    wellKnownBucket,
  }: {
    cert: Certificate;
    domainName: string;
    openApiSpecBucket: Bucket;
    restApi: IRestApi;
    secretHeaderArn: string;
    subdomainName?: string;
    webAcl: CfnWebACL;
    wellKnownBucket: Bucket;
  } & AlarmActionProps) {
    const { function: viewerRequestPlatformFunction } =
      new FlexCloudfrontFunction(this, "ViewerRequestPlatformFunction", {
        functionSourcePath: getPlatformEntry(
          "viewer-request-cff-platform",
          "handler.ts",
        ),
      });

    const { function: viewerRequestDocsFunction } = new FlexCloudfrontFunction(
      this,
      "ViewerRequestDocsFunction",
      {
        functionSourcePath: getPlatformEntry(
          "viewer-request-cff-docs",
          "handler.ts",
        ),
      },
    );

    const accessLogBucket = new AccessLogBucket(
      this,
      "CloudfrontAccessLogBucket",
      90,
    );
    this.export(
      STAGE_KEYS.CloudfrontAccessLogBucketName,
      accessLogBucket.bucket.bucketName,
    );

    const originVerifySecret = Secret.fromSecretCompleteArn(
      this,
      "OriginVerifySecret",
      secretHeaderArn,
    );

    const apiResponseHeadersPolicy = new FlexResponseHeadersPolicy(
      this,
      "ApiResponseHeadersPolicy",
      {
        policyName: `${stage}-flex-api-security-headers`,
        contentSecurityPolicy: "default-src 'self'",
        noStore: true,
      },
    ).policy;

    const docsResponseHeadersPolicy = new FlexResponseHeadersPolicy(
      this,
      "DocsResponseHeadersPolicy",
      {
        policyName: `${stage}-flex-docs-security-headers`,
      },
    ).policy;

    const distribution = new Distribution(this, "Distribution", {
      comment: "Flex Platform CloudFront Distribution for Structural Checks",
      priceClass: PriceClass.PRICE_CLASS_100,
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2021,
      webAclId: webAcl.attrArn,
      defaultBehavior: {
        origin: new HttpOrigin(
          `${restApi.restApiId}.execute-api.eu-west-2.amazonaws.com`,
          {
            originPath: "/prod",
            customHeaders: {
              "x-origin-verify": originVerifySecret.secretValue.unsafeUnwrap(),
            },
          },
        ),
        viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        responseHeadersPolicy: apiResponseHeadersPolicy,
        functionAssociations: [
          {
            function: viewerRequestPlatformFunction,
            eventType: FunctionEventType.VIEWER_REQUEST,
          },
        ],
      },
      additionalBehaviors: {
        "/.well-known/jwks.json": {
          origin: S3BucketOrigin.withOriginAccessControl(wellKnownBucket),
          viewerProtocolPolicy: ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy: apiResponseHeadersPolicy,
        },
        "/docs*": {
          origin: S3BucketOrigin.withOriginAccessControl(openApiSpecBucket),
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy: docsResponseHeadersPolicy,
          functionAssociations: [
            {
              function: viewerRequestDocsFunction,
              eventType: FunctionEventType.VIEWER_REQUEST,
            },
          ],
        },
      },
      logBucket: accessLogBucket.bucket,
      publishAdditionalMetrics: true,
      domainNames: [subdomainName],
      certificate: cert,
    });
    const cfnDistribution = distribution.node.defaultChild as CfnDistribution;
    cfnDistribution.overrideLogicalId("CloudfrontDistributionD69C1995");
    const cfnMonitoringSubscription = distribution.node.findChild(
      "MonitoringSubscription",
    );
    if (!(cfnMonitoringSubscription instanceof CfnMonitoringSubscription)) {
      throw new TypeError(
        "Expected the distribution's MonitoringSubscription child to be a CfnMonitoringSubscription",
      );
    }
    cfnMonitoringSubscription.overrideLogicalId(
      "CloudfrontDistributionMonitoringSubscription4785C264",
    );

    new CloudFrontAlarms(this, "Alarms", {
      alarmNamePrefix: `${stage}-cloudfront`,
      distribution,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
      // Ephemeral and development stages don't have enough traffic for this to work
      trafficCliff: env !== Environment.development,
    });

    new CloudFrontFunctionAlarms(this, "CffAlarmsPlatform", {
      alarmNamePrefix: `${stage}-cff-platform`,
      distribution,
      cloudfrontFunction: viewerRequestPlatformFunction,
      criticalAction,
      warningAction,
    });

    new CloudFrontFunctionAlarms(this, "CffAlarmsDocs", {
      alarmNamePrefix: `${stage}-cff-docs`,
      distribution,
      cloudfrontFunction: viewerRequestDocsFunction,
      criticalAction,
      warningAction,
    });

    return distribution;
  }

  #createCloudfrontShield({
    distribution,
    criticalAction,
    criticalAlarmNameSuffix,
    warningAction,
  }: {
    distribution: Distribution;
  } & AlarmActionProps) {
    if (env !== Environment.development) {
      const cfnProtection = new CfnProtection(this, "ShieldProtection", {
        name: `${stage}-flex-cloudfront`,
        resourceArn: `arn:aws:cloudfront::${this.account}:distribution/${distribution.distributionId}`,
        applicationLayerAutomaticResponseConfiguration: {
          action: { count: {} },
          status: "ENABLED",
        },
      });
      cfnProtection.overrideLogicalId("CloudfrontShieldProtection235622B4");

      const shieldAlarms = new ShieldAlarms(this, "ShieldAlarms", {
        alarmNamePrefix: `${stage}-shield`,
        resourceArn: distribution.distributionArn,
        criticalAction,
        criticalAlarmNameSuffix,
        warningAction,
      });
      (
        shieldAlarms.ddosDetectedAlarm.node.defaultChild as CfnAlarm
      ).overrideLogicalId("CloudfrontShieldAlarmsDDoSDetected3029FCB9");
      (
        shieldAlarms.ddosAttackRequestsPerSecondAlarm.node
          .defaultChild as CfnAlarm
      ).overrideLogicalId(
        "CloudfrontShieldAlarmsDDoSAttackRequestsPerSecond3D89A18F", // pragma: allowlist secret
      );
    }
  }

  #createARecord({
    distribution,
    hostedZone,
    subdomainName,
  }: {
    distribution: Distribution;
    hostedZone: IHostedZone;
    subdomainName?: string;
  }) {
    const domainAliasRecord = new ARecord(this, "DomainAliasRecord", {
      zone: hostedZone,
      recordName: subdomainName ? `${subdomainName}.` : undefined,
      target: RecordTarget.fromAlias(new CloudFrontTarget(distribution)),
    });
    const cfnRecordSet = domainAliasRecord.node.defaultChild as CfnRecordSet;
    cfnRecordSet.overrideLogicalId("CloudfrontDomainAliasRecord0A299B62");
  }

  #createWellKnownBucket() {
    const accessLogBucket = new AccessLogBucket(
      this,
      "WellKnownAccessLogBucket",
    );

    return new Bucket(this, "WellKnownBucket", {
      bucketName: `flex-${stage}-well-known`,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      encryption: BucketEncryption.S3_MANAGED,
      removalPolicy: persistent ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !persistent,
      versioned: true,
      serverAccessLogsBucket: accessLogBucket.bucket,
    });
  }

  #createOpenApiSpecBucket() {
    const accessLogBucket = new AccessLogBucket(
      this,
      "OpenApiSpecAccessLogBucket",
    );

    return new Bucket(this, "OpenApiSpecsBucket", {
      // NOSONAR S6249 enforceSSL applied globally via EnforceS3Https
      bucketName: `flex-${stage}-openapi-specs`,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      removalPolicy: persistent ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
      autoDeleteObjects: !persistent,
      versioned: true,
      lifecycleRules: [
        {
          // Specs and the docs UI are published straight under docs/, and
          // pruning leaves removed specs behind as noncurrent versions
          prefix: "docs/",
          noncurrentVersionExpiration: Duration.days(30),
        },
      ],
      serverAccessLogsBucket: accessLogBucket.bucket,
    });
  }

  #deploySwaggerUi({
    bucket,
    distribution,
  }: {
    bucket: Bucket;
    distribution: Distribution;
  }) {
    const specsFolder = `${findProjectRoot()}/dist/openapi/current`;
    // Pruning deletes anything under docs/ that is not in the sources, so a
    // removed domain's spec stops being served and stops showing as removed
    // in the OpenAPI breaking change check. Without generated specs (e.g. a
    // synth or deploy that skipped `pnpm openapi:generate`) only the UI is
    // uploaded and nothing is pruned, so the published specs are left alone
    const withSpecs = hasGeneratedSpecs(specsFolder);
    const docsDeployment = new BucketDeployment(this, "DocsUi", {
      sources: [
        Source.asset(path.join(import.meta.dirname, "../docs")),
        ...(withSpecs ? [Source.asset(specsFolder)] : []),
      ],
      destinationBucket: bucket,
      destinationKeyPrefix: "docs/",
      distribution,
      distributionPaths: ["/docs/*"],
      prune: withSpecs,
    });
    applyCheckovSkip(
      docsDeployment.handlerRole.node.findChild("DefaultPolicy"),
      "CKV_AWS_111",
      "CDK BucketDeployment grants cloudfront:CreateInvalidation on * by design; the construct does not support scoping.",
    );
  }

  constructor(scope: Construct, id: string) {
    super(scope, id, {
      tags: {
        Product: "GOV.UK",
        System: "FLEX",
        Owner: "N/A",
        ResourceOwner: "flex-platform",
        Source: "https://github.com/govuk-once/flex",
      },
      env: {
        region: "us-east-1",
      },
    });

    createLogGroupKey(this, `alias/${stage}-flex-global-log-group-key`);

    const { domainName, subdomainName } = this.#getDomainName();

    const { cert, hostedZone } = this.#createCertificate({
      domainName,
      subdomainName,
    });

    const alarmActions = this.#createAlarmActions();
    const {
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
      criticalTopic,
    } = alarmActions;

    if (persistent) {
      createIamChangeAlerts(this, {
        criticalTopic,
        criticalAlarmNameSuffix,
        warningAction,
      });
      createKeyChangeAlerts(this, {
        criticalTopic,
        criticalAlarmNameSuffix,
        warningAction,
      });
      new LogVolumeAlarms(this, "LogVolumeAlarms", {
        alarmNamePrefix: `${stage}-log-volume`,
        criticalAction,
        warningAction,
      });
    }

    new CertificateAlarms(this, "CertificateAlarms", {
      alarmNamePrefix: `${stage}-certificate`,
      certificate: cert,
      criticalAction,
      criticalAlarmNameSuffix,
      warningAction,
    });

    const { restApi } = this.#getPublicRestApi();

    const { e2eBypassSecret, webAcl } =
      this.#createCloudfrontWebAcl(alarmActions);

    const secretHeaderArn = this.import(
      STAGE_KEYS.WafCfSecretHeaderArn,
      "eu-west-2",
    );

    const openApiSpecBucket = this.#createOpenApiSpecBucket();
    const wellKnownBucket = this.#createWellKnownBucket();

    const distribution = this.#createCloudfrontDistribution({
      cert,
      ...alarmActions,
      domainName,
      openApiSpecBucket,
      restApi,
      secretHeaderArn,
      subdomainName,
      webAcl,
      wellKnownBucket,
    });

    this.#deploySwaggerUi({ bucket: openApiSpecBucket, distribution });

    this.#createARecord({ distribution, hostedZone, subdomainName });

    this.#createCloudfrontShield({
      distribution,
      ...alarmActions,
    });

    new CfnOutput(this, "FlexApiUrl", {
      value: `https://${subdomainName ?? domainName}`,
    });

    new CfnOutput(this, "E2EBypassSecretArn", {
      value: e2eBypassSecret.secretArn,
    });
  }
}
