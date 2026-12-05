/** Draft policy configuration; confirm operator details and support mailbox before publication. */
export const LEGAL = {
  productName: "Aggregator",
  siteUrl: "https://aggeregate.tech",
  supportEmail: "support@aggeregate.tech",
  /** Shown as "Last updated" on every page. ISO date, rendered by date-fns. */
  effectiveDate: "2026-12-04",

  /**
   * Operator-supplied identity fields — confirm before publication.
   * `operator` is the name that appears as the contracting party. If you trade
   * as a sole proprietor, use your own name; if you have a company, the
   * registered name. `jurisdiction` is the country whose law governs.
   */
  operator: "Harsh Chauhan",
  jurisdiction: "India",

  /** Proposed refund window if paid plans launch. */
  refundDays: 14,
} as const;
