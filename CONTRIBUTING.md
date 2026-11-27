# Contributing

Thanks for helping. Bug reports, test results with self-hosted ntfy servers, and small focused
changes are all welcome.

## Reporting a bug

Open an issue with the bug report form. The versions and the exact error the agent reported save
a round of questions. Remove access tokens and your real topic names from anything you paste.

For a security problem, don't open a public issue. See [SECURITY.md](SECURITY.md).

## Making a change

```bash
npm install --legacy-peer-deps
npm test
```

`npm test` runs the unit tests against a fake ntfy server, so you don't need an ntfy account. The
end-to-end test runs when `OPENCLAW_BIN` points at an OpenClaw.

- Keep a pull request to one change, and add or update a test for it.
- The agent must only be able to send to configured topics on the configured server. Changes
  that let it choose a server or an arbitrary topic won't be accepted.
- Tests must not send to ntfy.sh or any other public server.
- Update `README.md` when behaviour or settings change, and add a line to `CHANGELOG.md`.
- For anything larger than a bug fix, open an issue first. The [roadmap](ROADMAP.md) shows what
  is planned.

## Using AI tools

AI-assisted changes are fine. Say so in the pull request, and only send code you have run and
understand.

## Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
