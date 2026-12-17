/**
 * What the phone app shows (K44, Maher 2026-12-17): the phone is for
 * talking, reading and looking after your account, with the main things
 * only, as Discord keeps its phone app small. What is off here stays on the
 * desktop app and the web; the code stays, so a switch brings it back.
 */
export const ON_PHONE = {
  /** The Discover tab and its entries (an invite link still opens a server) */
  discover: false,
  /** The designs gallery and its creators */
  designs: false,
  /** Copy a server's setup when creating one */
  copyServer: false,
  /**
   * Server builders: lobby design, welcome questions, tickets setup,
   * insights, audit log, apps (assistant, bots, webhooks), emoji and
   * soundboard uploads, safety filters. Moderation and the basics stay.
   */
  serverBuilders: false,
  /** Exporting your data (a big download, for a computer) */
  myDataExport: false,
} as const;
