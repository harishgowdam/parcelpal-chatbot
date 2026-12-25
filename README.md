# ParcelPal | Amazon Lex V2 and AWS Lambda

Build an English customer-support chatbot for a fictional shop. A customer can track a parcel, check delivery times, ask about returns or find support hours. All orders and policies are examples.

**Start here.** Open `ParcelPal.html` in a browser. Choose **Track my order**, then enter **1001**. Look at **Behind the chat** after each turn. First you will see `ElicitSlot`, which asks for a missing value. Then you will see `Close`, which completes the request.

The offline page uses a small keyword matcher in place of Lex and runs the same JavaScript fulfillment function locally. It needs no installation or credentials. Use the AWS steps below to try real natural language recognition. This is an intent-based project with predefined answers. It does not use a generative model.

## 1. Create the bot in AWS

The console path works without Node.js, a terminal or local AWS credentials. Use an AWS account where you have permission to create a CloudFormation stack, create and pass IAM roles, and manage Lambda, Lex V2 and CloudWatch Logs resources. Use a sandbox account or an approved development role. AWS requests, template storage and logs may incur charges. Use fictional data only.

1. Sign in to [AWS CloudFormation](https://console.aws.amazon.com/cloudformation/home?region=ap-southeast-1). Choose **Asia Pacific (Singapore)**, region code `ap-southeast-1`. Keep the same region throughout the exercise.
2. Select **Create stack** and **With new resources (standard)** if prompted. Choose **Choose an existing template** and **Upload a template file**.
3. Select **ParcelPal.yaml** from the extracted project. The file already includes the Lambda source and bot settings. Leave the rest of the project on your computer.
4. Choose **Next**, use **ParcelPal** as the stack name and proceed with the defaults. Review the two IAM roles and the permission that allows the test alias to call Lambda. Acknowledge the IAM resources if you approve them, then submit.
5. Wait for **CREATE_COMPLETE**. In **Outputs**, find **BotName**, **BotId**, **Region**, **TestAliasArn** and **FunctionName**. If creation fails, open **Events** and read the earliest specific failure before retrying.

### Verify the complete conversation

1. Open [Amazon Lex V2](https://console.aws.amazon.com/lex/home?region=ap-southeast-1). Select **ParcelPal-Bot**, then **Aliases** and **TestBotAlias**.
2. Select **English (US)** under Languages and choose **Test**. If the locale is still building, wait until it is built. If needed, open the draft English locale and select **Build**.
3. Send the first two messages below in the same conversation. Then try the remaining examples.

| What you type | What to look for |
| --- | --- |
| Track my order | Lex asks for the four-digit order number. |
| 1001 | Lambda says the order is out for delivery by 6 PM. |
| Track order 1002 | The parcel is being packed. |
| Where is order 1003 | It was delivered yesterday at 2 PM. |
| Track order 9999 | The bot suggests valid sample numbers. |
| What is your return policy | The reply explains the 14-day return period. |
| How long does delivery take | The reply compares standard and express delivery. |
| Are you open on Sunday | The reply explains support hours in India. |
| Tell me a joke | An unsupported question is intended to trigger a help message. |

Try a new phrase such as “Can you check where my package is?” Inspect the recognized intent in the Lex test window. If Lex picks the wrong intent, add a few distinct examples in `src/stack.yaml.in`, rebuild and update the stack. Real Lex classification can differ from the offline rules.

**Check Lambda separately.** Open [Lambda](https://console.aws.amazon.com/lambda/home?region=ap-southeast-1) and select the function named in **FunctionName**. Create a test event using the contents of `examples/track-order.json`. Run it and inspect `messages[0].content`, `sessionState.intent.state` and `sessionState.dialogAction.type`. Expect the 1001 delivery message, `Fulfilled` and `Close`. This checks the handler alone. The Lex test above verifies the integration.

## 2. Understand what you built

| Concept | Example in ParcelPal |
| --- | --- |
| Utterance | The customer writes “Track my order”. |
| Intent | Amazon Lex V2 identifies the goal as `TrackOrder`. |
| Slot | Lex needs a detail named `OrderNumber`, using `AMAZON.Number`. It prompts when missing. |
| Fulfillment hook | Lex sends a JSON event to `index.handler` after collecting the slot. |
| Business logic | Lambda reads `event.sessionState.intent.slots.OrderNumber.value.interpretedValue`, checks for four digits and looks up a fictional status. |
| Reply | Lambda returns a plain-text message to Lex and closes the intent. A new question can follow. |
| Fallback | `AMAZON.FallbackIntent` routes unrecognized requests to a helpful example. |

The seven configured intents are `Welcome`, `TrackOrder`, `DeliveryTimes`, `ReturnPolicy`, `SupportHours`, `Thanks` and `FallbackIntent`. The draft bot uses the test alias `TSTALIASID` in `en_US`. It has a five-minute idle timeout. The alias connects this locale to one Lambda function, and the function routes requests by intent name.

**Practice change.** In `src/index.js`, add a fourth order to the `orders` object, for example `'1004': 'Order 1004 is ready for pickup.'`. Run `node build.js`. Reopen the HTML file and type **Track order 1004**. To show the fourth button as well, edit `sampleNumbers` in `src/chat.html.in` and rebuild. To apply your changes in AWS, update the same stack with the rebuilt YAML file.

## 3. Optional Windows setup for a live chat page

Skip this section if you only want to test inside the Lex console. The live page talks to a local Node.js server, which calls the Lex V2 `RecognizeText` API with your AWS profile. The browser gets the reply and selected session fields. Credentials stay on the server.

1. Install [Node.js 24](https://nodejs.org/en/download) and the [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html). Open the extracted folder in VS Code and start PowerShell in the directory containing `package.json`.
2. Use an authorized AWS profile that can call `lex:RecognizeText` on the exact **TestAliasArn** from Outputs. If your organization uses IAM Identity Center, configure a profile with `aws configure sso --profile parcelpal` and sign in with `aws sso login --profile parcelpal`. If you already have a profile, use its name below. Keep credentials out of code and chat.
3. Replace the example profile and BotId with your values. Confirm your AWS identity and region before sending messages.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
$env:AWS_PROFILE = "parcelpal"
$env:AWS_REGION = "ap-southeast-1"
$env:BOT_ID = "REPLACE_WITH_BOT_ID"
aws sts get-caller-identity
node server.js
```

4. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Check for **AWS test mode**. Each submitted message goes to AWS. Choose **New chat** to start a new session. Stop the server with **Ctrl+C**. Opening the HTML file directly always starts the offline demo.

The local server binds only to the loopback interface. Keep it for individual manual testing. The test alias has limited throughput. Before serving real customers, use an authenticated application, verify ownership of every order, replace the sample lookup with an authorized data source, and publish a numbered bot version with a dedicated alias and scoped permissions.

### Optional command-line deployment

If you prefer AWS CLI to the console, use the following commands from the extracted folder with an authorized deployment profile. Check that the stack name is unused or belongs to this project. The deploy command updates an existing stack of that name.

```powershell
aws sts get-caller-identity
aws cloudformation validate-template --template-body file://ParcelPal.yaml --region ap-southeast-1
aws cloudformation deploy --template-file ParcelPal.yaml --stack-name ParcelPal --capabilities CAPABILITY_IAM --region ap-southeast-1
aws cloudformation describe-stacks --stack-name ParcelPal --query "Stacks[0].Outputs" --output table --region ap-southeast-1
```

## 4. Troubleshoot and clean up

| Symptom | Check |
| --- | --- |
| Lex or the bot is missing | Select Singapore in every console and check the stack status and **BotName**. |
| Permission error while creating the stack | Read the failed event. Your deployment identity may lack IAM role creation, pass-role or service permissions. Ask the account owner for the specific access needed. |
| Lex cannot invoke Lambda | Check the English test alias function, the function resource policy for the exact test alias ARN and the intent’s fulfillment hook. Look at **FunctionName** and **LogGroup** in Outputs. |
| Live page cannot sign in | Check your AWS profile, renew any expired session and restart the server. Copy the ten-character value from BotId. |
| Typing a number does not work | Type “Track my order” first, then reply in the same chat, or send “Track order 1001” together. |
| Source changes seem missing | Run `node build.js`, refresh the page, restart the local server and update the stack if using AWS. |

When finished, stop the local server and open **CloudFormation → Stacks → ParcelPal → Delete** in the deployment region. Confirm that this is your demo stack and wait for deletion to finish. This removes the stack-managed bot, function, permissions, roles and log group. A console-uploaded template can remain in the CloudFormation S3 bucket. Remove only that template object if you no longer need it. Leave shared buckets and unrelated files alone.

## Files and tests

| File | Purpose |
| --- | --- |
| `ParcelPal.html` | Ready-to-open offline chat with an intent and slot display. |
| `ParcelPal.yaml` | Complete CloudFormation template for AWS. |
| `src/index.js` | Lambda fulfillment code and fictional data. |
| `src/stack.yaml.in` | Editable infrastructure, intents and training examples. |
| `src/simulator.js` and `src/chat.html.in` | Offline matcher and interface source. |
| `build.js` | Rebuild both deliverables without dependencies. |
| `server.js` | Optional local connection to Lex via the AWS SDK. |
| `tests/` and `examples/` | Local tests, mocked SDK calls and a Lambda test event. |

With Node.js 24, run `node --test tests/bot.test.js` for dependency-free tests. After `npm.cmd ci --ignore-scripts`, run `npm.cmd test` for the whole suite. The tests make no AWS calls. The included template was checked locally with cfn-lint. Live deployment and Lex recognition require your AWS account.

## AWS references

- [Create a stack using the console](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-create-stack.html)
- [AWS CloudFormation and Amazon Lex](https://aws.amazon.com/blogs/machine-learning/manage-your-amazon-lex-bot-via-aws-cloudformation-templates/)
- [Lex V2 regions](https://docs.aws.amazon.com/general/latest/gr/lex.html) and [console testing](https://docs.aws.amazon.com/lexv2/latest/dg/test-bot.html)
- [Lambda event](https://docs.aws.amazon.com/lexv2/latest/dg/lambda-input-format.html) and [response format](https://docs.aws.amazon.com/lexv2/latest/dg/lambda-response-format.html)
- [RecognizeText](https://docs.aws.amazon.com/lexv2/latest/APIReference/API_runtime_RecognizeText.html) and [test alias limits](https://docs.aws.amazon.com/lexv2/latest/dg/versions-aliases.html)
- [IAM Identity Center profiles](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sso.html) and [SDK credential loading](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html)
- [Lex pricing](https://aws.amazon.com/lex/pricing/) and [Lambda pricing](https://aws.amazon.com/lambda/pricing/)
