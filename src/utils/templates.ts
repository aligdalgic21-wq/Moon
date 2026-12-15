import type {
  MoonDocData,
  MoonSheetWorkbookData,
  MoonSlideDeckData,
  MoonSlideItem,
  SlideLayout,
} from "../types/workspace";

export { SLIDE_TEMPLATES, type SlideTemplate } from "./slideTemplates";

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/* ---------------- BLANK DEFAULTS (ZERO PRE-FILLED TEXT) ---------------- */

export function createBlankDocData(): MoonDocData {
  return {
    html: "",
    fontFamily: "Inter",
    fontSize: "15px",
    pageSize: "letter",
    orientation: "portrait",
    margins: "normal",
    headerText: "",
    footerText: "",
    showPageNumbers: false,
    comments: [],
  };
}

export function createBlankSlideDeckData(): MoonSlideDeckData {
  return {
    theme: "crimson-classic",
    slides: [createSlideFromLayout("title")],
  };
}

export function createBlankSheetData(): MoonSheetWorkbookData {
  return {
    activeTabId: "tab-1",
    tabs: [{ id: "tab-1", name: "Sheet 1", cells: {} }],
  };
}

/* ---------------- MOONDOC TEMPLATES (12 CLASSIC SUITE-STYLE BLUEPRINTS) ---------------- */

export interface DocTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  data: MoonDocData;
}

export const DOC_TEMPLATES: DocTemplate[] = [
  {
    id: "doc-resume",
    name: "Blue Accent Modern Resume",
    category: "Career",
    themeLabel: "Classic Blue",
    description: "Clean chronological resume with crisp blue section bars, work history, education, and skills.",
    data: {
      html: `<h1>ELENA ROSTOVA</h1>
<p><strong>Senior Product Designer</strong> · San Francisco, CA · (415) 555-0182 · elena.rostova@example.com · linkedin.com/in/erostova</p>
<h2>Objective &amp; Profile</h2>
<p>Detail-oriented Product Designer with 8+ years of experience building intuitive enterprise software, design systems, and data-rich workflows for teams of 400,000+ monthly active users.</p>
<h2>Experience</h2>
<h3>Lead Product Designer | Meridian Logistics Inc. | 2023 – Present</h3>
<ul>
  <li>Redesigned the regional fleet dispatch console across 14 hubs, reducing daily route planning time by 42%.</li>
  <li>Established a unified 48-component accessibility library adopted across 6 engineering squads.</li>
  <li>Conducted 60+ customer interviews to raise core workflow satisfaction from 3.9 to 4.7 / 5.0.</li>
</ul>
<h3>Senior Product Designer | Northstar Financial Group | 2020 – 2023</h3>
<ul>
  <li>Led the self-serve billing and expense portal redesign, reducing monthly support volume by 34%.</li>
  <li>Partnered with frontend engineers to cut mobile form validation errors by 28%.</li>
</ul>
<h2>Education</h2>
<table>
  <thead><tr><th>Degree</th><th>Institution</th><th>Year</th></tr></thead>
  <tbody>
    <tr><td>B.F.A. Graphic &amp; Interaction Design</td><td>Rhode Island School of Design</td><td>2018</td></tr>
  </tbody>
</table>
<h2>Core Skills</h2>
<p>Design Systems · Wireframing &amp; Prototyping · User Research · Accessibility (WCAG AA) · Information Architecture · Data Visualization</p>`,
      fontFamily: "Inter",
      fontSize: "14px",
      accentColor: "#2B579A",
      themeName: "Classic Blue",
      pageSize: "letter",
      orientation: "portrait",
      margins: "narrow",
      headerText: "",
      footerText: "Elena Rostova · Curriculum Vitae",
      showPageNumbers: false,
      comments: [],
    },
  },
  {
    id: "doc-cover-letter",
    name: "Executive Cover Letter",
    category: "Career",
    themeLabel: "Classic Blue",
    description: "Matching formal cover letter with clean letterhead, recipient block, and three-part narrative.",
    data: {
      html: `<h1>ELENA ROSTOVA</h1>
<p>San Francisco, CA · (415) 555-0182 · elena.rostova@example.com</p>
<hr/>
<p>January 14, 2027</p>
<p><strong>Hiring Committee — Product Design</strong><br/>Crestline Systems Corporation<br/>500 Howard Street, Suite 900<br/>San Francisco, CA 94105</p>
<p>Dear Hiring Manager,</p>
<p>I am writing to express my strong interest in the Principal Product Designer position at Crestline Systems. Over the past eight years, I have specialized in simplifying high-density operational software into calm, fast tools that enterprise teams rely on daily.</p>
<p>Most recently at Meridian Logistics, I led the redesign of our multi-hub dispatch platform and established a cross-functional component library adopted by six product teams. That initiative cut customer onboarding time by 42% and lifted overall satisfaction scores to 4.7 out of 5.</p>
<p>I would welcome the opportunity to discuss how my background in design systems and user research can support Crestline's upcoming platform roadmap. Thank you for your time and consideration.</p>
<p>Sincerely,</p>
<p><strong>Elena Rostova</strong></p>`,
      fontFamily: "Lato",
      fontSize: "15px",
      accentColor: "#2B579A",
      themeName: "Classic Blue",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "",
      footerText: "Cover Letter · Elena Rostova",
      showPageNumbers: false,
      comments: [],
    },
  },
  {
    id: "doc-annual-report",
    name: "Annual Business Report",
    category: "Reports",
    themeLabel: "Madison Navy",
    description: "Structured corporate annual report with executive highlights, financial summary, and regional tables.",
    data: {
      html: `<h1>2026 Annual Business Report</h1>
<p><strong>Company:</strong> Northstar Commerce Group · <strong>Fiscal Year Ended:</strong> December 31, 2026</p>
<blockquote>“Disciplined growth, customer retention, and operational clarity delivered our strongest financial year to date.”</blockquote>
<h2>1. Financial Performance Summary</h2>
<table>
  <thead><tr><th>Metric</th><th>FY 2025</th><th>FY 2026</th><th>YoY Change</th></tr></thead>
  <tbody>
    <tr><td>Total Annual Revenue</td><td>$21.40M</td><td>$25.85M</td><td>+20.8%</td></tr>
    <tr><td>Gross Profit Margin</td><td>69.1%</td><td>71.4%</td><td>+2.3 pts</td></tr>
    <tr><td>Operating Income (EBITDA)</td><td>$2.48M</td><td>$3.67M</td><td>+48.0%</td></tr>
    <tr><td>Active Enterprise Customers</td><td>312</td><td>398</td><td>+27.6%</td></tr>
  </tbody>
</table>
<h2>2. Revenue by Region</h2>
<table>
  <thead><tr><th>Region</th><th>FY 2026 Revenue</th><th>Share of Total</th><th>Growth</th></tr></thead>
  <tbody>
    <tr><td>North America</td><td>$17.58M</td><td>68%</td><td>+18%</td></tr>
    <tr><td>Europe</td><td>$6.20M</td><td>24%</td><td>+31%</td></tr>
    <tr><td>Asia-Pacific</td><td>$2.07M</td><td>8%</td><td>+19%</td></tr>
  </tbody>
</table>
<h2>3. Strategic Priorities for 2027</h2>
<ul>
  <li>Expand European regional billing and bilingual customer support hubs in Frankfurt and London.</li>
  <li>Invest in automated onboarding tools to reduce enterprise implementation time below 14 days.</li>
  <li>Maintain a minimum 15% EBITDA margin while scaling R&amp;D headcount by 12%.</li>
</ul>`,
      fontFamily: "Inter",
      fontSize: "15px",
      accentColor: "#1B365D",
      themeName: "Madison Navy",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "Northstar Commerce Group · FY 2026 Annual Report",
      footerText: "Annual Financial & Operations Review",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-invoice",
    name: "Classic Service Invoice",
    category: "Billing",
    themeLabel: "Classic Blue",
    description: "Clean printable client invoice with billing details, itemized rates table, tax, and payment terms.",
    data: {
      html: `<h1>INVOICE</h1>
<p><strong>Northwind Creative LLC</strong> · 420 Market St, Suite 500, San Francisco, CA 94105 · billing@northwind.example.com</p>
<table>
  <thead><tr><th>Bill To</th><th>Invoice Details</th></tr></thead>
  <tbody>
    <tr>
      <td><strong>Harbor Roasters Co.</strong><br/>Accounts Payable<br/>815 Pike Street, Seattle, WA 98101</td>
      <td><strong>Invoice #:</strong> INV-2027-1048<br/><strong>Issue Date:</strong> January 15, 2027<br/><strong>Due Date:</strong> February 14, 2027 (Net 30)</td>
    </tr>
  </tbody>
</table>
<h2>Itemized Services</h2>
<table>
  <thead><tr><th>Description</th><th>Qty / Hrs</th><th>Unit Rate</th><th>Amount</th></tr></thead>
  <tbody>
    <tr><td>Brand Identity &amp; Typography Guidelines</td><td>18 hrs</td><td>$150.00</td><td>$2,700.00</td></tr>
    <tr><td>Storefront Responsive UI Prototypes</td><td>24 hrs</td><td>$165.00</td><td>$3,960.00</td></tr>
    <tr><td>Packaging Layout &amp; Print Production Files</td><td>12 hrs</td><td>$140.00</td><td>$1,680.00</td></tr>
    <tr><td><strong>Subtotal</strong></td><td></td><td></td><td><strong>$8,340.00</strong></td></tr>
    <tr><td>Sales Tax (8.5%)</td><td></td><td></td><td>$708.90</td></tr>
    <tr><td><strong>TOTAL DUE</strong></td><td></td><td></td><td><strong>$9,048.90</strong></td></tr>
  </tbody>
</table>
<h2>Payment Instructions</h2>
<p>Please remit payment via ACH bank transfer or check payable to <strong>Northwind Creative LLC</strong> within 30 days. Reference Invoice <strong>#INV-2027-1048</strong> on all transfers.</p>`,
      fontFamily: "Inter",
      fontSize: "14px",
      accentColor: "#2B579A",
      themeName: "Classic Blue",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "INVOICE #INV-2027-1048",
      footerText: "Thank you for your business · Net 30 Terms",
      showPageNumbers: false,
      comments: [],
    },
  },
  {
    id: "doc-proposal",
    name: "Business Proposal (Integral)",
    category: "Business",
    themeLabel: "Integral Teal",
    description: "Client-ready corporate proposal with scope, phased schedule table, pricing, and sign-off.",
    data: {
      html: `<h1>Digital Storefront Modernization Proposal</h1>
<p><strong>Prepared for:</strong> Harbor Roasters Co. · <strong>Prepared by:</strong> Northwind Creative · <strong>Date:</strong> January 12, 2027</p>
<h2>1. Executive Summary</h2>
<p>Harbor Roasters operates 14 busy neighborhood cafes and a growing online coffee subscription program. This proposal outlines a structured 8-week redesign to modernize the digital storefront, streamline mobile checkout, and lift recurring subscription conversion by 25%.</p>
<h2>2. Proposed Deliverables</h2>
<ul>
  <li><strong>Visual System Refresh:</strong> Updated color palette, legible product typography, and digital brand standards.</li>
  <li><strong>Storefront Architecture:</strong> Clean catalog browsing, roast recommendation quiz, and 2-step mobile checkout.</li>
  <li><strong>Subscriber Portal:</strong> Self-serve delivery frequency adjustments, pause/skip controls, and gift bundles.</li>
</ul>
<h2>3. Project Timeline</h2>
<table>
  <thead><tr><th>Phase</th><th>Deliverables</th><th>Owner</th><th>Schedule</th></tr></thead>
  <tbody>
    <tr><td>Phase 1 · Discovery</td><td>Analytics review, customer interviews &amp; sitemap</td><td>Strategy Lead</td><td>Weeks 1–2</td></tr>
    <tr><td>Phase 2 · Design</td><td>High-fidelity screens, prototypes &amp; usability tests</td><td>Design Lead</td><td>Weeks 3–5</td></tr>
    <tr><td>Phase 3 · Build &amp; Launch</td><td>Frontend engineering, QA &amp; team training</td><td>Engineering</td><td>Weeks 6–8</td></tr>
  </tbody>
</table>
<h2>4. Fee Schedule &amp; Authorization</h2>
<table>
  <thead><tr><th>Milestone</th><th>Payment Trigger</th><th>Fee</th></tr></thead>
  <tbody>
    <tr><td>Deposit (40%)</td><td>Signed approval &amp; project kickoff</td><td>$14,000</td></tr>
    <tr><td>Design Approval (35%)</td><td>Sign-off on interactive prototypes</td><td>$12,250</td></tr>
    <tr><td>Launch Handoff (25%)</td><td>Live deployment &amp; documentation</td><td>$8,750</td></tr>
  </tbody>
</table>
<p><strong>Client Approval:</strong> __________________________ &nbsp;&nbsp; <strong>Date:</strong> ______________</p>`,
      fontFamily: "DM Sans",
      fontSize: "15px",
      accentColor: "#0F5C66",
      themeName: "Integral Teal",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "Northwind Creative · Project Proposal",
      footerText: "Prepared for Harbor Roasters Co.",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-meeting",
    name: "Meeting Agenda & Minutes",
    category: "Operations",
    themeLabel: "Facet Emerald",
    description: "Classic Facet green meeting sheet with logistics grid, timed agenda, decisions, and action items.",
    data: {
      html: `<h1>Weekly Operations Meeting — Agenda &amp; Minutes</h1>
<table>
  <thead><tr><th>Date &amp; Time</th><th>Location</th><th>Facilitator</th><th>Attendees</th></tr></thead>
  <tbody>
    <tr><td>Mon, Jan 18, 2027 · 10:00 AM</td><td>Conference Room B / Video</td><td>Maya Lin</td><td>Engineering, Design, Finance, CS</td></tr>
  </tbody>
</table>
<h2>1. Timed Agenda</h2>
<table>
  <thead><tr><th>Duration</th><th>Topic</th><th>Presenter</th></tr></thead>
  <tbody>
    <tr><td>10 min</td><td>Review Sprint 14 completed deliverables &amp; KPI dashboard</td><td>Maya Lin</td></tr>
    <tr><td>15 min</td><td>Release v4.2 readiness &amp; QA sign-off check</td><td>Sam Patel</td></tr>
    <tr><td>10 min</td><td>Q1 regional onboarding capacity &amp; staffing</td><td>Jordan Lee</td></tr>
    <tr><td>10 min</td><td>Open blockers, decisions &amp; next week's priorities</td><td>All Leads</td></tr>
  </tbody>
</table>
<h2>2. Key Decisions Recorded</h2>
<ul>
  <li>Approved a staged 20% rollout on Thursday morning prior to full production release Friday.</li>
  <li>Confirmed renewal of the primary regional freight contract at an 8% annual discount.</li>
</ul>
<h2>3. Action Items</h2>
<table>
  <thead><tr><th>Action Item</th><th>Owner</th><th>Due Date</th><th>Status</th></tr></thead>
  <tbody>
    <tr><td>Complete mobile checkout load tests</td><td>Sam Patel</td><td>Jan 20</td><td>In Progress</td></tr>
    <tr><td>Publish updated billing FAQ articles</td><td>Elena Rostova</td><td>Jan 21</td><td>Ready</td></tr>
    <tr><td>Verify payment sandbox credentials</td><td>Jordan Lee</td><td>Jan 19</td><td>Attention</td></tr>
    <tr><td>Archive signed carrier agreement</td><td>Maya Lin</td><td>Jan 22</td><td>Complete</td></tr>
  </tbody>
</table>`,
      fontFamily: "Plus Jakarta Sans",
      fontSize: "14px",
      accentColor: "#217346",
      themeName: "Facet Emerald",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "Weekly Operations Sync · Minutes",
      footerText: "Internal Team Record",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-flyer",
    name: "Event Flyer & Announcement",
    category: "Events",
    themeLabel: "Ion Crimson",
    description: "High-impact single-page flyer with bold headline, program highlights, and venue details.",
    data: {
      html: `<h1>AUTUMN DESIGN &amp; ARCHITECTURE SYMPOSIUM</h1>
<p><strong>Hosted by Civic Arts Council</strong> · Thursday, October 16, 2027 · 9:00 AM – 4:30 PM · Civic Arts Hall</p>
<blockquote>“Join 300+ architects, urban planners, and designers for a full day of talks, studio exhibits, and workshops on walkable cities.”</blockquote>
<h2>Featured Highlights</h2>
<ul>
  <li><strong>Opening Keynote:</strong> Walkable Civic Districts &amp; Public Libraries — Prof. Nadia Alvarez</li>
  <li><strong>Technical Track:</strong> Mass Timber Mid-Rise Engineering — Henrik Lind, AIA</li>
  <li><strong>Afternoon Lab:</strong> Daylight Modeling &amp; Passive Cooling — Sora Takahashi</li>
  <li><strong>Evening Reception:</strong> Student Model Exhibition &amp; Courtyard Networking</li>
</ul>
<h2>Schedule at a Glance</h2>
<table>
  <thead><tr><th>Time</th><th>Program Session</th><th>Location</th></tr></thead>
  <tbody>
    <tr><td>08:15 AM</td><td>Registration, Coffee &amp; Badge Pickup</td><td>Main Lobby</td></tr>
    <tr><td>09:00 AM</td><td>Opening Keynote &amp; Morning Talks</td><td>Main Auditorium</td></tr>
    <tr><td>12:00 PM</td><td>Catered Lunch &amp; Exhibition Walk</td><td>North Atrium</td></tr>
    <tr><td>01:30 PM</td><td>Interactive Breakout Workshops</td><td>Design Labs 1–3</td></tr>
    <tr><td>04:30 PM</td><td>Closing Panel &amp; Reception</td><td>Courtyard</td></tr>
  </tbody>
</table>
<p><strong>RSVP &amp; Tickets:</strong> Reserve your seat at <strong>civicarts.example.org/symposium</strong> · General Admission Free with Registration</p>`,
      fontFamily: "Montserrat",
      fontSize: "15px",
      accentColor: "#B81D24",
      themeName: "Ion Crimson",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "OFFICIAL EVENT ANNOUNCEMENT",
      footerText: "Civic Arts Hall · 210 Park Avenue · Transit: Green Line Stop",
      showPageNumbers: false,
      comments: [],
    },
  },
  {
    id: "doc-newsletter",
    name: "Monthly Company Newsletter",
    category: "Media",
    themeLabel: "Gallery Slate",
    description: "Classic multi-section monthly digest with masthead, feature story, announcements, and key dates.",
    data: {
      html: `<h1>THE MERIDIAN MONTHLY</h1>
<p><strong>Issue 42 · January 2027</strong> · Team News, Customer Milestones &amp; Upcoming Events</p>
<hr/>
<h2>Feature Story: Opening Our Midwest Distribution Hub</h2>
<p>This month marks the official opening of our 45,000 sq ft Midwest fulfillment center in Chicago. Led by Regional Director Dana Kim, the facility cuts average two-day shipping distances across eight states by 34% and welcomes 28 new operations specialists to the Meridian family.</p>
<blockquote>“Faster regional fulfillment means fresher deliveries for our customers and fewer long-haul highway miles.”</blockquote>
<h2>Quick Team Announcements</h2>
<ul>
  <li><strong>New Benefits Portal:</strong> Open enrollment for 2027 wellness stipends closes January 31.</li>
  <li><strong>Welcome Aboard:</strong> Say hello to four new hires joining Engineering, Finance, and Customer Care.</li>
  <li><strong>Volunteer Day:</strong> Sign up for our February 12 community park restoration morning.</li>
</ul>
<h2>Upcoming Dates</h2>
<table>
  <thead><tr><th>Date</th><th>Event</th><th>Audience</th></tr></thead>
  <tbody>
    <tr><td>Jan 25</td><td>Q1 All-Hands Town Hall (11:00 AM)</td><td>All Staff</td></tr>
    <tr><td>Feb 04</td><td>Customer Advisory Board Lunch</td><td>Product &amp; CS</td></tr>
    <tr><td>Feb 12</td><td>Quarterly Community Volunteer Day</td><td>Regional Offices</td></tr>
  </tbody>
</table>`,
      fontFamily: "Source Serif 4",
      fontSize: "15px",
      accentColor: "#334155",
      themeName: "Gallery Slate",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "THE MERIDIAN MONTHLY · ISSUE 42",
      footerText: "Internal Communications · Submit news to newsletter@example.com",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-academic",
    name: "APA-Style Academic Paper",
    category: "Education",
    themeLabel: "Classic Academic",
    description: "Clean scholarly manuscript formatted with Title header, Abstract, Method, Results table, and References.",
    data: {
      html: `<h1>Urban Tree Canopy Density and Summer Surface Cooling in Mid-Sized Cities</h1>
<p><strong>Claire Bennett</strong><sup>1</sup> and <strong>Tomas Lindholm</strong><sup>2</sup><br/><sup>1</sup>Department of Urban Studies · <sup>2</sup>Environmental Geography Laboratory · Spring 2027</p>
<h2>Abstract</h2>
<p>Summer heatwaves present escalating public-health risks across mid-sized metropolitan corridors. Combining thermal satellite imagery and municipal street-tree inventories across eight cities (2018–2025), this study estimates the cooling effect of block-level tree canopy coverage on peak land-surface temperature (LST). Increasing canopy coverage from 15% to 35% lowers peak afternoon surface temperatures by an average of 2.9°C.</p>
<h2>1. Introduction</h2>
<p>While urban heat islands in megacities are well documented, mid-sized municipalities often lack empirical canopy targets for forestry budgets. Quantifying temperature reductions per percentage point of shade enables equitable street-planting prioritization.</p>
<h2>2. Method</h2>
<p>We construct a panel of 4,210 census block groups linking Landsat-9 thermal bands, LiDAR canopy height models, and impervious surface shares. Fixed-effects specifications control for elevation, proximity to water bodies, and building height.</p>
<h2>3. Results</h2>
<table>
  <thead><tr><th>Canopy Tier</th><th>Mean Peak LST (°C)</th><th>Cooling vs. Low</th><th>Blocks (n)</th></tr></thead>
  <tbody>
    <tr><td>Low (&lt; 15%)</td><td>38.4°C</td><td>Baseline</td><td>1,180</td></tr>
    <tr><td>Moderate (15%–30%)</td><td>36.6°C</td><td>-1.8°C</td><td>1,640</td></tr>
    <tr><td>High (&gt; 30%)</td><td>35.2°C</td><td>-3.2°C</td><td>1,390</td></tr>
  </tbody>
</table>
<h2>4. References</h2>
<ul>
  <li>Oke, T. R. (2017). <em>Urban Climates</em>. Cambridge University Press.</li>
  <li>Ziter, C. D., Pedersen, E. J., Kucharik, C. J., &amp; Turner, M. G. (2019). Scale-dependent interactions between tree canopy cover and impervious surfaces reduce daytime urban heat. <em>PNAS</em>, 116(15), 7575–7580.</li>
</ul>`,
      fontFamily: "Merriweather",
      fontSize: "14px",
      accentColor: "#1B365D",
      themeName: "Classic Academic",
      pageSize: "a4",
      orientation: "portrait",
      margins: "normal",
      headerText: "RUNNING HEAD: URBAN CANOPY AND SURFACE COOLING",
      footerText: "Bennett & Lindholm (2027)",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-status-report",
    name: "Project Status Report",
    category: "Operations",
    themeLabel: "Madison Navy",
    description: "Classic corporate RAG status summary with accomplishments, upcoming milestones, and risk log.",
    data: {
      html: `<h1>Project Status Report — Self-Serve Billing Portal</h1>
<table>
  <thead><tr><th>Project Manager</th><th>Reporting Period</th><th>Overall Status</th><th>Schedule</th><th>Budget</th></tr></thead>
  <tbody>
    <tr><td>Priya Nair</td><td>Jan 11 – Jan 17, 2027</td><td><strong>GREEN · On Track</strong></td><td>On Plan</td><td>-3.2% Under</td></tr>
  </tbody>
</table>
<h2>1. Executive Summary</h2>
<p>Development of the Self-Serve Team Billing Portal completed Milestone 2 on schedule. Payment method updates and automated PDF invoice downloads passed security review; prorated mid-cycle seat billing enters staging QA next Monday.</p>
<h2>2. Completed This Period</h2>
<ul>
  <li>Completed PCI compliance audit for tokenized card &amp; ACH storage.</li>
  <li>Shipped historical VAT invoice download endpoints across 50 test accounts.</li>
  <li>Finalized billing admin role permissions and audit-log entries.</li>
</ul>
<h2>3. Planned Next Period</h2>
<ul>
  <li>Run 50 historical proration test cases against Finance reconciliation scripts.</li>
  <li>Begin 2-week beta preview with 15 volunteer customer accounts.</li>
</ul>
<h2>4. Risks &amp; Mitigations</h2>
<table>
  <thead><tr><th>Risk Description</th><th>Severity</th><th>Mitigation Plan</th><th>Owner</th></tr></thead>
  <tbody>
    <tr><td>Multi-currency rounding variance</td><td>Medium</td><td>Validate against Finance ledger before GA</td><td>Alex Rivera</td></tr>
    <tr><td>Support ticket spike during migration</td><td>Low</td><td>Publish 2-minute walkthrough &amp; FAQ</td><td>Maya Lin</td></tr>
  </tbody>
</table>`,
      fontFamily: "Inter",
      fontSize: "14px",
      accentColor: "#1B365D",
      themeName: "Madison Navy",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "Project Status Report · Billing Portal",
      footerText: "PMO Weekly Reporting",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-onboarding",
    name: "Employee Onboarding Checklist",
    category: "HR & People",
    themeLabel: "Berlin Amber",
    description: "Structured Day 1, Week 1, and 30-Day new-hire checklist with owners and completion status.",
    data: {
      html: `<h1>New Employee Onboarding Checklist</h1>
<p><strong>Employee Name:</strong> [Full Name] · <strong>Role:</strong> [Job Title] · <strong>Start Date:</strong> [Date] · <strong>Manager:</strong> [Manager Name]</p>
<h2>Day 1 — Setup &amp; Welcome</h2>
<table>
  <thead><tr><th>Checklist Item</th><th>Responsible</th><th>Status</th></tr></thead>
  <tbody>
    <tr><td>Provision laptop, company email, SSO, and team chat access</td><td>IT Operations</td><td>[ ] Pending</td></tr>
    <tr><td>Complete tax, payroll direct deposit, and handbook sign-off</td><td>People Ops</td><td>[ ] Pending</td></tr>
    <tr><td>30-minute welcome coffee &amp; role overview with Manager</td><td>Manager</td><td>[ ] Pending</td></tr>
    <tr><td>Assign onboarding buddy &amp; tour team documentation hub</td><td>Onboarding Buddy</td><td>[ ] Pending</td></tr>
  </tbody>
</table>
<h2>Week 1 — Context &amp; Tools</h2>
<table>
  <thead><tr><th>Checklist Item</th><th>Responsible</th><th>Status</th></tr></thead>
  <tbody>
    <tr><td>Complete security awareness &amp; data privacy orientation</td><td>New Hire</td><td>[ ] Pending</td></tr>
    <tr><td>Schedule 1:1 introductions with 5 cross-functional partners</td><td>New Hire</td><td>[ ] Pending</td></tr>
    <tr><td>Ship first small starter project or shadow 2 customer calls</td><td>Manager &amp; Hire</td><td>[ ] Pending</td></tr>
  </tbody>
</table>
<h2>First 30 Days — Goals &amp; Check-In</h2>
<ul>
  <li>Review 30-60-90 day expectations and agree on key Q1 deliverables.</li>
  <li>Complete Day-30 feedback check-in with Manager and People Ops.</li>
</ul>`,
      fontFamily: "DM Sans",
      fontSize: "14px",
      accentColor: "#B45309",
      themeName: "Berlin Amber",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "People Operations · Onboarding Guide",
      footerText: "New Hire 30-Day Checklist",
      showPageNumbers: true,
      comments: [],
    },
  },
  {
    id: "doc-brochure",
    name: "Product Overview Brochure",
    category: "Marketing",
    themeLabel: "Facet Emerald",
    description: "Structured sales one-sheet with product benefits, specs table, testimonial, and pricing tiers.",
    data: {
      html: `<h1>Verve HomeVault 2 — Product Fact Sheet</h1>
<p><strong>Compact Whole-Home Backup Battery</strong> · Clean Backup Power · 4-Hour Installation · 12-Year Warranty</p>
<blockquote>“HomeVault 2 kept our refrigerator, Wi-Fi, and lights running through a 14-hour storm outage without even a flicker.” — Homeowner, Austin TX</blockquote>
<h2>Key Specifications</h2>
<table>
  <thead><tr><th>Specification</th><th>HomeVault 2 Standard</th><th>HomeVault 2 Pro Stack</th></tr></thead>
  <tbody>
    <tr><td>Usable Energy Capacity</td><td>15 kWh</td><td>30 kWh (Expandable to 45 kWh)</td></tr>
    <tr><td>Continuous Power Output</td><td>7.6 kW</td><td>11.4 kW</td></tr>
    <tr><td>Blackout Switchover Time</td><td>&lt; 12 milliseconds</td><td>&lt; 12 milliseconds</td></tr>
    <tr><td>Battery Chemistry</td><td>Cobalt-Free LFP (6,000+ cycles)</td><td>Cobalt-Free LFP (6,000+ cycles)</td></tr>
    <tr><td>Suggested Retail Price</td><td>$7,900 (before incentives)</td><td>$14,400 (before incentives)</td></tr>
  </tbody>
</table>
<h2>Why Homeowners Choose HomeVault 2</h2>
<ul>
  <li><strong>Half-Day Install:</strong> Integrated smart breaker module cuts electrician labor from 2 days to 4 hours.</li>
  <li><strong>Automatic Tariff Savings:</strong> Charges during low off-peak hours and powers your home during evening peak rates.</li>
  <li><strong>Indoor or Outdoor Rated:</strong> Slim weather-sealed matte steel enclosure rated from -10°C to 50°C.</li>
</ul>
<p><strong>Sales &amp; Dealer Inquiries:</strong> sales@vervesolar.example.com · (512) 555-0192 · vervesolar.example.com</p>`,
      fontFamily: "Lora",
      fontSize: "14px",
      accentColor: "#217346",
      themeName: "Facet Emerald",
      pageSize: "letter",
      orientation: "portrait",
      margins: "normal",
      headerText: "Verve Solar · Product Overview",
      footerText: "Specifications subject to regional installation codes",
      showPageNumbers: false,
      comments: [],
    },
  },
];

/* ---------------- MOONSLIDE BLANK LAYOUT FACTORY ---------------- */

export function createSlideFromLayout(layout: SlideLayout): MoonSlideItem {
  const id = uid("slide");
  switch (layout) {
    case "title":
      return {
        id,
        layout,
        background: "#FFFFFF",
        accentBar: true,
        notes: "",
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 8,
            y: 26,
            w: 84,
            h: 20,
            content: "",
            placeholder: "Click to add title",
            fontSize: 44,
            fontWeight: "bold",
            align: "left",
            color: "#1C1917",
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "line",
            x: 8,
            y: 49,
            w: 16,
            h: 1,
            fill: "#B81D24",
          },
          {
            id: uid("el"),
            type: "text",
            x: 8,
            y: 54,
            w: 76,
            h: 18,
            content: "",
            placeholder: "Click to add subtitle",
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: "#57534E",
          },
        ],
      };
    case "two-column":
      return {
        id,
        layout,
        background: "#FFFFFF",
        accentBar: true,
        notes: "",
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 8,
            w: 86,
            h: 14,
            content: "",
            placeholder: "Click to add slide title",
            fontSize: 32,
            fontWeight: "bold",
            align: "left",
            color: "#1C1917",
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "rounded",
            x: 7,
            y: 26,
            w: 41,
            h: 60,
            fill: "#FDF6F6",
            stroke: "#F0D5D6",
          },
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 30,
            w: 35,
            h: 52,
            content: "",
            placeholder: "Click to add left column text...",
            fontSize: 18,
            fontWeight: "normal",
            align: "left",
            color: "#292524",
          },
          {
            id: uid("el"),
            type: "shape",
            shapeKind: "rounded",
            x: 52,
            y: 26,
            w: 41,
            h: 60,
            fill: "#FFFFFF",
            stroke: "#E6DEDE",
          },
          {
            id: uid("el"),
            type: "text",
            x: 55,
            y: 30,
            w: 35,
            h: 52,
            content: "",
            placeholder: "Click to add right column text...",
            fontSize: 18,
            fontWeight: "normal",
            align: "left",
            color: "#1C1917",
          },
        ],
      };
    case "section":
      return {
        id,
        layout,
        background: "#B81D24",
        accentBar: false,
        notes: "",
        transition: "slide",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 34,
            w: 80,
            h: 18,
            content: "",
            placeholder: "Click to add section title",
            fontSize: 42,
            fontWeight: "bold",
            align: "left",
            color: "#FFFFFF",
          },
          {
            id: uid("el"),
            type: "text",
            x: 10,
            y: 55,
            w: 70,
            h: 14,
            content: "",
            placeholder: "Click to add section subtitle",
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: "#FCE8E9",
          },
        ],
      };
    case "blank":
      return {
        id,
        layout,
        background: "#FFFFFF",
        accentBar: false,
        notes: "",
        transition: "none",
        elements: [],
      };
    case "title-content":
    default:
      return {
        id,
        layout: "title-content",
        background: "#FFFFFF",
        accentBar: true,
        notes: "",
        transition: "fade",
        elements: [
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 9,
            w: 86,
            h: 14,
            content: "",
            placeholder: "Click to add slide title",
            fontSize: 32,
            fontWeight: "bold",
            align: "left",
            color: "#1C1917",
          },
          {
            id: uid("el"),
            type: "text",
            x: 7,
            y: 28,
            w: 84,
            h: 58,
            content: "",
            placeholder: "Click to add text or bullet points...",
            fontSize: 20,
            fontWeight: "normal",
            align: "left",
            color: "#292524",
          },
        ],
      };
  }
}

/* ---------------- MOONSHEET TEMPLATES (8 CLASSIC SUITE WORKBOOKS) ---------------- */

export interface SheetTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  data: MoonSheetWorkbookData;
}

export const SHEET_TEMPLATES: SheetTemplate[] = [
  {
    id: "sheet-personal-budget",
    name: "Personal Monthly Budget",
    category: "Personal",
    themeLabel: "Classic Blue",
    description: "Projected vs. actual monthly spending, variance, income share %, net savings, and chart.",
    data: {
      activeTabId: "tab-personal",
      tabs: [
        {
          id: "tab-personal",
          name: "Monthly Budget",
          cells: {
            A1: { raw: "Category", format: { bold: true, bg: "#2B579A", color: "#FFFFFF" } },
            B1: { raw: "Projected", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Actual", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Difference", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            E1: { raw: "% of Income", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },

            A2: { raw: "Monthly Take-Home Income", format: { bold: true, bg: "#EEF7F2", color: "#16281F" } },
            B2: { raw: "6200", format: { bold: true, numberFormat: "currency", align: "right", bg: "#EEF7F2" } },
            C2: { raw: "6200", format: { bold: true, numberFormat: "currency", align: "right", bg: "#EEF7F2" } },
            D2: { raw: "=C2-B2", format: { numberFormat: "currency", align: "right", bg: "#EEF7F2" } },
            E2: { raw: "=C2/C2", format: { numberFormat: "percent", align: "right", bg: "#EEF7F2" } },

            A4: { raw: "Rent / Mortgage" },
            B4: { raw: "1850", format: { numberFormat: "currency", align: "right" } },
            C4: { raw: "1850", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=B4-C4", format: { numberFormat: "currency", align: "right" } },
            E4: { raw: "=C4/C2", format: { numberFormat: "percent", align: "right" } },

            A5: { raw: "Utilities & Internet", format: { bg: "#F4F7FB" } },
            B5: { raw: "250", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            C5: { raw: "235", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            D5: { raw: "=B5-C5", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            E5: { raw: "=C5/C2", format: { numberFormat: "percent", align: "right", bg: "#F4F7FB" } },

            A6: { raw: "Groceries" },
            B6: { raw: "550", format: { numberFormat: "currency", align: "right" } },
            C6: { raw: "520", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "=B6-C6", format: { numberFormat: "currency", align: "right" } },
            E6: { raw: "=C6/C2", format: { numberFormat: "percent", align: "right" } },

            A7: { raw: "Dining & Coffee", format: { bg: "#F4F7FB" } },
            B7: { raw: "250", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            C7: { raw: "290", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            D7: { raw: "=B7-C7", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB", color: "#B81D24" } },
            E7: { raw: "=C7/C2", format: { numberFormat: "percent", align: "right", bg: "#F4F7FB" } },

            A8: { raw: "Transportation & Fuel" },
            B8: { raw: "320", format: { numberFormat: "currency", align: "right" } },
            C8: { raw: "295", format: { numberFormat: "currency", align: "right" } },
            D8: { raw: "=B8-C8", format: { numberFormat: "currency", align: "right" } },
            E8: { raw: "=C8/C2", format: { numberFormat: "percent", align: "right" } },

            A9: { raw: "Health & Insurance", format: { bg: "#F4F7FB" } },
            B9: { raw: "240", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            C9: { raw: "240", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            D9: { raw: "=B9-C9", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            E9: { raw: "=C9/C2", format: { numberFormat: "percent", align: "right", bg: "#F4F7FB" } },

            A10: { raw: "Subscriptions & Misc" },
            B10: { raw: "220", format: { numberFormat: "currency", align: "right" } },
            C10: { raw: "195", format: { numberFormat: "currency", align: "right" } },
            D10: { raw: "=B10-C10", format: { numberFormat: "currency", align: "right" } },
            E10: { raw: "=C10/C2", format: { numberFormat: "percent", align: "right" } },

            A12: { raw: "Total Monthly Expenses", format: { bold: true, bg: "#E9EFF8" } },
            B12: { raw: "=SUM(B4:B10)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8" } },
            C12: { raw: "=SUM(C4:C10)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8" } },
            D12: { raw: "=SUM(D4:D10)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8", color: "#217346" } },
            E12: { raw: "=C12/C2", format: { bold: true, numberFormat: "percent", align: "right", bg: "#E9EFF8" } },

            A13: { raw: "Net Monthly Savings", format: { bold: true, bg: "#EEF7F2", color: "#217346" } },
            B13: { raw: "=B2-B12", format: { bold: true, numberFormat: "currency", align: "right", bg: "#EEF7F2" } },
            C13: { raw: "=C2-C12", format: { bold: true, numberFormat: "currency", align: "right", bg: "#EEF7F2", color: "#217346" } },
            D13: { raw: "=C13-B13", format: { bold: true, numberFormat: "currency", align: "right", bg: "#EEF7F2" } },
            E13: { raw: "=C13/C2", format: { bold: true, numberFormat: "percent", align: "right", bg: "#EEF7F2", color: "#217346" } },
          },
          charts: [
            {
              id: "chart-personal-budget",
              title: "Projected vs Actual Spending",
              type: "column",
              labelCol: 0,
              valueCols: [1, 2],
              startRow: 4,
              endRow: 10,
              palette: "ocean",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 585,
              y: 38,
              w: 475,
              h: 320,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-invoice",
    name: "Simple Service Invoice",
    category: "Billing",
    themeLabel: "Madison Navy",
    description: "Classic itemized billing calculator with hours, unit rates, 5% discount, 8.5% tax, and balance due.",
    data: {
      activeTabId: "tab-inv",
      tabs: [
        {
          id: "tab-inv",
          name: "Invoice #2048",
          cells: {
            A1: { raw: "Service Description", format: { bold: true, bg: "#1B365D", color: "#FFFFFF" } },
            B1: { raw: "Hours", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Hourly Rate", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Amount", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },

            A2: { raw: "Discovery & Requirements Audit" },
            B2: { raw: "12", format: { align: "right" } },
            C2: { raw: "150", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "=B2*C2", format: { numberFormat: "currency", align: "right" } },

            A3: { raw: "UX Wireframes & Prototyping", format: { bg: "#F4F7FB" } },
            B3: { raw: "20", format: { align: "right", bg: "#F4F7FB" } },
            C3: { raw: "165", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            D3: { raw: "=B3*C3", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },

            A4: { raw: "Visual Design System & Assets" },
            B4: { raw: "16", format: { align: "right" } },
            C4: { raw: "160", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=B4*C4", format: { numberFormat: "currency", align: "right" } },

            A5: { raw: "Frontend Implementation", format: { bg: "#F4F7FB" } },
            B5: { raw: "24", format: { align: "right", bg: "#F4F7FB" } },
            C5: { raw: "175", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },
            D5: { raw: "=B5*C5", format: { numberFormat: "currency", align: "right", bg: "#F4F7FB" } },

            A6: { raw: "QA Verification & Training" },
            B6: { raw: "8", format: { align: "right" } },
            C6: { raw: "145", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "=B6*C6", format: { numberFormat: "currency", align: "right" } },

            C8: { raw: "Subtotal", format: { bold: true, align: "right" } },
            D8: { raw: "=SUM(D2:D6)", format: { bold: true, numberFormat: "currency", align: "right" } },
            C9: { raw: "Client Discount (5%)", format: { align: "right", color: "#217346" } },
            D9: { raw: "=D8*0.05", format: { numberFormat: "currency", align: "right", color: "#217346" } },
            C10: { raw: "Tax (8.5%)", format: { align: "right" } },
            D10: { raw: "=(D8-D9)*0.085", format: { numberFormat: "currency", align: "right" } },
            C11: { raw: "Balance Due", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            D11: { raw: "=D8-D9+D10", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", numberFormat: "currency", align: "right" } },
          },
          charts: [
            {
              id: "chart-inv-bar",
              title: "Invoice Breakdown by Line Item",
              type: "bar",
              labelCol: 0,
              valueCols: [3],
              startRow: 2,
              endRow: 6,
              palette: "ocean",
              showLegend: false,
              showLabels: true,
              showGrid: true,
              excludeTotals: true,
              x: 475,
              y: 38,
              w: 465,
              h: 300,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-timesheet",
    name: "Weekly Time & Expense Report",
    category: "Operations",
    themeLabel: "Facet Emerald",
    description: "Classic Mon–Fri billable hours, labor total, travel/meals expenses, and weekly grand totals.",
    data: {
      activeTabId: "tab-time",
      tabs: [
        {
          id: "tab-time",
          name: "Week 03 Report",
          cells: {
            A1: { raw: "Day", format: { bold: true, bg: "#217346", color: "#FFFFFF" } },
            B1: { raw: "Hours", format: { bold: true, bg: "#217346", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Rate", format: { bold: true, bg: "#217346", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Labor Total", format: { bold: true, bg: "#217346", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Travel & Meals", format: { bold: true, bg: "#217346", color: "#FFFFFF", align: "right" } },
            F1: { raw: "Daily Total", format: { bold: true, bg: "#217346", color: "#FFFFFF", align: "right" } },

            A2: { raw: "Monday" },
            B2: { raw: "8.5", format: { align: "right" } },
            C2: { raw: "95", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "=B2*C2", format: { numberFormat: "currency", align: "right" } },
            E2: { raw: "48", format: { numberFormat: "currency", align: "right" } },
            F2: { raw: "=D2+E2", format: { numberFormat: "currency", align: "right" } },

            A3: { raw: "Tuesday", format: { bg: "#F2F8F5" } },
            B3: { raw: "8", format: { align: "right", bg: "#F2F8F5" } },
            C3: { raw: "95", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            D3: { raw: "=B3*C3", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            E3: { raw: "135", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            F3: { raw: "=D3+E3", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },

            A4: { raw: "Wednesday" },
            B4: { raw: "9", format: { align: "right" } },
            C4: { raw: "95", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=B4*C4", format: { numberFormat: "currency", align: "right" } },
            E4: { raw: "62", format: { numberFormat: "currency", align: "right" } },
            F4: { raw: "=D4+E4", format: { numberFormat: "currency", align: "right" } },

            A5: { raw: "Thursday", format: { bg: "#F2F8F5" } },
            B5: { raw: "8", format: { align: "right", bg: "#F2F8F5" } },
            C5: { raw: "95", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            D5: { raw: "=B5*C5", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            E5: { raw: "42", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },
            F5: { raw: "=D5+E5", format: { numberFormat: "currency", align: "right", bg: "#F2F8F5" } },

            A6: { raw: "Friday" },
            B6: { raw: "7.5", format: { align: "right" } },
            C6: { raw: "95", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "=B6*C6", format: { numberFormat: "currency", align: "right" } },
            E6: { raw: "28", format: { numberFormat: "currency", align: "right" } },
            F6: { raw: "=D6+E6", format: { numberFormat: "currency", align: "right" } },

            A8: { raw: "Weekly Total", format: { bold: true, bg: "#E7F4EC" } },
            B8: { raw: "=SUM(B2:B6)", format: { bold: true, align: "right", bg: "#E7F4EC" } },
            C8: { raw: "=AVERAGE(C2:C6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E7F4EC" } },
            D8: { raw: "=SUM(D2:D6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E7F4EC" } },
            E8: { raw: "=SUM(E2:E6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E7F4EC" } },
            F8: { raw: "=SUM(F2:F6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E7F4EC", color: "#217346" } },
          },
          charts: [
            {
              id: "chart-time-daily",
              title: "Daily Labor vs Expenses",
              type: "column",
              labelCol: 0,
              valueCols: [3, 4],
              startRow: 2,
              endRow: 6,
              palette: "forest",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 685,
              y: 38,
              w: 470,
              h: 310,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-tracker",
    name: "Project Schedule & Task Tracker",
    category: "Operations",
    themeLabel: "Ion Crimson",
    description: "Structured task tracker with Planned vs. Actual days, variance, status badges, and completion count.",
    data: {
      activeTabId: "tab-tasks",
      tabs: [
        {
          id: "tab-tasks",
          name: "Task Schedule",
          cells: {
            A1: { raw: "Task / Milestone", format: { bold: true, bg: "#B81D24", color: "#FFFFFF" } },
            B1: { raw: "Assigned To", format: { bold: true, bg: "#B81D24", color: "#FFFFFF" } },
            C1: { raw: "Planned Days", format: { bold: true, bg: "#B81D24", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Actual Days", format: { bold: true, bg: "#B81D24", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Variance", format: { bold: true, bg: "#B81D24", color: "#FFFFFF", align: "right" } },
            F1: { raw: "Status", format: { bold: true, bg: "#B81D24", color: "#FFFFFF", align: "center" } },

            A2: { raw: "Project Charter & Scope" },
            B2: { raw: "Elena" },
            C2: { raw: "4", format: { align: "right" } },
            D2: { raw: "3.5", format: { align: "right" } },
            E2: { raw: "=C2-D2", format: { align: "right" } },
            F2: { raw: "Complete", format: { align: "center", bg: "#EEF7F2", color: "#217346", bold: true } },

            A3: { raw: "System Architecture Spec", format: { bg: "#FDF8F8" } },
            B3: { raw: "Sam", format: { bg: "#FDF8F8" } },
            C3: { raw: "6", format: { align: "right", bg: "#FDF8F8" } },
            D3: { raw: "6.5", format: { align: "right", bg: "#FDF8F8" } },
            E3: { raw: "=C3-D3", format: { align: "right", bg: "#FDF8F8" } },
            F3: { raw: "Complete", format: { align: "center", bg: "#EEF7F2", color: "#217346", bold: true } },

            A4: { raw: "Core Module Development" },
            B4: { raw: "Jordan" },
            C4: { raw: "10", format: { align: "right" } },
            D4: { raw: "9", format: { align: "right" } },
            E4: { raw: "=C4-D4", format: { align: "right" } },
            F4: { raw: "Complete", format: { align: "center", bg: "#EEF7F2", color: "#217346", bold: true } },

            A5: { raw: "Integration & Security QA", format: { bg: "#FDF8F8" } },
            B5: { raw: "Maya", format: { bg: "#FDF8F8" } },
            C5: { raw: "5", format: { align: "right", bg: "#FDF8F8" } },
            D5: { raw: "3", format: { align: "right", bg: "#FDF8F8" } },
            E5: { raw: "=C5-D5", format: { align: "right", bg: "#FDF8F8" } },
            F5: { raw: "In Progress", format: { align: "center", bg: "#FEF6EC", color: "#B45309" } },

            A6: { raw: "User Training & Guide" },
            B6: { raw: "Alex" },
            C6: { raw: "3", format: { align: "right" } },
            D6: { raw: "1", format: { align: "right" } },
            E6: { raw: "=C6-D6", format: { align: "right" } },
            F6: { raw: "In Progress", format: { align: "center", bg: "#FEF6EC", color: "#B45309" } },

            A7: { raw: "Production Go-Live", format: { bg: "#FDF8F8" } },
            B7: { raw: "All Leads", format: { bg: "#FDF8F8" } },
            C7: { raw: "2", format: { align: "right", bg: "#FDF8F8" } },
            D7: { raw: "0", format: { align: "right", bg: "#FDF8F8" } },
            E7: { raw: "=C7-D7", format: { align: "right", bg: "#FDF8F8" } },
            F7: { raw: "Scheduled", format: { align: "center", bg: "#FDF8F8" } },

            A9: { raw: "Total Days", format: { bold: true, bg: "#FAF2F2" } },
            C9: { raw: "=SUM(C2:C7)", format: { bold: true, align: "right", bg: "#FAF2F2" } },
            D9: { raw: "=SUM(D2:D7)", format: { bold: true, align: "right", bg: "#FAF2F2" } },
            E9: { raw: "=SUM(E2:E7)", format: { bold: true, align: "right", bg: "#FAF2F2" } },
            A10: { raw: "Completed Tasks", format: { bold: true } },
            C10: { raw: '=COUNTIF(F2:F7,"Complete")', format: { bold: true, align: "right" } },
          },
          charts: [
            {
              id: "chart-schedule-days",
              title: "Planned vs Actual Task Days",
              type: "column",
              labelCol: 0,
              valueCols: [2, 3],
              startRow: 2,
              endRow: 7,
              palette: "editorial",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 685,
              y: 38,
              w: 470,
              h: 310,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-budget",
    name: "Annual Business Operating Budget",
    category: "Finance",
    themeLabel: "Integral Teal",
    description: "2-tab corporate workbook: Annual Department Budget + Quarterly P&L summary with live charts.",
    data: {
      activeTabId: "tab-budget",
      tabs: [
        {
          id: "tab-budget",
          name: "Annual Budget",
          cells: {
            A1: { raw: "Department", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF" } },
            B1: { raw: "Annual Plan", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Actual YTD", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Remaining", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Used %", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF", align: "right" } },
            F1: { raw: "Status", format: { bold: true, bg: "#0F5C66", color: "#FFFFFF", align: "center" } },

            A2: { raw: "Engineering & Cloud" },
            B2: { raw: "240000", format: { numberFormat: "currency", align: "right" } },
            C2: { raw: "228500", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "=B2-C2", format: { numberFormat: "currency", align: "right" } },
            E2: { raw: "=C2/B2", format: { numberFormat: "percent", align: "right" } },
            F2: { raw: '=IF(C2<=B2,"On Budget","Over")', format: { align: "center" } },

            A3: { raw: "Product & Design", format: { bg: "#F2F8F9" } },
            B3: { raw: "118000", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            C3: { raw: "112400", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            D3: { raw: "=B3-C3", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            E3: { raw: "=C3/B3", format: { numberFormat: "percent", align: "right", bg: "#F2F8F9" } },
            F3: { raw: '=IF(C3<=B3,"On Budget","Over")', format: { align: "center", bg: "#F2F8F9" } },

            A4: { raw: "Sales & Marketing" },
            B4: { raw: "165000", format: { numberFormat: "currency", align: "right" } },
            C4: { raw: "171200", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=B4-C4", format: { numberFormat: "currency", align: "right", color: "#B81D24" } },
            E4: { raw: "=C4/B4", format: { numberFormat: "percent", align: "right" } },
            F4: { raw: '=IF(C4<=B4,"On Budget","Over")', format: { align: "center", color: "#B81D24", bold: true } },

            A5: { raw: "Customer Support", format: { bg: "#F2F8F9" } },
            B5: { raw: "94000", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            C5: { raw: "88900", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            D5: { raw: "=B5-C5", format: { numberFormat: "currency", align: "right", bg: "#F2F8F9" } },
            E5: { raw: "=C5/B5", format: { numberFormat: "percent", align: "right", bg: "#F2F8F9" } },
            F5: { raw: '=IF(C5<=B5,"On Budget","Over")', format: { align: "center", bg: "#F2F8F9" } },

            A6: { raw: "Operations & Facilities" },
            B6: { raw: "82000", format: { numberFormat: "currency", align: "right" } },
            C6: { raw: "76400", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "=B6-C6", format: { numberFormat: "currency", align: "right" } },
            E6: { raw: "=C6/B6", format: { numberFormat: "percent", align: "right" } },
            F6: { raw: '=IF(C6<=B6,"On Budget","Over")', format: { align: "center" } },

            A7: { raw: "Total Operating Budget", format: { bold: true, bg: "#E6F3F5" } },
            B7: { raw: "=SUM(B2:B6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E6F3F5" } },
            C7: { raw: "=SUM(C2:C6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E6F3F5" } },
            D7: { raw: "=SUM(D2:D6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E6F3F5", color: "#0F5C66" } },
            E7: { raw: "=C7/B7", format: { bold: true, numberFormat: "percent", align: "right", bg: "#E6F3F5" } },
            F7: { raw: '=IF(C7<=B7,"Under Budget","Over Budget")', format: { bold: true, align: "center", bg: "#E6F3F5" } },
          },
          charts: [
            {
              id: "chart-annual-dept",
              title: "Annual Plan vs Actual YTD",
              type: "column",
              labelCol: 0,
              valueCols: [1, 2],
              startRow: 2,
              endRow: 6,
              palette: "forest",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 685,
              y: 38,
              w: 470,
              h: 315,
            },
          ],
        },
        {
          id: "tab-pnl",
          name: "Quarterly P&L",
          cells: {
            A1: { raw: "Quarter", format: { bold: true, bg: "#1B365D", color: "#FFFFFF" } },
            B1: { raw: "Revenue", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Expenses", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Net Profit", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Margin %", format: { bold: true, bg: "#1B365D", color: "#FFFFFF", align: "right" } },
            A2: { raw: "Q1" },
            B2: { raw: "185000", format: { numberFormat: "currency", align: "right" } },
            C2: { raw: "152000", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "=B2-C2", format: { numberFormat: "currency", align: "right" } },
            E2: { raw: "=D2/B2", format: { numberFormat: "percent", align: "right" } },
            A3: { raw: "Q2" },
            B3: { raw: "214000", format: { numberFormat: "currency", align: "right" } },
            C3: { raw: "166000", format: { numberFormat: "currency", align: "right" } },
            D3: { raw: "=B3-C3", format: { numberFormat: "currency", align: "right" } },
            E3: { raw: "=D3/B3", format: { numberFormat: "percent", align: "right" } },
            A4: { raw: "Q3" },
            B4: { raw: "242000", format: { numberFormat: "currency", align: "right" } },
            C4: { raw: "178000", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=B4-C4", format: { numberFormat: "currency", align: "right" } },
            E4: { raw: "=D4/B4", format: { numberFormat: "percent", align: "right" } },
            A5: { raw: "Q4" },
            B5: { raw: "279000", format: { numberFormat: "currency", align: "right" } },
            C5: { raw: "191400", format: { numberFormat: "currency", align: "right" } },
            D5: { raw: "=B5-C5", format: { numberFormat: "currency", align: "right" } },
            E5: { raw: "=D5/B5", format: { numberFormat: "percent", align: "right" } },
            A6: { raw: "Full Year", format: { bold: true, bg: "#E9EFF8" } },
            B6: { raw: "=SUM(B2:B5)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8" } },
            C6: { raw: "=SUM(C2:C5)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8" } },
            D6: { raw: "=SUM(D2:D5)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#E9EFF8", color: "#217346" } },
            E6: { raw: "=D6/B6", format: { bold: true, numberFormat: "percent", align: "right", bg: "#E9EFF8" } },
          },
          charts: [
            {
              id: "chart-pnl-area",
              title: "Quarterly Revenue vs Operating Expenses",
              type: "area",
              labelCol: 0,
              valueCols: [1, 2],
              startRow: 2,
              endRow: 5,
              palette: "ocean",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 580,
              y: 38,
              w: 470,
              h: 310,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-pipeline",
    name: "Sales Pipeline & Forecast",
    category: "Revenue",
    themeLabel: "Wisp Plum",
    description: "Weighted deal tracker with win probability, 10% commission estimator, totals, and horizontal bar chart.",
    data: {
      activeTabId: "tab-pipe",
      tabs: [
        {
          id: "tab-pipe",
          name: "Q1 Pipeline",
          cells: {
            A1: { raw: "Account", format: { bold: true, bg: "#5B2552", color: "#FFFFFF" } },
            B1: { raw: "Stage", format: { bold: true, bg: "#5B2552", color: "#FFFFFF" } },
            C1: { raw: "Deal Value", format: { bold: true, bg: "#5B2552", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Win Prob.", format: { bold: true, bg: "#5B2552", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Weighted", format: { bold: true, bg: "#5B2552", color: "#FFFFFF", align: "right" } },
            F1: { raw: "Commission", format: { bold: true, bg: "#5B2552", color: "#FFFFFF", align: "right" } },

            A2: { raw: "Northwind Media" },
            B2: { raw: "Contract" },
            C2: { raw: "36000", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "0.85", format: { numberFormat: "percent", align: "right" } },
            E2: { raw: "=C2*D2", format: { numberFormat: "currency", align: "right" } },
            F2: { raw: "=E2*0.1", format: { numberFormat: "currency", align: "right" } },

            A3: { raw: "Solstice Health", format: { bg: "#FAF4F9" } },
            B3: { raw: "Proposal", format: { bg: "#FAF4F9" } },
            C3: { raw: "48000", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },
            D3: { raw: "0.6", format: { numberFormat: "percent", align: "right", bg: "#FAF4F9" } },
            E3: { raw: "=C3*D3", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },
            F3: { raw: "=E3*0.1", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },

            A4: { raw: "Crestline Foods" },
            B4: { raw: "Security Review" },
            C4: { raw: "28500", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "0.75", format: { numberFormat: "percent", align: "right" } },
            E4: { raw: "=C4*D4", format: { numberFormat: "currency", align: "right" } },
            F4: { raw: "=E4*0.1", format: { numberFormat: "currency", align: "right" } },

            A5: { raw: "Harbor Logistics", format: { bg: "#FAF4F9" } },
            B5: { raw: "Discovery", format: { bg: "#FAF4F9" } },
            C5: { raw: "54000", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },
            D5: { raw: "0.35", format: { numberFormat: "percent", align: "right", bg: "#FAF4F9" } },
            E5: { raw: "=C5*D5", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },
            F5: { raw: "=E5*0.1", format: { numberFormat: "currency", align: "right", bg: "#FAF4F9" } },

            A6: { raw: "Veridian Retail" },
            B6: { raw: "Proposal" },
            C6: { raw: "22000", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "0.55", format: { numberFormat: "percent", align: "right" } },
            E6: { raw: "=C6*D6", format: { numberFormat: "currency", align: "right" } },
            F6: { raw: "=E6*0.1", format: { numberFormat: "currency", align: "right" } },

            A7: { raw: "Pipeline Total", format: { bold: true, bg: "#F4E9F2" } },
            C7: { raw: "=SUM(C2:C6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#F4E9F2" } },
            D7: { raw: "=AVERAGE(D2:D6)", format: { bold: true, numberFormat: "percent", align: "right", bg: "#F4E9F2" } },
            E7: { raw: "=SUM(E2:E6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#F4E9F2", color: "#5B2552" } },
            F7: { raw: "=SUM(F2:F6)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#F4E9F2" } },
          },
          charts: [
            {
              id: "chart-pipeline-bar",
              title: "Deal Value vs Weighted Forecast",
              type: "bar",
              labelCol: 0,
              valueCols: [2, 4],
              startRow: 2,
              endRow: 6,
              palette: "editorial",
              showLegend: true,
              showLabels: false,
              showGrid: true,
              excludeTotals: true,
              x: 685,
              y: 38,
              w: 470,
              h: 315,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-savings",
    name: "Savings & Growth Planner",
    category: "Personal",
    themeLabel: "Berlin Amber",
    description: "6-month compound savings tracker calculating monthly deposits, interest earned, and balance growth.",
    data: {
      activeTabId: "tab-sav",
      tabs: [
        {
          id: "tab-sav",
          name: "Savings Goal",
          cells: {
            A1: { raw: "Month", format: { bold: true, bg: "#B45309", color: "#FFFFFF" } },
            B1: { raw: "Start Balance", format: { bold: true, bg: "#B45309", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Monthly Deposit", format: { bold: true, bg: "#B45309", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Interest (4.5% APR)", format: { bold: true, bg: "#B45309", color: "#FFFFFF", align: "right" } },
            E1: { raw: "End Balance", format: { bold: true, bg: "#B45309", color: "#FFFFFF", align: "right" } },

            A2: { raw: "January" },
            B2: { raw: "10000", format: { numberFormat: "currency", align: "right" } },
            C2: { raw: "1200", format: { numberFormat: "currency", align: "right" } },
            D2: { raw: "=(B2+C2)*(0.045/12)", format: { numberFormat: "currency", align: "right" } },
            E2: { raw: "=B2+C2+D2", format: { numberFormat: "currency", align: "right", bold: true } },

            A3: { raw: "February", format: { bg: "#FEF9F2" } },
            B3: { raw: "=E2", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            C3: { raw: "1200", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            D3: { raw: "=(B3+C3)*(0.045/12)", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            E3: { raw: "=B3+C3+D3", format: { numberFormat: "currency", align: "right", bold: true, bg: "#FEF9F2" } },

            A4: { raw: "March" },
            B4: { raw: "=E3", format: { numberFormat: "currency", align: "right" } },
            C4: { raw: "1200", format: { numberFormat: "currency", align: "right" } },
            D4: { raw: "=(B4+C4)*(0.045/12)", format: { numberFormat: "currency", align: "right" } },
            E4: { raw: "=B4+C4+D4", format: { numberFormat: "currency", align: "right", bold: true } },

            A5: { raw: "April", format: { bg: "#FEF9F2" } },
            B5: { raw: "=E4", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            C5: { raw: "1200", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            D5: { raw: "=(B5+C5)*(0.045/12)", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            E5: { raw: "=B5+C5+D5", format: { numberFormat: "currency", align: "right", bold: true, bg: "#FEF9F2" } },

            A6: { raw: "May" },
            B6: { raw: "=E5", format: { numberFormat: "currency", align: "right" } },
            C6: { raw: "1200", format: { numberFormat: "currency", align: "right" } },
            D6: { raw: "=(B6+C6)*(0.045/12)", format: { numberFormat: "currency", align: "right" } },
            E6: { raw: "=B6+C6+D6", format: { numberFormat: "currency", align: "right", bold: true } },

            A7: { raw: "June", format: { bg: "#FEF9F2" } },
            B7: { raw: "=E6", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            C7: { raw: "1200", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            D7: { raw: "=(B7+C7)*(0.045/12)", format: { numberFormat: "currency", align: "right", bg: "#FEF9F2" } },
            E7: { raw: "=B7+C7+D7", format: { numberFormat: "currency", align: "right", bold: true, bg: "#FEF9F2" } },

            A9: { raw: "6-Month Summary", format: { bold: true, bg: "#FDF0DC" } },
            C9: { raw: "=SUM(C2:C7)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#FDF0DC" } },
            D9: { raw: "=SUM(D2:D7)", format: { bold: true, numberFormat: "currency", align: "right", bg: "#FDF0DC", color: "#217346" } },
            E9: { raw: "=E7", format: { bold: true, numberFormat: "currency", align: "right", bg: "#FDF0DC", color: "#B45309" } },
          },
          charts: [
            {
              id: "chart-savings-line",
              title: "Savings Balance Growth",
              type: "line",
              labelCol: 0,
              valueCols: [4],
              startRow: 2,
              endRow: 7,
              palette: "terracotta",
              showLegend: false,
              showLabels: true,
              showGrid: true,
              excludeTotals: true,
              x: 585,
              y: 38,
              w: 470,
              h: 310,
            },
          ],
        },
      ],
    },
  },
  {
    id: "sheet-grades",
    name: "Student Course Gradebook",
    category: "Education",
    themeLabel: "Classic Blue",
    description: "Credit-weighted semester grade tracker with Honors standing formulas and score chart.",
    data: {
      activeTabId: "tab-gpa",
      tabs: [
        {
          id: "tab-gpa",
          name: "Spring Grades",
          cells: {
            A1: { raw: "Course", format: { bold: true, bg: "#2B579A", color: "#FFFFFF" } },
            B1: { raw: "Credits", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            C1: { raw: "Score (%)", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            D1: { raw: "Weighted Pts", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "right" } },
            E1: { raw: "Standing", format: { bold: true, bg: "#2B579A", color: "#FFFFFF", align: "center" } },

            A2: { raw: "Urban Economics" },
            B2: { raw: "4", format: { align: "right" } },
            C2: { raw: "94", format: { align: "right" } },
            D2: { raw: "=B2*C2", format: { align: "right" } },
            E2: { raw: '=IF(C2>=90,"Honors","Good")', format: { align: "center", color: "#217346", bold: true } },

            A3: { raw: "Applied Statistics", format: { bg: "#F4F7FB" } },
            B3: { raw: "4", format: { align: "right", bg: "#F4F7FB" } },
            C3: { raw: "89", format: { align: "right", bg: "#F4F7FB" } },
            D3: { raw: "=B3*C3", format: { align: "right", bg: "#F4F7FB" } },
            E3: { raw: '=IF(C3>=90,"Honors","Good")', format: { align: "center", bg: "#F4F7FB" } },

            A4: { raw: "Modern Architecture" },
            B4: { raw: "3", format: { align: "right" } },
            C4: { raw: "96", format: { align: "right" } },
            D4: { raw: "=B4*C4", format: { align: "right" } },
            E4: { raw: '=IF(C4>=90,"Honors","Good")', format: { align: "center", color: "#217346", bold: true } },

            A5: { raw: "Linear Algebra", format: { bg: "#F4F7FB" } },
            B5: { raw: "4", format: { align: "right", bg: "#F4F7FB" } },
            C5: { raw: "86", format: { align: "right", bg: "#F4F7FB" } },
            D5: { raw: "=B5*C5", format: { align: "right", bg: "#F4F7FB" } },
            E5: { raw: '=IF(C5>=90,"Honors","Good")', format: { align: "center", bg: "#F4F7FB" } },

            A6: { raw: "Technical Writing" },
            B6: { raw: "3", format: { align: "right" } },
            C6: { raw: "92", format: { align: "right" } },
            D6: { raw: "=B6*C6", format: { align: "right" } },
            E6: { raw: '=IF(C6>=90,"Honors","Good")', format: { align: "center", color: "#217346", bold: true } },

            A8: { raw: "Total Credits / Weighted Avg", format: { bold: true, bg: "#E9EFF8" } },
            B8: { raw: "=SUM(B2:B6)", format: { bold: true, align: "right", bg: "#E9EFF8" } },
            C8: { raw: "=SUM(D2:D6)/B8", format: { bold: true, numberFormat: "number", align: "right", bg: "#E9EFF8", color: "#2B579A" } },
            D8: { raw: "=SUM(D2:D6)", format: { bold: true, align: "right", bg: "#E9EFF8" } },
            E8: { raw: '=COUNTIF(E2:E6,"Honors")', format: { bold: true, align: "center", bg: "#E9EFF8" } },
          },
          charts: [
            {
              id: "chart-gradebook-scores",
              title: "Course Scores (%)",
              type: "column",
              labelCol: 0,
              valueCols: [2],
              startRow: 2,
              endRow: 6,
              palette: "ocean",
              showLegend: false,
              showLabels: true,
              showGrid: true,
              excludeTotals: true,
              x: 580,
              y: 38,
              w: 465,
              h: 300,
            },
          ],
        },
      ],
    },
  },
];
