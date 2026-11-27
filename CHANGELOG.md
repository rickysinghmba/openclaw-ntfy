# Changelog

Notable changes to this project. Versions follow [semantic versioning](https://semver.org).

## 0.1.2 - 2026-11-27

### Security

- Text returned by the ntfy server is no longer passed to the agent. Before, a server's error
  text was included in the tool's error message, so a hostile or compromised server could have
  planted instructions in the agent's context. Only the HTTP status and ntfy's numeric error code
  are reported now, and a returned message id is kept only if it looks like one.

## 0.1.1 - 2026-11-27

- README: the introduction now comes first, so the collapsed preview on ClawHub shows what the
  plugin does. No behaviour changes.

## 0.1.0 - 2026-11-27

- First version: the `ntfy_notify` tool sends a push notification with a message, title,
  priority, tags and click link to a configured ntfy topic, on ntfy.sh or a self-hosted server.
