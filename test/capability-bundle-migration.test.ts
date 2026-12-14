import { describe, expect, it } from "bun:test";

const active = Bun.YAML.parse(
  await Bun.file(new URL("../brain.yaml", import.meta.url)).text(),
) as Record<string, unknown>;
const reviewedTarget = Bun.YAML.parse(
  await Bun.file(
    new URL("../migration/capability-bundles-v1/brain.yaml", import.meta.url),
  ).text(),
) as Record<string, unknown>;

// After the crossover, the deployment adds the public contact door beside the
// atlas homepage, with the owner as its alerts' recipient, and drops
// conversation memory, and names an image model since OpenAI retired the
// default, and watches Hacker News for threads about its domains.
// It also keeps its own opportunity pipeline, applicant "personal", and runs
// email triage on the owner's mailbox.
// Everything else must still be the reviewed crossover target.
const {
  contact: activeContact,
  notifications: activeNotifications,
  "hacker-news": activeHackerNews,
  opportunity: activeOpportunity,
  "email-workflows": activeEmailWorkflows,
  email: activeEmailWithInbound,
  ...activePluginsBesideEmail
} = active["plugins"] as Record<string, unknown>;
const { imap: activeImap, ...activeEmail } = activeEmailWithInbound as Record<
  string,
  unknown
>;
const activePlugins: Record<string, unknown> = {
  ...activePluginsBesideEmail,
  email: activeEmail,
};
const {
  remove: activeRemove,
  imageModel: activeImageModel,
  ...activeRest
} = active;
const crossover: Record<string, unknown> = {
  ...activeRest,
  add: (active["add"] as string[]).filter(
    (name) =>
      ![
        "contact",
        "discussions",
        "hacker-news",
        "opportunity",
        "email-workflows",
      ].includes(name),
  ),
  plugins: activePlugins,
};

describe("active capability-bundle contract", () => {
  it("matches the reviewed professional migration target, plus the contact door", () => {
    expect(crossover).toEqual(reviewedTarget);
    expect(active["add"]).toEqual([
      "obsidian-vault",
      "contact",
      "discussions",
      "hacker-news",
      "opportunity",
      "email-workflows",
    ]);
    expect(activeOpportunity).toEqual({ defaultApplicant: "personal" });
    // npm publish notices are filed as automated mail: no AI call, not in
    // the Inbox.
    expect(activeEmailWorkflows).toEqual({ automatedSenders: ["npmjs.com"] });
    // Triage reads the owner's mailbox with credentials from the env; the
    // default IDLE mode takes mail as it arrives.
    expect(activeImap).toEqual({
      host: "imap.migadu.com",
      port: 993,
      user: "${IMAP_USER}",
      password: "${IMAP_PASSWORD}",
      mailbox: "INBOX",
    });
    // Only the brain's own domain is watched, which needs no config;
    // paperstage.tech and rizom.ai watch their own.
    expect(activeHackerNews).toBeUndefined();
    // No conversation summaries, decisions or action items on this brain.
    expect(activeRemove).toEqual(["conversation-memory"]);
    expect(activeImageModel).toBe("openai:gpt-image-2");
    // The plugin derives the intake origin, preview host and Inbox link from
    // the brain's own site, and refuses them as configuration: the web
    // container does not boot with them.
    for (const derived of [
      ["intake", "http", "origin"],
      ["intake", "http", "trustForwardedProto"],
      ["intake", "inboxUrl"],
      ["intake", "preview"],
    ])
      expect(activeContact).not.toHaveProperty(derived);
    expect(activeContact).toMatchObject({
      intake: { delivery: { maxAttempts: 3 } },
    });
    // Requests are kept until the owner deletes them; the intake has no
    // retention or storage caps, and refuses a storage block at boot.
    expect(
      (activeContact as { intake: Record<string, unknown> }).intake,
    ).not.toHaveProperty("storage");
    // Without a recipient every contact alert fails and waits unseen.
    expect(activeNotifications).toEqual({
      defaultRecipient: { type: "email", address: "${SETUP_EMAIL_TO}" },
    });
    expect(active["bundleContract"]).toBe("capability-bundles-v1");
    expect(active["bundles"]).toEqual([
      "core",
      "media",
      "automation",
      "web",
      "chat",
      "site",
      "publishing",
      "federation",
    ]);
  });

  it("preserves every configured plugin block under the canonical names", () => {
    const targetPlugins = reviewedTarget["plugins"] as Record<string, unknown>;

    expect(Object.keys(activePlugins)).toHaveLength(10);
    expect(activePlugins).toEqual(targetPlugins);
    // Studio takes no configuration here. Its schema is strict, so a leftover
    // key drops Studio (and contact, which depends on it) from the app.
    expect(activePlugins["studio"]).toBeUndefined();
    expect(activePlugins["cms"]).toBeUndefined();
  });
});
