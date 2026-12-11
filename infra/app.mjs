// Stack del servidor de tokens de voz del demo TreeHouse OS.
// Una Lambda con Function URL; la key de AssemblyAI vive en SSM (SecureString).
import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as iam from "aws-cdk-lib/aws-iam";
import * as logs from "aws-cdk-lib/aws-logs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const KEY_PARAM = "/treehouse/demo/assemblyai-api-key";
const OPENAI_KEY_PARAM = "/treehouse/demo/openai-api-key"; // opcional: si existe, el chat usa OpenAI
const ALLOWED_ORIGINS = ["https://crpozo.github.io", "http://localhost:5173"];

const app = new cdk.App();
const stack = new cdk.Stack(app, "TreeHouseDemoVoice", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
  description: "Demo TreeHouse OS: servidor de tokens del agente de voz (AssemblyAI)",
});
cdk.Tags.of(stack).add("project", "treehouse-demo");

const fn = new lambda.Function(stack, "TokenFn", {
  runtime: lambda.Runtime.NODEJS_22_X,
  architecture: lambda.Architecture.ARM_64,
  handler: "token.handler",
  code: lambda.Code.fromAsset(path.join(here, "lambda")),
  memorySize: 256,
  timeout: cdk.Duration.seconds(30),
  environment: { KEY_PARAM, OPENAI_KEY_PARAM },
  logGroup: new logs.LogGroup(stack, "TokenFnLogs", {
    retention: logs.RetentionDays.TWO_WEEKS,
    removalPolicy: cdk.RemovalPolicy.DESTROY,
  }),
});

fn.addToRolePolicy(
  new iam.PolicyStatement({
    actions: ["ssm:GetParameter"],
    resources: [KEY_PARAM, OPENAI_KEY_PARAM].map((p) => stack.formatArn({ service: "ssm", resource: "parameter", resourceName: p.slice(1) })),
  }),
);

const url = fn.addFunctionUrl({
  authType: lambda.FunctionUrlAuthType.NONE,
  cors: {
    allowedOrigins: ALLOWED_ORIGINS,
    allowedMethods: [lambda.HttpMethod.GET, lambda.HttpMethod.POST],
    allowedHeaders: ["content-type"],
    maxAge: cdk.Duration.hours(1),
  },
});

new cdk.CfnOutput(stack, "ApiBase", { value: url.url, description: "Valor para VITE_API_BASE" });
