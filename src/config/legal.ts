export type LegalPageId = "privacy" | "terms" | "legal" | "licenses";

/**
 * Public operator contact details displayed on the Privacy Policy and Legal Notice.
 */
export const LEGAL_OPERATOR = {
  websiteName: "Moon Workspace",
  domain: "moon-digital-workspace.com",
  websiteUrl: "https://moon-digital-workspace.com",
  githubUrl: "https://github.com/aligdalgic21-wq/Moon",
  githubRepo: "aligdalgic21-wq/Moon",
  operatorName: "Ali Dalgic",
  responsiblePerson: "Ali Dalgic",
  contactEmail: "ali.g.dalgic.21@gmail.com",
  lastUpdated: "December 15, 2026",
} as const;

export const LEGAL_PATHS: Record<LegalPageId, string> = {
  privacy: "/privacy",
  terms: "/terms",
  legal: "/legal",
  licenses: "/licenses",
};

export function parseLegalPageFromPath(pathname: string): LegalPageId | null {
  const clean = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (clean === "/privacy" || clean === "/privacy-policy") return "privacy";
  if (clean === "/terms" || clean === "/terms-of-use") return "terms";
  if (clean === "/legal" || clean === "/impressum" || clean === "/legal-notice") return "legal";
  if (clean === "/licenses" || clean === "/open-source") return "licenses";
  return null;
}
