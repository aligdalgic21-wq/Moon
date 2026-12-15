import React from "react";
import {
  ArrowLeft,
  BookOpenCheck,
  ExternalLink,
  FileText,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { LEGAL_OPERATOR, type LegalPageId } from "../config/legal";
import { MOON_FONTS } from "../utils/fonts";
import { useI18n } from "../i18n";
import { GithubIcon } from "./GithubIcon";

interface LegalPagesViewProps {
  page: LegalPageId;
  onSelectPage: (page: LegalPageId) => void;
  onBack: () => void;
}

const TABS: Array<{
  id: LegalPageId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "privacy", label: "Privacy Policy", shortLabel: "Privacy", icon: ShieldCheck },
  { id: "terms", label: "Terms of Use", shortLabel: "Terms", icon: FileText },
  { id: "legal", label: "Legal Notice (Impressum)", shortLabel: "Legal Notice", icon: Scale },
  { id: "licenses", label: "Open Source Licenses", shortLabel: "Licenses", icon: BookOpenCheck },
];

const OSS_PACKAGES = [
  {
    name: "React & React DOM",
    author: "Meta Platforms, Inc.",
    license: "MIT License",
    url: "https://github.com/facebook/react/blob/main/LICENSE",
    role: "User interface rendering library",
  },
  {
    name: "PDF.js (pdfjs-dist)",
    author: "Mozilla Foundation",
    license: "Apache License 2.0",
    url: "https://github.com/mozilla/pdf.js/blob/master/LICENSE",
    role: "Client-side PDF rendering and text extraction",
  },
  {
    name: "pdf-lib",
    author: "Andrew Dillon",
    license: "MIT License",
    url: "https://github.com/Hopding/pdf-lib/blob/master/LICENSE.md",
    role: "Client-side PDF editing, merging, splitting, and annotation export",
  },
  {
    name: "Lucide React (lucide-react)",
    author: "Lucide Contributors",
    license: "ISC License",
    url: "https://github.com/lucide-icons/lucide/blob/main/LICENSE",
    role: "Vector interface icons",
  },
  {
    name: "Tailwind CSS",
    author: "Tailwind Labs, Inc.",
    license: "MIT License",
    url: "https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE",
    role: "Utility CSS styling framework",
  },
];

export const LegalPagesView: React.FC<LegalPagesViewProps> = ({
  page,
  onSelectPage,
  onBack,
}) => {
  const { t } = useI18n();
  const oflFonts = MOON_FONTS.filter((f) => f.name !== "Roboto");
  const apacheFonts = MOON_FONTS.filter((f) => f.name === "Roboto");

  const getTabLabels = (id: LegalPageId) => {
    if (id === "privacy") return { full: t("legal.privacyFull"), short: t("legal.privacy") };
    if (id === "terms") return { full: t("legal.termsFull"), short: t("legal.terms") };
    if (id === "legal") return { full: t("legal.legalFull"), short: t("legal.legal") };
    return { full: t("legal.licensesFull"), short: t("legal.licenses") };
  };

  return (
    <div className="h-full overflow-y-auto bg-[#F4F6FA]">
      {/* Sticky Top Legal Bar */}
      <div className="sticky top-0 z-20 border-b border-[#E2E6EE] bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#334155] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t("legal.backToMoon")}
          </button>

          <nav
            aria-label={t("legal.sectionTitle")}
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E9F0] bg-[#F8FAFC] p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = page === tab.id;
              const labels = getTabLabels(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectPage(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#2563EB] text-white shadow-2xs"
                      : "text-[#475569] hover:bg-white hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{labels.full}</span>
                  <span className="sm:hidden">{labels.short}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Legal Document Body */}
      <div className="select-text mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <article className="rounded-3xl border border-[#E2E6EE] bg-white p-6 shadow-2xs sm:p-10">
          {page === "privacy" && (
            <div className="space-y-6 text-sm leading-relaxed text-[#334155]">
              <header className="border-b border-[#EEF1F6] pb-5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#1D4ED8]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Privacy Policy
                </div>
                <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                  Privacy Policy
                </h1>
                <p className="mt-1 text-xs text-[#64748B]">
                  Last updated: {LEGAL_OPERATOR.lastUpdated} · Applies to{" "}
                  {LEGAL_OPERATOR.websiteName} (
                  <a
                    href={LEGAL_OPERATOR.websiteUrl}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.domain}
                  </a>
                  )
                </p>
              </header>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">1. Overview &amp; Controller</h2>
                <p>
                  {LEGAL_OPERATOR.websiteName} (accessible at{" "}
                  <a
                    href={LEGAL_OPERATOR.websiteUrl}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.websiteUrl}
                  </a>
                  ) is designed as a local-first digital workspace for PDF notes, documents,
                  presentations, and spreadsheets. We do not require user accounts, we do not set
                  tracking cookies, we do not serve advertisements, and we do not sell personal data.
                </p>
                <div className="rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] p-4 text-xs leading-6 text-[#334155]">
                  <div className="font-bold text-[#0F172A]">Responsible Party / Data Controller</div>
                  <div>{LEGAL_OPERATOR.operatorName}</div>
                  <div>
                    Website:{" "}
                    <a
                      href={LEGAL_OPERATOR.websiteUrl}
                      className="font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.websiteUrl}
                    </a>
                  </div>
                  <div>
                    Email:{" "}
                    <a
                      href={`mailto:${LEGAL_OPERATOR.contactEmail}`}
                      className="font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.contactEmail}
                    </a>
                  </div>
                  <div>
                    Source Code (GitHub):{" "}
                    <a
                      href={LEGAL_OPERATOR.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.githubUrl}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  2. Local Browser Storage (Your Files Stay on Your Device)
                </h2>
                <p>
                  All files you create, import, or export—including PDFs, handwritten strokes,
                  annotations, page thumbnails, folders, documents, presentations, spreadsheets,
                  scratchpad notes, and workspace preferences—are processed and stored{" "}
                  <strong>exclusively inside your web browser</strong> using{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">localStorage</code>,{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">IndexedDB</code>, and
                  your browser&apos;s{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">Cache Storage</code>{" "}
                  (including a local PDF binary mirror for offline and Safari resilience). Your
                  documents are never uploaded to or read by our servers.
                </p>
                <p>
                  To enable reliable offline access, the app registers a local Service Worker that
                  caches static application files (HTML, JavaScript, CSS, icons, and local PDF.js
                  rendering assets) in Cache Storage and requests persistent browser storage (
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    navigator.storage.persist()
                  </code>
                  ) so the browser is less likely to evict your notes automatically. Because
                  browser storage is strictly isolated per origin (
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    {LEGAL_OPERATOR.websiteUrl}
                  </code>
                  ), files created under an earlier host URL stay in that origin&apos;s storage and
                  can be moved anytime via{" "}
                  <strong>Settings → Storage &amp; Backup</strong>. You can export or permanently
                  delete all locally stored data at any time in Settings or your browser&apos;s
                  site data controls.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  3. Hosting, Custom Domain &amp; Content Delivery (Cloudflare)
                </h2>
                <p>
                  This website (
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    {LEGAL_OPERATOR.domain}
                  </code>
                  ) is hosted and delivered over HTTPS/TLS via{" "}
                  <strong>Cloudflare Workers &amp; Static Assets</strong>, operated by{" "}
                  <strong>Cloudflare, Inc.</strong> (101 Townsend St, San Francisco, CA 94107,
                  USA), which also provides DNS resolution and DDoS/abuse mitigation. When you
                  access the site, Cloudflare processes standard technical connection data (such as
                  IP address, requested URL, timestamp, HTTP status, referrer, and browser user
                  agent) to deliver assets reliably and protect the service against abuse
                  (legitimate interest, Art. 6(1)(f) GDPR). Minimal operational health-check
                  diagnostics (edge region code and timestamp on{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">/api/health</code>) do
                  not include user files or personal identifiers. Data transfers to the USA are
                  safeguarded under the EU–US Data Privacy Framework and Standard Contractual
                  Clauses. See{" "}
                  <a
                    href="https://www.cloudflare.com/privacypolicy/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                  >
                    Cloudflare&apos;s Privacy Policy
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  4. Privacy-First Analytics (Cloudflare Web Analytics)
                </h2>
                <p>
                  We use <strong>Cloudflare Web Analytics</strong> (loaded from{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    static.cloudflareinsights.com
                  </code>
                  ) on{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    {LEGAL_OPERATOR.domain}
                  </code>{" "}
                  to understand aggregate page views and site performance (Core Web Vitals).
                  Cloudflare Web Analytics is <strong>cookie-free</strong> and does not use
                  client-side state (such as cookies or localStorage) to track individuals across
                  sites or build personal profiles (legitimate interest, Art. 6(1)(f) GDPR).
                  Because no tracking cookies are set, no cookie consent banner is required for
                  analytics.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  5. External Web Fonts (Google Fonts)
                </h2>
                <p>
                  To provide consistent typography across notes, documents, and slides, this site
                  loads open-source web fonts from <strong>Google Fonts</strong> (
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    fonts.googleapis.com
                  </code>{" "}
                  and{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    fonts.gstatic.com
                  </code>
                  ), operated by Google LLC / Google Ireland Limited. When your browser requests
                  these font files while online, standard technical request data (including your IP
                  address) is transmitted to Google&apos;s servers; once fetched, the local Service
                  Worker caches font files in your browser to reduce repeat requests and enable
                  offline rendering. More information is available in{" "}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                  >
                    Google&apos;s Privacy Policy
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  6. Email Inquiries &amp; External Links (GitHub)
                </h2>
                <p>
                  If you contact us by email at{" "}
                  <a
                    href={`mailto:${LEGAL_OPERATOR.contactEmail}`}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.contactEmail}
                  </a>
                  , we process your email address and message solely to respond to your inquiry
                  (Art. 6(1)(b) / Art. 6(1)(f) GDPR) and delete the correspondence once it is no
                  longer required, unless statutory retention obligations apply.
                </p>
                <p>
                  This website contains optional outbound links to external websites, including our
                  public source code repository on{" "}
                  <a
                    href={LEGAL_OPERATOR.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                  >
                    GitHub ({LEGAL_OPERATOR.githubRepo})
                    <ExternalLink className="h-3 w-3" />
                  </a>{" "}
                  (operated by GitHub, Inc.) and third-party license pages. No data is transmitted
                  to GitHub unless you actively click an external link, after which the external
                  provider&apos;s privacy policy applies.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  7. Your Privacy Rights (GDPR / Applicable Laws)
                </h2>
                <p>
                  Depending on your location (including the European Economic Area, UK, and
                  Switzerland), you have the right to request information about personal data
                  processed about you, request correction or deletion, request data portability,
                  restrict or object to processing, and lodge a complaint with your local data
                  protection supervisory authority. Because we do not maintain user accounts or
                  server-side document databases, you can erase all locally saved workspace content
                  directly in your browser at any time, or contact us at{" "}
                  <a
                    href={`mailto:${LEGAL_OPERATOR.contactEmail}`}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.contactEmail}
                  </a>
                  .
                </p>
              </section>
            </div>
          )}

          {page === "terms" && (
            <div className="space-y-6 text-sm leading-relaxed text-[#334155]">
              <header className="border-b border-[#EEF1F6] pb-5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#1D4ED8]">
                  <FileText className="h-3.5 w-3.5" />
                  Terms of Use
                </div>
                <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                  Terms of Use
                </h1>
                <p className="mt-1 text-xs text-[#64748B]">
                  Last updated: {LEGAL_OPERATOR.lastUpdated} · Applies to{" "}
                  {LEGAL_OPERATOR.websiteName} (
                  <a
                    href={LEGAL_OPERATOR.websiteUrl}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.domain}
                  </a>
                  )
                </p>
              </header>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">1. Scope &amp; Acceptance</h2>
                <p>
                  By accessing or using {LEGAL_OPERATOR.websiteName} at{" "}
                  <a
                    href={LEGAL_OPERATOR.websiteUrl}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.domain}
                  </a>
                  , you agree to these Terms of Use. The application is provided free of charge for
                  personal, educational, and general productivity purposes.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  2. Local Storage &amp; Your Backup Responsibility
                </h2>
                <p>
                  All notes, PDFs, documents, slides, and spreadsheets are saved locally in your
                  browser&apos;s storage for{" "}
                  <code className="rounded bg-[#F1F5F9] px-1 py-0.5 text-xs">
                    {LEGAL_OPERATOR.domain}
                  </code>{" "}
                  rather than on a remote cloud server. Clearing browser cache/site data, using
                  Private/Incognito browsing, uninstalling the browser, or losing device access may
                  permanently delete locally stored files. You are solely responsible for exporting
                  and backing up important documents regularly (for example, via PDF export or{" "}
                  <strong>Settings → Storage &amp; Backup → Export Workspace Backup (.json)</strong>
                  ).
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  3. Your Content &amp; Acceptable Use
                </h2>
                <p>
                  You retain full ownership and responsibility for all documents, PDFs, images, and
                  notes you create, import, or export using {LEGAL_OPERATOR.websiteName}. You agree
                  to use the application lawfully and only with content you have the right to edit
                  or process, and not to attempt to disrupt or abuse the hosting infrastructure.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  4. Intellectual Property &amp; Source Code
                </h2>
                <p>
                  The {LEGAL_OPERATOR.websiteName} interface, branding, and custom source code
                  belong to the operator. The project repository is published on{" "}
                  <a
                    href={LEGAL_OPERATOR.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#2563EB] hover:underline"
                  >
                    GitHub ({LEGAL_OPERATOR.githubRepo})
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  . Third-party open-source libraries and fonts remain the property of their
                  respective authors under their open-source licenses (see the{" "}
                  <button
                    type="button"
                    onClick={() => onSelectPage("licenses")}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    Open Source Licenses
                  </button>{" "}
                  page).
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  5. Disclaimer of Warranties &amp; Limitation of Liability
                </h2>
                <p>
                  {LEGAL_OPERATOR.websiteName} is provided on an &ldquo;as is&rdquo; and &ldquo;as
                  available&rdquo; basis without warranties of any kind, whether express or
                  implied, including uninterrupted availability or fitness for a particular
                  purpose. To the maximum extent permitted by applicable law, the operator shall
                  not be liable for indirect, incidental, or consequential damages, including loss
                  of locally stored browser data. Nothing in these terms excludes liability where
                  exclusion is prohibited by mandatory statutory law (such as intent, gross
                  negligence, or injury to life, body, or health).
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">6. Changes &amp; Contact</h2>
                <p>
                  We may update the service or these Terms from time to time. Questions regarding
                  these Terms can be directed to{" "}
                  <a
                    href={`mailto:${LEGAL_OPERATOR.contactEmail}`}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.contactEmail}
                  </a>
                  .
                </p>
              </section>
            </div>
          )}

          {page === "legal" && (
            <div className="space-y-6 text-sm leading-relaxed text-[#334155]">
              <header className="border-b border-[#EEF1F6] pb-5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#1D4ED8]">
                  <Scale className="h-3.5 w-3.5" />
                  Legal Notice / Impressum
                </div>
                <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                  Legal Notice (Impressum)
                </h1>
                <p className="mt-1 text-xs text-[#64748B]">
                  Statutory provider identification &amp; website disclosure
                </p>
              </header>

              <section className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] p-4 space-y-1">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Website Operator
                  </h2>
                  <div className="font-bold text-[#0F172A]">{LEGAL_OPERATOR.operatorName}</div>
                  <div className="text-xs text-[#64748B]">
                    Independent non-commercial web project
                  </div>
                  <div className="pt-1 text-xs">
                    <span className="font-semibold text-[#0F172A]">Website:</span>{" "}
                    <a
                      href={LEGAL_OPERATOR.websiteUrl}
                      className="font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.websiteUrl}
                    </a>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] p-4 space-y-1.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Contact &amp; Source Code
                  </h2>
                  <div>
                    <span className="font-semibold text-[#0F172A]">Email:</span>{" "}
                    <a
                      href={`mailto:${LEGAL_OPERATOR.contactEmail}`}
                      className="font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.contactEmail}
                    </a>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0F172A]">GitHub:</span>{" "}
                    <a
                      href={LEGAL_OPERATOR.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
                    >
                      {LEGAL_OPERATOR.githubRepo}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Editorial Responsibility
                </h2>
                <p>
                  Responsible for content: <strong>{LEGAL_OPERATOR.responsiblePerson}</strong>.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">Technical Hosting</h2>
                <p>
                  Hosted on{" "}
                  <a
                    href={LEGAL_OPERATOR.websiteUrl}
                    className="font-semibold text-[#2563EB] hover:underline"
                  >
                    {LEGAL_OPERATOR.domain}
                  </a>{" "}
                  via Cloudflare Workers &amp; Static Assets — Cloudflare, Inc., 101 Townsend St,
                  San Francisco, CA 94107, USA.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Liability for Content &amp; External Links
                </h2>
                <p>
                  We take care to keep the content of this web application accurate and up to date,
                  but cannot guarantee completeness or perpetual accuracy. Where external websites
                  are linked, the respective operators are solely responsible for their linked
                  pages.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Consumer Dispute Resolution
                </h2>
                <p>
                  We are neither willing nor obliged to participate in dispute resolution
                  proceedings before a consumer arbitration board.
                </p>
              </section>
            </div>
          )}

          {page === "licenses" && (
            <div className="space-y-6 text-sm leading-relaxed text-[#334155]">
              <header className="border-b border-[#EEF1F6] pb-5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-bold text-[#1D4ED8]">
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  Open Source Attributions
                </div>
                <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-3xl">
                  Open Source Licenses &amp; Fonts
                </h1>
                <p className="mt-1 text-xs text-[#64748B]">
                  {LEGAL_OPERATOR.websiteName} is built using permissive open-source software and
                  openly licensed typefaces.
                </p>
              </header>

              <section className="space-y-3">
                <h2 className="text-base font-bold text-[#0F172A]">Project Source Code</h2>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] px-4 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                      <GithubIcon className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-[#0F172A]">
                        {LEGAL_OPERATOR.websiteName} on GitHub
                      </div>
                      <div className="truncate text-xs text-[#64748B]">
                        {LEGAL_OPERATOR.githubRepo} · Source code &amp; updates
                      </div>
                    </div>
                  </div>
                  <a
                    href={LEGAL_OPERATOR.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DCE1EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#2563EB] hover:text-[#1D4ED8]"
                  >
                    View Repository
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-bold text-[#0F172A]">Core Software Libraries</h2>
                <div className="divide-y divide-[#EEF1F6] overflow-hidden rounded-2xl border border-[#E5E9F0]">
                  {OSS_PACKAGES.map((pkg) => (
                    <div
                      key={pkg.name}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F172A]">{pkg.name}</div>
                        <div className="text-xs text-[#64748B]">
                          {pkg.role} · {pkg.author}
                        </div>
                      </div>
                      <a
                        href={pkg.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE1EA] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:border-[#2563EB] hover:bg-[#EFF6FF]"
                      >
                        {pkg.license}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Public Web Fonts ({MOON_FONTS.length} Google Fonts)
                </h2>
                <div className="rounded-2xl border border-[#E5E9F0] bg-[#F8FAFC] p-4 space-y-3 text-xs">
                  <div>
                    <div className="font-bold text-[#0F172A]">
                      SIL Open Font License 1.1 ({oflFonts.length} font families)
                    </div>
                    <p className="mt-1 leading-relaxed text-[#475569]">
                      {oflFonts.map((f) => f.name).join(" · ")}
                    </p>
                  </div>
                  <div className="border-t border-[#E5E9F0] pt-3">
                    <div className="font-bold text-[#0F172A]">
                      Apache License 2.0 ({apacheFonts.length} font family)
                    </div>
                    <p className="mt-1 leading-relaxed text-[#475569]">
                      {apacheFonts.map((f) => f.name).join(" · ")}
                    </p>
                  </div>
                  <div className="border-t border-[#E5E9F0] pt-2.5 text-[11px] text-[#64748B]">
                    All typefaces are open-source fonts provided via{" "}
                    <a
                      href="https://fonts.google.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[#2563EB] hover:underline"
                    >
                      Google Fonts
                    </a>{" "}
                    and free for public and commercial use under their respective licenses.
                  </div>
                </div>
              </section>
            </div>
          )}
        </article>
      </div>
    </div>
  );
};
