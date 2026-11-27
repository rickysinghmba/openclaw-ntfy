import { defineToolPlugin } from "openclaw/plugin-sdk/tool-plugin";
import { Type } from "typebox";
import { sendNotification } from "./ntfy.js";

const configSchema = Type.Object(
  {
    server: Type.Optional(
      Type.String({ description: "ntfy server address. Default: https://ntfy.sh. Use your own server's https address if you self-host." }),
    ),
    topic: Type.Optional(
      Type.String({ description: "Topic your phone is subscribed to. Notifications go here unless another allowed topic is named." }),
    ),
    allowedTopics: Type.Optional(
      Type.Array(Type.String(), { description: "Other topics the agent may send to. It can never send to a topic that is not listed." }),
    ),
    token: Type.Optional(
      Type.String({ description: "Access token for a protected topic or server (sensitive). The NTFY_TOKEN environment variable also works." }),
    ),
    defaultPriority: Type.Optional(
      Type.String({ description: "Priority when the agent does not choose one: min, low, default, high or urgent." }),
    ),
    defaultTags: Type.Optional(Type.Array(Type.String(), { description: "Tags or emoji short codes added to every notification." })),
    allowInsecureHttp: Type.Optional(
      Type.Boolean({ description: "Allow a plain http server that is not on this machine. Leave off unless the network is trusted." }),
    ),
    timeoutSeconds: Type.Optional(Type.Number({ description: "How long to wait for the server. Default 15.", minimum: 1, maximum: 120 })),
  },
  { additionalProperties: false },
);

export default defineToolPlugin({
  id: "ntfy",
  name: "ntfy Push Notifications",
  description:
    "Send push notifications to your phone or desktop through ntfy (ntfy.sh or a self-hosted server), for example when a long task finishes.",
  configSchema,
  tools: (tool) => [
    tool({
      name: "ntfy_notify",
      label: "Send push notification",
      description:
        "Send a push notification to the user's phone or desktop through ntfy. Use it when the user asks to be notified, or to report that a long-running task finished or needs attention. Keep the message short; it is shown on a lock screen.",
      workspaceAccess: false,
      parameters: Type.Object({
        message: Type.String({ description: "Notification text. One or two short sentences." }),
        title: Type.Optional(Type.String({ description: "Short title shown above the message." })),
        priority: Type.Optional(
          Type.Union(
            [Type.Literal("min"), Type.Literal("low"), Type.Literal("default"), Type.Literal("high"), Type.Literal("urgent")],
            { description: "How loudly to notify. Use high or urgent only for things that need attention now." },
          ),
        ),
        tags: Type.Optional(
          Type.Array(Type.String(), { description: "ntfy tags or emoji short codes, for example white_check_mark or warning." }),
        ),
        click: Type.Optional(Type.String({ description: "http(s) link to open when the notification is tapped." })),
        topic: Type.Optional(Type.String({ description: "Send to this configured topic instead of the default one." })),
      }),
      outputSchema: Type.Object(
        {
          sent: Type.Boolean(),
          topic: Type.String(),
          server: Type.String(),
          id: Type.Optional(Type.String()),
          priority: Type.String(),
          truncated: Type.Boolean(),
        },
        { additionalProperties: false },
      ),
      async execute(params, config, context) {
        context.signal?.throwIfAborted();
        return await sendNotification(config, params, { ...(context.signal ? { signal: context.signal } : {}) });
      },
    }),
  ],
});
