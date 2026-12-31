/**
 * What the phone app shows. Until 2026-12-31 it kept to the main things only
 * (K44, 2026-12-17). Since then the phone is a full copy of the desktop app
 * (Maher, 2026-12-31), so everything whose screens work here is on; a switch
 * still hides one part everywhere at once.
 */
export const ON_PHONE = {
  /** The Discover tab and its entries */
  discover: true,
  /** The designs gallery and its creators */
  designs: true,
  /** Copy a server's setup when creating one */
  copyServer: true,
  /**
   * Server builders: lobby design, welcome questions, tickets setup,
   * insights, audit log, apps (assistant, bots, webhooks), emoji and
   * soundboard uploads, safety filters.
   */
  serverBuilders: true,
  /** Exporting your data */
  myDataExport: true,
} as const;
