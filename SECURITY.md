# Security

## Supported versions

Only the latest release gets security fixes. Please update before reporting.

## Reporting a vulnerability

Report it privately with GitHub's form:
https://github.com/rickysinghmba/openclaw-ntfy/security/advisories/new

Please don't open a public issue for a vulnerability, and leave real access tokens and topic
names out of the report.

This plugin sends text chosen by an agent to an ntfy server and may hold an access token. Reports
about anything that could send to a server or topic the user didn't configure, or leak the token,
are especially welcome.

You should get a reply within a week. Fixes are released as a new version, with a note in
[CHANGELOG.md](CHANGELOG.md) and the release notes.
