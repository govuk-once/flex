---
title: Get a token with your own test account
description: How to get a staging token with the playground script, using your own One Login test account and no AWS access.
sidebar:
  order: 6
---

`pnpm jwt:playground` signs in to GOV.UK One Login with your own test account and prints an access token for the staging API. It doesn't use AWS, so you can run it without an AWS account. The Flex team's own `pnpm jwt` needs AWS access instead. See [Working in the repo](/flex/getting-started/working-in-the-repo/#getting-a-token).

## Before you start

You need:

- A clone of the repository with dependencies installed. Follow [Environment setup](/flex/getting-started/environment-setup/), but you can skip the AWS parts.
- A GOV.UK One Login test account in the **staging** One Login environment. An account made in production doesn't work. The steps to create one are on the [One Login test user setup page](https://gdsgovukagents.atlassian.net/wiki/spaces/GOF/pages/189202470/One+Login+Test+User+Setup+for+GOV.UK+FLEX+Development+and+Testing) in Confluence.
- Four values from the Flex team: the client ID, the auth URL, the token URL and the One Login environment. They aren't in this repository, so ask the team for them. You also need the staging API base URL if you want to call the API.

## Set up `.env`

Copy [`.env.playground.example`](https://github.com/govuk-once/flex/blob/main/.env.playground.example) to `.env` in the repository root and fill it in:

```bash
cp .env.playground.example .env
```

| Variable                   | What to put in it                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `PLAYGROUND_EMAIL`         | The email address of your test account.                                                                        |
| `PLAYGROUND_PASSWORD`      | Its password.                                                                                                  |
| `PLAYGROUND_TOTP_SEED`     | The secret from enrolling the authenticator app, not the six-digit code. The script works out the code itself. |
| `PLAYGROUND_CLIENT_ID`     | From the Flex team.                                                                                            |
| `PLAYGROUND_AUTH_URL`      | From the Flex team. The host only, with no `https://`.                                                         |
| `PLAYGROUND_TOKEN_URL`     | From the Flex team. The host and the stage path after it, with no `https://`.                                  |
| `PLAYGROUND_ONE_LOGIN_ENV` | From the Flex team. The One Login environment your account is in.                                              |

The example file also has a `PLAYGROUND_API_URL` line. The script doesn't read it, so you can leave it empty.

Git ignores `.env`. Never commit it or share what's in it, because it holds your password and TOTP seed.

## Get a token

Run the script from the repository root, because it reads `.env` from the current directory:

```bash
pnpm jwt:playground --show-token
```

The script prints some progress text and `Cognito response diagnostics` lines, then the token. The diagnostics are normal and don't include your credentials. It only prints the token when you pass `--show-token`, and only in an interactive terminal outside CI.

Treat the token like a password. Don't share it or put it in logs.

## Check it works

Send the token as a bearer token in the `Authorization` header. This call returns the services linked to your account:

```bash
export TOKEN=<token>
curl -H "Authorization: Bearer $TOKEN" \
  "<FlexApiUrl>/app/udp/v1/identity"
```

`<FlexApiUrl>` is the staging API base URL from the Flex team. A `401` means the token is missing, expired or wrong. Run the script again for a fresh one.

## If it doesn't work

| What you see                                                       | What it means                                                                                                                                                   | What to do                                                                                                                 |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `Failed to generate playground token.` and nothing else useful     | The script catches every error and prints this. A missing `.env` file gives the same message, because the script reads `.env` from the directory you ran it in. | Run it from the repository root and check `.env` is there. Then look above the message for an error from the sign-in step. |
| `Missing or invalid playground environment variables`, then a list | `.env` is missing some values, or the email isn't a valid address.                                                                                              | Fill in the variables listed.                                                                                              |
| `TypeError: Invalid URL` with `input: '/account-not-found'`        | One Login has no account for that email in the environment the script uses. An account made in production causes this.                                          | Create a test account in the staging One Login environment, using the Confluence steps above, and use its details.         |
| `Token output requires an interactive local terminal outside CI.`  | You passed `--show-token` in CI, or somewhere that isn't an interactive terminal.                                                                               | Run it in your own terminal.                                                                                               |

If none of these match, ask the Flex team. Don't paste your `.env`, password, TOTP seed or token into a message or ticket.
