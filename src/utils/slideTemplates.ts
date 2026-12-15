import type { MoonSlideDeckData, MoonSlideItem, SlideElement } from "../types/workspace";

export interface SlideTemplate {
  id: string;
  name: string;
  category: string;
  themeLabel: string;
  description: string;
  data: MoonSlideDeckData;
}

type ThemeStyle =
  | "madison"
  | "ion"
  | "banded"
  | "facet"
  | "integral"
  | "berlin"
  | "atlas"
  | "gallery"
  | "circuit"
  | "wisp";

interface SuiteTheme {
  style: ThemeStyle;
  bg: string;
  bandBg: string;
  bandSecondary: string;
  surface: string;
  surfaceBorder: string;
  altSurface: string;
  altBorder: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  onBand: string;
  onBandMuted: string;
  displayFont: string;
  bodyFont: string;
  darkDeck?: boolean;
}

let elCounter = 1;
const eid = (prefix: string) => `${prefix}_${elCounter++}`;

function textEl(
  prefix: string,
  x: number,
  y: number,
  w: number,
  h: number,
  content: string,
  opts: Partial<SlideElement> = {}
): SlideElement {
  return {
    id: eid(prefix),
    type: "text",
    x,
    y,
    w,
    h,
    content,
    fontSize: 18,
    fontWeight: "normal",
    align: "left",
    color: "#1C1917",
    ...opts,
  };
}

function shapeEl(
  prefix: string,
  shapeKind: "rect" | "rounded" | "circle" | "line",
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string
): SlideElement {
  return {
    id: eid(prefix),
    type: "shape",
    shapeKind,
    x,
    y,
    w,
    h,
    fill,
    stroke,
  };
}

/**
 * Adds unmistakable classic suite-style geometric theme chrome (Facet corners,
 * Banded ribbons, Ion sidebars, Integral split bands, Madison executive headers, etc.)
 * to every content slide so each deck has a cohesive visual identity.
 */
function contentChrome(id: string, t: SuiteTheme, footerLabel: string): SlideElement[] {
  const els: SlideElement[] = [];
  switch (t.style) {
    case "facet":
      // Classic stepped geometric blocks along right edge
      els.push(shapeEl(id, "rect", 96.5, 0, 3.5, 42, t.bandBg));
      els.push(shapeEl(id, "rect", 96.5, 42, 3.5, 24, t.bandSecondary));
      els.push(shapeEl(id, "rect", 96.5, 66, 3.5, 34, t.surface));
      els.push(shapeEl(id, "line", 6, 93, 86, 0.5, t.surfaceBorder));
      break;
    case "ion":
      // Bold left vertical bar + crisp top-right accent block
      els.push(shapeEl(id, "rect", 0, 0, 2.4, 100, t.bandBg));
      els.push(shapeEl(id, "rect", 86, 0, 14, 2.2, t.bandSecondary));
      break;
    case "banded":
      // Signature top color band + slim bottom stripe
      els.push(shapeEl(id, "rect", 0, 0, 100, 3.2, t.bandBg));
      els.push(shapeEl(id, "rect", 0, 96.8, 100, 3.2, t.bandBg));
      break;
    case "integral":
      // Deep left accent strip + dual-tone top accent
      els.push(shapeEl(id, "rect", 0, 0, 3.2, 100, t.bandBg));
      els.push(shapeEl(id, "rect", 3.2, 0, 1.2, 100, t.bandSecondary));
      break;
    case "berlin":
      // Architectural top stripe + bottom right block
      els.push(shapeEl(id, "rect", 0, 0, 100, 2.4, t.bandBg));
      els.push(shapeEl(id, "rect", 78, 95.5, 22, 4.5, t.bandSecondary));
      break;
    case "madison":
      // Classic executive header underline & subtle navy top bar
      els.push(shapeEl(id, "rect", 0, 0, 100, 2.2, t.bandBg));
      els.push(shapeEl(id, "line", 6, 23.5, 88, 0.7, t.bandSecondary));
      break;
    case "gallery":
      // Dark studio mat border with crimson accent bar
      els.push(shapeEl(id, "rect", 0, 0, 100, 1.8, t.accent));
      els.push(shapeEl(id, "line", 6, 92, 88, 0.5, t.surfaceBorder));
      break;
    case "circuit":
      // Technical indigo top bar + accent block
      els.push(shapeEl(id, "rect", 0, 0, 100, 2.8, t.bandBg));
      els.push(shapeEl(id, "rect", 0, 2.8, 22, 1.0, t.bandSecondary));
      break;
    case "wisp":
      // Soft executive top ribbon + bottom accent strip
      els.push(shapeEl(id, "rect", 0, 0, 100, 2.4, t.bandBg));
      els.push(shapeEl(id, "rect", 0, 96.5, 30, 3.5, t.bandSecondary));
      break;
    case "atlas":
    default:
      els.push(shapeEl(id, "rect", 0, 0, 100, 2.4, t.bandBg));
      els.push(shapeEl(id, "rect", 6, 23.5, 16, 0.9, t.accent));
      break;
  }

  if (footerLabel) {
    els.push(
      textEl(id, 6, 93.2, 72, 4.5, footerLabel, {
        fontSize: 10,
        fontFamily: t.bodyFont,
        color: t.darkDeck ? t.onBandMuted : t.muted,
      })
    );
  }
  return els;
}

function coverSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  subtitle: string,
  footer: string,
  notes: string,
  splitHero = false
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  const elements: SlideElement[] = [];

  if (splitHero) {
    // Classic Banded / Integral / Madison two-tone geometric title cover
    elements.push(shapeEl(id, "rect", 0, 0, 34, 100, t.bandBg));
    elements.push(shapeEl(id, "rect", 34, 0, 1.6, 100, t.bandSecondary));
    elements.push(
      textEl(id, 5, 16, 25, 10, kicker.toUpperCase(), {
        fontSize: 12,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: t.accentSoft,
      })
    );
    elements.push(shapeEl(id, "line", 5, 28, 12, 1, t.accentSoft));
    elements.push(
      textEl(id, 5, 76, 25, 16, footer, {
        fontSize: 12.5,
        fontFamily: t.bodyFont,
        color: t.onBandMuted,
      })
    );
    elements.push(
      textEl(id, 40, 25, 54, 28, title, {
        fontSize: 40,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      })
    );
    elements.push(shapeEl(id, "line", 40, 56, 18, 1.1, t.accent));
    elements.push(
      textEl(id, 40, 61, 52, 18, subtitle, {
        fontSize: 18,
        fontFamily: t.bodyFont,
        color: dark ? t.onBandMuted : t.muted,
      })
    );
  } else {
    // Classic full-band header or dark title cover
    const useSolidBand = !dark && (t.style === "madison" || t.style === "circuit" || t.style === "wisp" || t.style === "berlin");
    if (useSolidBand) {
      elements.push(shapeEl(id, "rect", 0, 0, 100, 64, t.bandBg));
      elements.push(shapeEl(id, "rect", 0, 64, 100, 2.2, t.bandSecondary));
      elements.push(
        textEl(id, 8, 14, 82, 8, kicker.toUpperCase(), {
          fontSize: 12.5,
          fontWeight: "bold",
          fontFamily: t.bodyFont,
          color: t.accentSoft,
        })
      );
      elements.push(
        textEl(id, 8, 24, 84, 30, title, {
          fontSize: 42,
          fontWeight: "bold",
          fontFamily: t.displayFont,
          color: t.onBand,
        })
      );
      elements.push(
        textEl(id, 8, 70, 82, 13, subtitle, {
          fontSize: 19,
          fontFamily: t.bodyFont,
          color: t.ink,
        })
      );
      elements.push(
        textEl(id, 8, 85, 82, 8, footer, {
          fontSize: 13.5,
          fontWeight: "semibold",
          fontFamily: t.bodyFont,
          color: t.muted,
        })
      );
    } else {
      // Facet / Ion / Gallery crisp geometric cover
      elements.push(...contentChrome(id, t, ""));
      if (t.style === "facet") {
        elements.push(shapeEl(id, "rect", 86, 0, 14, 48, t.bandBg));
        elements.push(shapeEl(id, "rect", 86, 48, 14, 24, t.bandSecondary));
        elements.push(shapeEl(id, "rect", 86, 72, 14, 28, t.surface));
      }
      elements.push(
        textEl(id, 8, 19, 74, 8, kicker.toUpperCase(), {
          fontSize: 13,
          fontWeight: "bold",
          fontFamily: t.bodyFont,
          color: dark ? t.accentSoft : t.accent,
        })
      );
      elements.push(
        textEl(id, 8, 29, 76, 26, title, {
          fontSize: 42,
          fontWeight: "bold",
          fontFamily: t.displayFont,
          color: dark ? t.onBand : t.ink,
        })
      );
      elements.push(shapeEl(id, "line", 8, 58, 18, 1.1, dark ? t.accentSoft : t.accent));
      elements.push(
        textEl(id, 8, 63, 74, 15, subtitle, {
          fontSize: 19,
          fontFamily: t.bodyFont,
          color: dark ? t.onBandMuted : t.muted,
        })
      );
      elements.push(
        textEl(id, 8, 83, 74, 8, footer, {
          fontSize: 13.5,
          fontWeight: "semibold",
          fontFamily: t.bodyFont,
          color: dark ? t.onBandMuted : t.muted,
        })
      );
    }
  }

  return {
    id,
    layout: "title",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements,
  };
}

function sectionSlide(
  id: string,
  t: SuiteTheme,
  sectionNum: string,
  title: string,
  subtitle: string,
  notes: string
): MoonSlideItem {
  return {
    id,
    layout: "section",
    background: t.bandBg,
    accentBar: false,
    notes,
    transition: "slide",
    elements: [
      shapeEl(id, "rect", 0, 0, 4.5, 100, t.bandSecondary),
      textEl(id, 10, 24, 50, 9, sectionNum.toUpperCase(), {
        fontSize: 14,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: t.accentSoft,
      }),
      textEl(id, 10, 34, 82, 22, title, {
        fontSize: 42,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: t.onBand,
      }),
      shapeEl(id, "line", 10, 58, 18, 1.1, t.accentSoft),
      textEl(id, 10, 63, 76, 16, subtitle, {
        fontSize: 19,
        fontFamily: t.bodyFont,
        color: t.onBandMuted,
      }),
    ],
  };
}

function kpiSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  stats: Array<{ value: string; label: string; detail: string }>,
  takeaways: string[],
  footerLabel: string,
  notes: string
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  const elements: SlideElement[] = [
    ...contentChrome(id, t, footerLabel),
    textEl(id, 6, 6.5, 68, 5.5, kicker.toUpperCase(), {
      fontSize: 11.5,
      fontWeight: "bold",
      fontFamily: t.bodyFont,
      color: dark ? t.accentSoft : t.accent,
    }),
    textEl(id, 6, 12, 86, 10.5, title, {
      fontSize: 28,
      fontWeight: "bold",
      fontFamily: t.displayFont,
      color: dark ? t.onBand : t.ink,
    }),
  ];

  stats.slice(0, 3).forEach((st, idx) => {
    const x = 6 + idx * 30;
    elements.push(
      shapeEl(
        id,
        "rounded",
        x,
        28,
        27,
        30,
        dark ? t.surface : idx === 0 ? t.surface : "#FFFFFF",
        t.surfaceBorder
      )
    );
    elements.push(shapeEl(id, "rect", x, 28, 27, 2.2, idx === 1 ? t.bandSecondary : t.bandBg));
    elements.push(
      textEl(id, x + 2, 32.5, 23, 11, st.value, {
        fontSize: 29,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.accent,
      })
    );
    elements.push(
      textEl(id, x + 2, 44, 23, 6.5, st.label, {
        fontSize: 13.5,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: dark ? t.onBand : t.ink,
      })
    );
    elements.push(
      textEl(id, x + 2, 50.5, 23, 7, st.detail, {
        fontSize: 11.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBandMuted : t.muted,
      })
    );
  });

  elements.push(
    shapeEl(id, "rounded", 6, 63, 87, 26, dark ? t.altSurface : t.altSurface, t.altBorder)
  );
  elements.push(
    textEl(id, 8.5, 66.5, 82, 21, takeaways.map((line) => `•  ${line}`).join("\n\n"), {
      fontSize: 15,
      fontFamily: t.bodyFont,
      color: dark ? t.onBand : t.ink,
    })
  );

  return {
    id,
    layout: "title-content",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements,
  };
}

function twoColumnSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  left: { heading: string; bullets: string[] },
  right: { heading: string; bullets: string[] },
  footerLabel: string,
  notes: string
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  return {
    id,
    layout: "two-column",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements: [
      ...contentChrome(id, t, footerLabel),
      textEl(id, 6, 6.5, 68, 5.5, kicker.toUpperCase(), {
        fontSize: 11.5,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: dark ? t.accentSoft : t.accent,
      }),
      textEl(id, 6, 12, 86, 10.5, title, {
        fontSize: 28,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      }),
      shapeEl(id, "rounded", 6, 27, 42, 61, t.surface, t.surfaceBorder),
      shapeEl(id, "rect", 6, 27, 42, 7.5, t.bandBg),
      textEl(id, 8.5, 28.3, 37, 6, left.heading, {
        fontSize: 15,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: t.onBand,
      }),
      textEl(id, 8.5, 38, 37, 47, left.bullets.map((b) => `•  ${b}`).join("\n\n"), {
        fontSize: 14.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBand : t.ink,
      }),
      shapeEl(id, "rounded", 51, 27, 42, 61, dark ? t.altSurface : "#FFFFFF", t.altBorder),
      shapeEl(id, "rect", 51, 27, 42, 7.5, t.bandSecondary),
      textEl(id, 53.5, 28.3, 37, 6, right.heading, {
        fontSize: 15,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: t.onBand,
      }),
      textEl(id, 53.5, 38, 37, 47, right.bullets.map((b) => `•  ${b}`).join("\n\n"), {
        fontSize: 14.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBand : t.ink,
      }),
    ],
  };
}

function threePillarSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  cards: Array<{ tag: string; heading: string; body: string }>,
  footerLabel: string,
  notes: string
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  const elements: SlideElement[] = [
    ...contentChrome(id, t, footerLabel),
    textEl(id, 6, 6.5, 68, 5.5, kicker.toUpperCase(), {
      fontSize: 11.5,
      fontWeight: "bold",
      fontFamily: t.bodyFont,
      color: dark ? t.accentSoft : t.accent,
    }),
    textEl(id, 6, 12, 86, 10.5, title, {
      fontSize: 28,
      fontWeight: "bold",
      fontFamily: t.displayFont,
      color: dark ? t.onBand : t.ink,
    }),
  ];

  cards.slice(0, 3).forEach((card, idx) => {
    const x = 6 + idx * 30;
    elements.push(
      shapeEl(
        id,
        "rounded",
        x,
        28,
        27,
        60,
        dark ? t.surface : idx % 2 === 0 ? t.surface : "#FFFFFF",
        t.surfaceBorder
      )
    );
    elements.push(shapeEl(id, "rect", x, 28, 27, 2.5, idx === 1 ? t.bandSecondary : t.bandBg));
    elements.push(
      textEl(id, x + 2, 33, 23, 6, card.tag.toUpperCase(), {
        fontSize: 11,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: dark ? t.accentSoft : t.accent,
      })
    );
    elements.push(
      textEl(id, x + 2, 39.5, 23, 11, card.heading, {
        fontSize: 17,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      })
    );
    elements.push(
      textEl(id, x + 2, 51.5, 23, 34, card.body, {
        fontSize: 13.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBandMuted : t.muted,
      })
    );
  });

  return {
    id,
    layout: "title-content",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements,
  };
}

function timelineSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  steps: Array<{ phase: string; heading: string; detail: string }>,
  footerLabel: string,
  notes: string
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  const elements: SlideElement[] = [
    ...contentChrome(id, t, footerLabel),
    textEl(id, 6, 6.5, 68, 5.5, kicker.toUpperCase(), {
      fontSize: 11.5,
      fontWeight: "bold",
      fontFamily: t.bodyFont,
      color: dark ? t.accentSoft : t.accent,
    }),
    textEl(id, 6, 12, 86, 10.5, title, {
      fontSize: 28,
      fontWeight: "bold",
      fontFamily: t.displayFont,
      color: dark ? t.onBand : t.ink,
    }),
    shapeEl(id, "line", 6, 33.5, 87, 1.1, t.bandBg),
  ];

  const count = Math.min(steps.length, 4);
  const colW = count === 4 ? 20.5 : 27.5;
  const gap = count === 4 ? 1.65 : 2.25;

  steps.slice(0, count).forEach((step, idx) => {
    const x = 6 + idx * (colW + gap);
    elements.push(shapeEl(id, "rounded", x, 30, colW * 0.6, 6.8, idx % 2 === 0 ? t.bandBg : t.bandSecondary));
    elements.push(
      textEl(id, x + 1, 31.2, colW * 0.56, 5, step.phase.toUpperCase(), {
        fontSize: 10.5,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: t.onBand,
      })
    );
    elements.push(
      shapeEl(
        id,
        "rounded",
        x,
        40,
        colW,
        47,
        dark ? t.surface : idx % 2 === 0 ? t.surface : "#FFFFFF",
        t.surfaceBorder
      )
    );
    elements.push(
      textEl(id, x + 1.6, 43.5, colW - 3.2, 12, step.heading, {
        fontSize: 15.5,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      })
    );
    elements.push(
      textEl(id, x + 1.6, 56.5, colW - 3.2, 28, step.detail, {
        fontSize: 12.8,
        fontFamily: t.bodyFont,
        color: dark ? t.onBandMuted : t.muted,
      })
    );
  });

  return {
    id,
    layout: "title-content",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements,
  };
}

function bulletsWithCalloutSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  title: string,
  bullets: string[],
  callout: { label: string; headline: string; body: string },
  footerLabel: string,
  notes: string
): MoonSlideItem {
  const dark = Boolean(t.darkDeck);
  return {
    id,
    layout: "title-content",
    background: t.bg,
    accentBar: false,
    notes,
    transition: "fade",
    elements: [
      ...contentChrome(id, t, footerLabel),
      textEl(id, 6, 6.5, 68, 5.5, kicker.toUpperCase(), {
        fontSize: 11.5,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: dark ? t.accentSoft : t.accent,
      }),
      textEl(id, 6, 12, 86, 10.5, title, {
        fontSize: 28,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      }),
      textEl(id, 6, 28, 54, 60, bullets.map((b) => `•  ${b}`).join("\n\n"), {
        fontSize: 15.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBand : t.ink,
      }),
      shapeEl(id, "rounded", 63, 27, 30, 60, t.surface, t.surfaceBorder),
      shapeEl(id, "rect", 63, 27, 30, 2.6, t.bandBg),
      textEl(id, 65.5, 32, 25, 6, callout.label.toUpperCase(), {
        fontSize: 11,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: dark ? t.accentSoft : t.accent,
      }),
      textEl(id, 65.5, 40, 25, 14, callout.headline, {
        fontSize: 21,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: dark ? t.onBand : t.ink,
      }),
      shapeEl(id, "line", 65.5, 56, 10, 0.9, t.bandSecondary),
      textEl(id, 65.5, 59, 25, 25, callout.body, {
        fontSize: 13.5,
        fontFamily: t.bodyFont,
        color: dark ? t.onBandMuted : t.muted,
      }),
    ],
  };
}

function closingSlide(
  id: string,
  t: SuiteTheme,
  kicker: string,
  headline: string,
  subtext: string,
  contactLines: string,
  notes: string
): MoonSlideItem {
  return {
    id,
    layout: "section",
    background: t.bandBg,
    accentBar: false,
    notes,
    transition: "fade",
    elements: [
      shapeEl(id, "rect", 0, 88, 100, 12, t.bandSecondary),
      textEl(id, 9, 18, 70, 7, kicker.toUpperCase(), {
        fontSize: 13,
        fontWeight: "bold",
        fontFamily: t.bodyFont,
        color: t.accentSoft,
      }),
      textEl(id, 9, 28, 82, 24, headline, {
        fontSize: 38,
        fontWeight: "bold",
        fontFamily: t.displayFont,
        color: t.onBand,
      }),
      textEl(id, 9, 55, 78, 15, subtext, {
        fontSize: 17.5,
        fontFamily: t.bodyFont,
        color: t.onBandMuted,
      }),
      textEl(id, 9, 91, 82, 6, contactLines, {
        fontSize: 13.5,
        fontWeight: "semibold",
        fontFamily: t.bodyFont,
        color: t.onBand,
      }),
    ],
  };
}

/* ---------------- CLASSIC PRODUCTIVITY SUITE THEMES ---------------- */

const THEMES: Record<ThemeStyle, SuiteTheme> = {
  madison: {
    style: "madison",
    bg: "#FFFFFF",
    bandBg: "#1B365D",
    bandSecondary: "#2B579A",
    surface: "#F2F6FB",
    surfaceBorder: "#CAD8EC",
    altSurface: "#F8FAFC",
    altBorder: "#DCE4EF",
    ink: "#162133",
    muted: "#4A5A70",
    accent: "#2B579A",
    accentSoft: "#C5D9F1",
    onBand: "#FFFFFF",
    onBandMuted: "#DCE8F7",
    displayFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
  },
  banded: {
    style: "banded",
    bg: "#FFFFFF",
    bandBg: "#2B579A",
    bandSecondary: "#1E3F72",
    surface: "#F1F5FB",
    surfaceBorder: "#C5D7EE",
    altSurface: "#F8FAFC",
    altBorder: "#D9E2EC",
    ink: "#182230",
    muted: "#4B5563",
    accent: "#2B579A",
    accentSoft: "#D6E4F7",
    onBand: "#FFFFFF",
    onBandMuted: "#E0ECFA",
    displayFont: "Inter",
    bodyFont: "Inter",
  },
  facet: {
    style: "facet",
    bg: "#FFFFFF",
    bandBg: "#217346",
    bandSecondary: "#3E9263",
    surface: "#EEF7F2",
    surfaceBorder: "#BDDCC9",
    altSurface: "#F7FAF8",
    altBorder: "#D6E6DC",
    ink: "#16281F",
    muted: "#475E52",
    accent: "#217346",
    accentSoft: "#C4E6D3",
    onBand: "#FFFFFF",
    onBandMuted: "#DCF2E6",
    displayFont: "Plus Jakarta Sans",
    bodyFont: "DM Sans",
  },
  ion: {
    style: "ion",
    bg: "#FFFFFF",
    bandBg: "#B81D24",
    bandSecondary: "#8F141A",
    surface: "#FDF2F2",
    surfaceBorder: "#F0C9CB",
    altSurface: "#FAF8F8",
    altBorder: "#E6DEDE",
    ink: "#1C1917",
    muted: "#57534E",
    accent: "#B81D24",
    accentSoft: "#F7D2D4",
    onBand: "#FFFFFF",
    onBandMuted: "#FCE8E9",
    displayFont: "Montserrat",
    bodyFont: "Inter",
  },
  integral: {
    style: "integral",
    bg: "#FFFFFF",
    bandBg: "#0F5C66",
    bandSecondary: "#1D808D",
    surface: "#EEF7F8",
    surfaceBorder: "#B9DBE0",
    altSurface: "#F7FAFA",
    altBorder: "#D5E5E7",
    ink: "#13292D",
    muted: "#476064",
    accent: "#0F5C66",
    accentSoft: "#BEE4E9",
    onBand: "#FFFFFF",
    onBandMuted: "#D9EFF2",
    displayFont: "DM Sans",
    bodyFont: "Inter",
  },
  berlin: {
    style: "berlin",
    bg: "#FFFFFF",
    bandBg: "#B45309",
    bandSecondary: "#8C3D07",
    surface: "#FEF6EC",
    surfaceBorder: "#F2D3A8",
    altSurface: "#FAF8F5",
    altBorder: "#E8DED2",
    ink: "#1F1A17",
    muted: "#5C524B",
    accent: "#B45309",
    accentSoft: "#FBE3BE",
    onBand: "#FFFFFF",
    onBandMuted: "#FDEBD0",
    displayFont: "Fraunces",
    bodyFont: "Plus Jakarta Sans",
  },
  atlas: {
    style: "atlas",
    bg: "#FFFFFF",
    bandBg: "#334155",
    bandSecondary: "#475569",
    surface: "#F3F5F8",
    surfaceBorder: "#D0D7E2",
    altSurface: "#F8FAFC",
    altBorder: "#E2E8F0",
    ink: "#0F172A",
    muted: "#475569",
    accent: "#2B579A",
    accentSoft: "#CBD5E1",
    onBand: "#FFFFFF",
    onBandMuted: "#E2E8F0",
    displayFont: "Plus Jakarta Sans",
    bodyFont: "Inter",
  },
  gallery: {
    style: "gallery",
    bg: "#1E1F24",
    bandBg: "#141519",
    bandSecondary: "#B81D24",
    surface: "#282A30",
    surfaceBorder: "#3F424C",
    altSurface: "#23252A",
    altBorder: "#393C46",
    ink: "#F8FAFC",
    muted: "#CBD5E1",
    accent: "#D9383E",
    accentSoft: "#F3C6C8",
    onBand: "#FFFFFF",
    onBandMuted: "#D1D5DB",
    displayFont: "Playfair Display",
    bodyFont: "Inter",
    darkDeck: true,
  },
  circuit: {
    style: "circuit",
    bg: "#FFFFFF",
    bandBg: "#25316D",
    bandSecondary: "#3F51B5",
    surface: "#EFF2FA",
    surfaceBorder: "#C5CEEB",
    altSurface: "#F8F9FD",
    altBorder: "#DCE0F0",
    ink: "#1A2040",
    muted: "#4B5570",
    accent: "#25316D",
    accentSoft: "#C8D1F2",
    onBand: "#FFFFFF",
    onBandMuted: "#DDE3FA",
    displayFont: "Source Serif 4",
    bodyFont: "Inter",
  },
  wisp: {
    style: "wisp",
    bg: "#FFFFFF",
    bandBg: "#5B2552",
    bandSecondary: "#853B78",
    surface: "#FAF2F8",
    surfaceBorder: "#E5C8DF",
    altSurface: "#FAF7F9",
    altBorder: "#E6DCE4",
    ink: "#231922",
    muted: "#5E4F5B",
    accent: "#5B2552",
    accentSoft: "#F1CCE9",
    onBand: "#FFFFFF",
    onBandMuted: "#F6DFF1",
    displayFont: "Fraunces",
    bodyFont: "Outfit",
  },
};

/* ---------------- 12 CLASSIC SUITE-STYLE SLIDE DECKS (1 TO 10 SLIDES) ---------------- */

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  /* ---------- 1 SLIDE: ONE-PAGE EXECUTIVE BRIEF (MADISON NAVY) ---------- */
  {
    id: "slide-one-brief",
    name: "Executive One-Slide Brief",
    category: "Executive",
    themeLabel: "Madison Navy",
    description: "1-slide boardroom brief with executive header band, 3 KPI tiles, summary, and decision ask.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        {
          id: "ob1",
          layout: "title-content",
          background: "#FFFFFF",
          accentBar: false,
          notes: "Deliver the complete proposal in 3 minutes: headline, KPIs, and approval ask.",
          transition: "fade",
          elements: [
            shapeEl("ob1", "rect", 0, 0, 100, 21, "#1B365D"),
            shapeEl("ob1", "rect", 0, 21, 100, 1.5, "#2B579A"),
            textEl("ob1", 6, 3.5, 60, 5, "EXECUTIVE SUMMARY BRIEF · Q1 2027", {
              fontSize: 11,
              fontWeight: "bold",
              fontFamily: "Inter",
              color: "#C5D9F1",
            }),
            textEl("ob1", 6, 9, 88, 10, "Regional Fulfillment Upgrade — Phase 2 Approval", {
              fontSize: 25,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#FFFFFF",
            }),
            shapeEl("ob1", "rounded", 6, 26, 27, 21, "#F2F6FB", "#CAD8EC"),
            textEl("ob1", 8, 28, 23, 10, "$420,000", {
              fontSize: 24,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#1B365D",
            }),
            textEl("ob1", 8, 39, 23, 6.5, "Total Capital Investment", {
              fontSize: 12,
              fontWeight: "semibold",
              color: "#4A5A70",
            }),
            shapeEl("ob1", "rounded", 36.5, 26, 27, 21, "#EEF7F2", "#BDDCC9"),
            textEl("ob1", 38.5, 28, 23, 10, "14 Months", {
              fontSize: 24,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#217346",
            }),
            textEl("ob1", 38.5, 39, 23, 6.5, "Estimated Payback Period", {
              fontSize: 12,
              fontWeight: "semibold",
              color: "#16281F",
            }),
            shapeEl("ob1", "rounded", 67, 26, 27, 21, "#FDF2F2", "#F0C9CB"),
            textEl("ob1", 69, 28, 23, 10, "+34%", {
              fontSize: 24,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#B81D24",
            }),
            textEl("ob1", 69, 39, 23, 6.5, "Daily Shipping Capacity", {
              fontSize: 12,
              fontWeight: "semibold",
              color: "#57534E",
            }),
            shapeEl("ob1", "rounded", 6, 51, 56, 40, "#F8FAFC", "#DCE4EF"),
            textEl("ob1", 8.5, 54, 51, 7, "Business Rationale & Verified Pilot Results", {
              fontSize: 15,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#1B365D",
            }),
            textEl(
              "ob1",
              8.5,
              62,
              51,
              27,
              "•  Phase 1 in Denver cut pick-and-pack errors by 61% and saved $18,000/month in overtime.\n•  Adding automated sorting in Chicago and Dallas handles Q4 peak demand without leasing overflow space.\n•  Equipment lead time is 9 weeks; approving by Jan 15 preserves a May go-live date.",
              { fontSize: 13.5, fontFamily: "Inter", color: "#334155" }
            ),
            shapeEl("ob1", "rounded", 65, 51, 29, 40, "#F2F6FB", "#CAD8EC"),
            shapeEl("ob1", "rect", 65, 51, 29, 2.2, "#2B579A"),
            textEl("ob1", 67.5, 55, 24, 7, "Decision Requested", {
              fontSize: 15,
              fontWeight: "bold",
              fontFamily: "Plus Jakarta Sans",
              color: "#1B365D",
            }),
            textEl(
              "ob1",
              67.5,
              63,
              24,
              26,
              "Authorize $420K CapEx release from Operations budget.\n\nSponsor: Dana Kim\nTarget Sign-Off: Jan 15",
              { fontSize: 13.5, fontFamily: "Inter", color: "#162133" }
            ),
          ],
        },
      ],
    },
  },

  /* ---------- 1 SLIDE: EVENT & TOWN HALL POSTER (ION CRIMSON) ---------- */
  {
    id: "slide-one-event",
    name: "Event & Town Hall Poster",
    category: "Events",
    themeLabel: "Ion Crimson",
    description: "1-slide widescreen announcement card with Ion crimson sidebar and date/location block.",
    data: {
      theme: "crimson-classic",
      slides: [
        {
          id: "ev1",
          layout: "title",
          background: "#FFFFFF",
          accentBar: false,
          notes: "Share on lobby displays, company announcements, or export directly as a handout PDF.",
          transition: "fade",
          elements: [
            shapeEl("ev1", "rect", 0, 0, 4.5, 100, "#B81D24"),
            shapeEl("ev1", "rect", 63, 0, 37, 100, "#1C1917"),
            shapeEl("ev1", "rect", 63, 0, 1.5, 100, "#B81D24"),
            textEl("ev1", 9, 14, 50, 7, "ANNUAL COMPANY SYMPOSIUM · SAVE THE DATE", {
              fontSize: 12,
              fontWeight: "bold",
              fontFamily: "Inter",
              color: "#B81D24",
            }),
            textEl("ev1", 9, 23, 50, 30, "Product Craft &\nCustomer Summit\n2027", {
              fontSize: 38,
              fontWeight: "bold",
              fontFamily: "Montserrat",
              color: "#1C1917",
            }),
            shapeEl("ev1", "line", 9, 57, 16, 1.1, "#B81D24"),
            textEl(
              "ev1",
              9,
              62,
              49,
              18,
              "Keynote talks, live design critiques, customer panels, and hands-on breakout sessions across three tracks.",
              { fontSize: 16, fontFamily: "Inter", color: "#57534E" }
            ),
            textEl("ev1", 9, 83, 49, 8, "Register at events.example.com · Open to all staff & partners", {
              fontSize: 13,
              fontWeight: "bold",
              fontFamily: "Inter",
              color: "#96161C",
            }),
            textEl("ev1", 68, 16, 27, 7, "EVENT SCHEDULE", {
              fontSize: 12,
              fontWeight: "bold",
              fontFamily: "Inter",
              color: "#F7D2D4",
            }),
            textEl("ev1", 68, 25, 27, 16, "Thursday\nMay 14, 2027\n9:00 AM – 4:30 PM", {
              fontSize: 19,
              fontWeight: "bold",
              fontFamily: "Montserrat",
              color: "#FFFFFF",
            }),
            shapeEl("ev1", "line", 68, 45, 12, 1, "#B81D24"),
            textEl(
              "ev1",
              68,
              49,
              27,
              38,
              "Location\nCivic Conference Center\nGrand Hall B\n\nKeynote Speaker\nNadia Alvarez, VP Design\n\nLunch & evening reception included.",
              { fontSize: 13.5, fontFamily: "Inter", color: "#E7E2DF" }
            ),
          ],
        },
      ],
    },
  },

  /* ---------- 2 SLIDES: COMPARISON & RECOMMENDATION (BANDED BLUE) ---------- */
  {
    id: "slide-two-comparison",
    name: "Comparison & Recommendation",
    category: "Business",
    themeLabel: "Banded Blue",
    description: "2-slide classic corporate brief pairing a split title slide with Option A vs. Option B.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "cmp1",
          THEMES.banded,
          "OPERATIONS RECOMMENDATION",
          "Client Onboarding Workflow Upgrade",
          "Comparing our current manual intake process against a unified self-serve rollout",
          "Prepared for Executive Committee · January 2027",
          "Frame the decision clearly on slide 1, then walk through the comparison on slide 2.",
          true
        ),
        twoColumnSlide(
          "cmp2",
          THEMES.banded,
          "OPTION COMPARISON",
          "Current Process vs. Recommended Workflow",
          {
            heading: "Current State (14 Business Days)",
            bullets: [
              "Intake details collected across 4 separate emailed forms and spreadsheets.",
              "Compliance sign-offs wait an average of 5 days for print-and-scan signatures.",
              "Account managers spend 6.5 hours per client re-entering duplicate fields.",
              "22% of new accounts miss their target kickoff week due to missing paperwork.",
            ],
          },
          {
            heading: "Recommended Upgrade (48 Hours)",
            bullets: [
              "Single structured onboarding packet routed automatically to Legal, Billing & Delivery.",
              "Digital approval sheets completed and archived in under 15 minutes.",
              "Account setup reduced to 45 minutes per client — saving 180 staff hours per quarter.",
              "Standardized Day-1 checklist raises on-time project kickoffs to 96%.",
            ],
          },
          "Banded Blue · Operations Recommendation",
          "Ask leadership to approve a 30-day pilot with the next 10 newly signed accounts."
        ),
      ],
    },
  },

  /* ---------- 3 SLIDES: WEEKLY PROJECT STATUS (FACET EMERALD) ---------- */
  {
    id: "slide-three-status",
    name: "Weekly Project Status",
    category: "Operations",
    themeLabel: "Facet Emerald",
    description: "3-slide Facet green weekly deck: Cover, Completed / Active / Risks board, and Next Week plan.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "st1",
          THEMES.facet,
          "WEEKLY STATUS REPORT · WEEK 03",
          "Product & Delivery Sync",
          "Milestones completed, active workstreams, open risks, and next week's schedule",
          "Project Manager: Maya Lin · Engineering, Design & Operations",
          "Keep weekly status reviews crisp—spend 3–4 minutes per slide.",
          false
        ),
        threePillarSlide(
          "st2",
          THEMES.facet,
          "CURRENT SPRINT SUMMARY",
          "Completed, In Progress & Open Risks",
          [
            {
              tag: "Completed",
              heading: "Shipped This Week",
              body: "• Launched self-serve invoice history for 340 active business accounts.\n\n• Resolved 14 priority support tickets (3.4 hr average turnaround).\n\n• Finalized annual freight carrier contract at 8% volume savings.",
            },
            {
              tag: "In Progress",
              heading: "Active Workstreams",
              body: "• Mobile checkout speed improvements (75% complete; QA starts Thu).\n\n• Localized billing guides for Germany and France.\n\n• Annual SOC 2 security evidence collection.",
            },
            {
              tag: "Attention Needed",
              heading: "Risks & Blockers",
              body: "• Pending sandbox credentials from payment gateway (Owner: Jordan).\n\n• Final legal sign-off needed on updated privacy notice before Friday.",
            },
          ],
          "Facet Emerald · Weekly Status Report",
          "Focus discussion on assigning owners to clear the two items in Attention Needed."
        ),
        timelineSlide(
          "st3",
          THEMES.facet,
          "UPCOMING SCHEDULE",
          "Next Week's Key Milestones",
          [
            { phase: "Monday", heading: "QA Verification", detail: "Complete iOS & desktop load testing for checkout flow (Sam)." },
            { phase: "Tuesday", heading: "Legal Sign-Off", detail: "Approve updated privacy & billing footer text (Elena)." },
            { phase: "Thursday", heading: "Staged Release", detail: "Deploy release v4.2 to 20% of accounts and verify metrics (DevOps)." },
            { phase: "Friday", heading: "Customer Recap", detail: "Send monthly release summary and review CSAT scores (Maya)." },
          ],
          "Facet Emerald · Weekly Status Report",
          "Confirm each owner agrees with their milestone date before closing the meeting."
        ),
      ],
    },
  },

  /* ---------- 4 SLIDES: CLASSIC BUSINESS PITCH (INTEGRAL TEAL) ---------- */
  {
    id: "slide-four-pitch",
    name: "Classic Business Pitch",
    category: "Business",
    themeLabel: "Integral Teal",
    description: "4-slide Integral teal presentation covering opportunity, solution pillars, rollout, and KPIs.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "bp1",
          THEMES.integral,
          "PRODUCT LAUNCH PROPOSAL",
          "Harbor Brew Cold-Press 2.0",
          "Expanding our countertop brewer across 180 specialty retail locations",
          "Product Marketing & Retail Operations · Spring 2027",
          "Introduce the product launch objectives and retail rollout scope.",
          true
        ),
        twoColumnSlide(
          "bp2",
          THEMES.integral,
          "MARKET OPPORTUNITY",
          "Customer Pain Points & Our Product Upgrade",
          {
            heading: "Why Buyers Look for Better Options",
            bullets: [
              "Traditional cold brew requires 14–18 hours of overnight steeping.",
              "Bulky glass pitchers take up too much refrigerator shelf space.",
              "Inconsistent extraction leads to bitter or watered-down batches.",
            ],
          },
          {
            heading: "Cold-Press 2.0 Solution",
            bullets: [
              "Rapid vacuum-pulse brewing produces smooth concentrate in 12 minutes.",
              "Compact 5-inch brushed steel base with dishwasher-safe carafe.",
              "Three calibrated strength presets with automatic shutoff timer.",
            ],
          },
          "Integral Teal · Product Launch Proposal",
          "Highlight the 12-minute brew cycle as the strongest purchase trigger in customer testing."
        ),
        timelineSlide(
          "bp3",
          THEMES.integral,
          "GO-TO-MARKET PLAN",
          "Six-Week Launch Schedule",
          [
            { phase: "Weeks 1–2", heading: "Press & Reviews", detail: "Deliver 40 review units and tasting kits to lifestyle & coffee editors." },
            { phase: "Week 3", heading: "VIP Pre-Order", detail: "Open 72-hour early access to 28,000 existing newsletter subscribers." },
            { phase: "Week 4", heading: "Retail Rollout", detail: "Go live on direct storefront and 180 partner retail end-caps." },
            { phase: "Weeks 5–6", heading: "In-Store Demos", detail: "Run weekend tastings across the top 25 metro markets." },
          ],
          "Integral Teal · Product Launch Proposal",
          "Verify display-stand delivery dates with retail partners ahead of Week 4."
        ),
        kpiSlide(
          "bp4",
          THEMES.integral,
          "FINANCIAL & LAUNCH GOALS",
          "First-90-Day Success Targets",
          [
            { value: "4,500", label: "Units Sold", detail: "2,800 direct · 1,700 retail" },
            { value: "$855K", label: "Gross Revenue", detail: "$190 MSRP · 58% gross margin" },
            { value: "4.7 / 5", label: "Customer Rating", detail: "Target across 250+ reviews" },
          ],
          [
            "Customer support playbook and replacement seal kits stocked in both warehouses by Week 2.",
            "Weekly Tuesday launch review tracks inventory sell-through and channel conversion rates.",
          ],
          "Integral Teal · Product Launch Proposal",
          "Confirm regional inventory allocation before concluding."
        ),
      ],
    },
  },

  /* ---------- 5 SLIDES: CLIENT CASE STUDY (BERLIN AMBER) ---------- */
  {
    id: "slide-five-casestudy",
    name: "Client Case Study",
    category: "Marketing",
    themeLabel: "Berlin Amber",
    description: "5-slide Berlin warm amber deck: Cover, Challenge, 3-Step Solution, Results KPIs, and Testimonial.",
    data: {
      theme: "ivory-studio",
      slides: [
        coverSlide(
          "cs1",
          THEMES.berlin,
          "CLIENT SUCCESS STORY · LOGISTICS",
          "Meridian Freight: Cutting Dispatch Delays by 48%",
          "Standardizing daily route planning across 14 regional distribution hubs",
          "Alder Operations Consulting · Case Study",
          "Introduce Meridian Freight's fleet size (600 trucks, 14 regional hubs) and seasonal spikes.",
          false
        ),
        bulletsWithCalloutSlide(
          "cs2",
          THEMES.berlin,
          "01 · THE CHALLENGE",
          "Manual Dispatch Couldn't Scale With Volume",
          [
            "Regional hub managers built daily truck manifests manually every morning at 5:00 AM.",
            "Weather events and late pallet changes caused cascading afternoon delivery delays.",
            "Empty return trips accounted for 27% of annual fleet fuel expenditure.",
            "Support teams fielded 900+ weekly status calls because customers lacked live ETAs.",
          ],
          {
            label: "Baseline Metric",
            headline: "19.4% Late Rate",
            body: "Peak-season delivery misses put three flagship grocery retail renewals at risk.",
          },
          "Berlin Amber · Client Case Study",
          "Connect the operational bottleneck directly to customer contract risk."
        ),
        threePillarSlide(
          "cs3",
          THEMES.berlin,
          "02 · IMPLEMENTATION",
          "Three-Phase Operational Rollout",
          [
            {
              tag: "Phase 1 · Weeks 1–3",
              heading: "Territory Audit",
              body: "Analyzed 18 months of route logs to rebalance delivery zones and remove overlapping hub coverage.",
            },
            {
              tag: "Phase 2 · Weeks 4–8",
              heading: "Live Dispatch Board",
              body: "Replaced paper manifests with dynamic load-balancing templates and automated driver check-ins.",
            },
            {
              tag: "Phase 3 · Weeks 9–12",
              heading: "Team Enablement",
              body: "Trained 42 hub dispatchers on exception playbooks and proactive customer ETA updates.",
            },
          ],
          "Berlin Amber · Client Case Study",
          "Emphasize how hands-on dispatcher training sustained the process improvements."
        ),
        kpiSlide(
          "cs4",
          THEMES.berlin,
          "03 · VERIFIED RESULTS",
          "Six-Month Business Impact",
          [
            { value: "-48%", label: "Late Deliveries", detail: "Reduced from 19.4% to 10.1%" },
            { value: "$1.2M", label: "Annual Fuel Saved", detail: "Empty backhaul miles down 31%" },
            { value: "96.2%", label: "Contract Renewal", detail: "All 3 key retail accounts retained" },
          ],
          [
            "Inbound shipment-status calls dropped 62% within 60 days of turning on live ETA alerts.",
            "Full consulting & rollout payback achieved in 5.5 months across all 14 hubs.",
          ],
          "Berlin Amber · Client Case Study",
          "Tie every verified metric directly back to the baseline challenges from slide 2."
        ),
        closingSlide(
          "cs5",
          THEMES.berlin,
          "CLIENT TESTIMONIAL",
          "“Our dispatchers wrap up morning routing 90 minutes earlier—and our drivers get home on time.”",
          "— Carlos Mendez, VP of Regional Operations, Meridian Freight",
          "Schedule an Operations Assessment  ·  hello@alderconsulting.example.com",
          "Pause on the quote, then open for questions from prospective clients."
        ),
      ],
    },
  },

  /* ---------- 6 SLIDES: TEAM TRAINING & WORKSHOP (ATLAS SLATE) ---------- */
  {
    id: "slide-six-workshop",
    name: "Team Training & Workshop",
    category: "Education",
    themeLabel: "Atlas Slate",
    description: "6-slide Atlas slate training deck: Cover, Agenda, Core Rules, Example, Lab Activity, and Checklist.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "wk1",
          THEMES.atlas,
          "INTERACTIVE WORKSHOP · 90 MINUTES",
          "Clear Business Writing & Decision Memos",
          "Practical frameworks for turning long updates into crisp 1-page decisions",
          "Facilitator: Dr. Hannah Park · Learning & Development",
          "Welcome the group and confirm everyone brought a real memo or update draft.",
          true
        ),
        timelineSlide(
          "wk2",
          THEMES.atlas,
          "SESSION AGENDA",
          "Today's 90-Minute Roadmap",
          [
            { phase: "00–15 Min", heading: "Why Clarity Wins", detail: "Spotting the common habits that bury key decisions in long reports." },
            { phase: "15–35 Min", heading: "3-Part Blueprint", detail: "Lead with the conclusion, quantify tradeoffs, assign clear owners." },
            { phase: "35–65 Min", heading: "Live Rewrite Lab", detail: "Tighten a real 2-page update into a sharp 1-page decision brief." },
            { phase: "65–90 Min", heading: "Peer Review & Q&A", detail: "Compare before/after drafts and walk away with a quick checklist." },
          ],
          "Atlas Slate · Team Training Workshop",
          "Mention there will be a 5-minute break right before the hands-on lab."
        ),
        threePillarSlide(
          "wk3",
          THEMES.atlas,
          "CORE PRINCIPLES",
          "Three Rules of Executive-Ready Writing",
          [
            {
              tag: "Principle 01",
              heading: "Lead With the Answer",
              body: "Place your recommendation and exact decision needed in the opening 3 lines—never save the conclusion for the last page.",
            },
            {
              tag: "Principle 02",
              heading: "Replace Adjectives With Numbers",
              body: "Swap vague words like 'significant' or 'soon' for concrete figures: budget impact, timeline, and risk level.",
            },
            {
              tag: "Principle 03",
              heading: "Name One Owner Per Action",
              body: "Close every document with a compact table listing each next step, one responsible owner, and a firm due date.",
            },
          ],
          "Atlas Slate · Team Training Workshop",
          "Poll the room on which of these three habits takes the most discipline."
        ),
        twoColumnSlide(
          "wk4",
          THEMES.atlas,
          "WORKED EXAMPLE",
          "Before & After: Rewriting a Status Update",
          {
            heading: "Before (Vague & Buried)",
            bullets: [
              "“Over the past month our team spoke with several suppliers and held productive internal discussions...”",
              "Total budget cost isn't mentioned until page two.",
              "Ends with: “Please share your thoughts when you get a chance.”",
            ],
          },
          {
            heading: "After (Clear & Decision-Ready)",
            bullets: [
              "“Recommendation: Approve Supplier B ($48K/yr) by Friday to hold the March launch date.”",
              "Compact 3-row table compares annual cost, uptime SLA, and migration effort.",
              "Ends with: “Decision owner: VP Finance · Approval needed by Feb 12.”",
            ],
          },
          "Atlas Slate · Team Training Workshop",
          "Point out that the improved version uses half the words while conveying double the facts."
        ),
        bulletsWithCalloutSlide(
          "wk5",
          THEMES.atlas,
          "GROUP EXERCISE",
          "Paired Rewrite Lab (25 Minutes)",
          [
            "Pair up with a colleague from another team so they read your document with fresh eyes.",
            "Spend 10 minutes writing a 2-sentence headline that states the recommendation up front.",
            "Convert at least one dense paragraph into a 3-bullet summary or structured table.",
            "Swap drafts for 5 minutes: can your partner identify the exact ask in under 15 seconds?",
          ],
          {
            label: "Lab Goal",
            headline: "-30% Length",
            body: "Cut unnecessary filler by at least 30% without removing a single critical number or risk.",
          },
          "Atlas Slate · Team Training Workshop",
          "Circulate around the room during the lab to coach pairs on tightening opening sentences."
        ),
        closingSlide(
          "wk6",
          THEMES.atlas,
          "KEY TAKEAWAYS",
          "60-Second Pre-Send Review Checklist",
          "1. Is the recommendation in paragraph one?  ·  2. Are tradeoffs quantified?  ·  3. Does every action have an owner and date?",
          "Workshop Handouts: intranet.example.com/writing-guide  ·  Contact: training@example.com",
          "Invite two participants to share one edit they plan to apply this week."
        ),
      ],
    },
  },

  /* ---------- 7 SLIDES: CREATIVE PORTFOLIO SHOWCASE (GALLERY CHARCOAL) ---------- */
  {
    id: "slide-seven-portfolio",
    name: "Creative Portfolio Showcase",
    category: "Design",
    themeLabel: "Gallery Charcoal",
    description: "7-slide dark Gallery presentation with studio bio, section break, 3 case studies, and contact.",
    data: {
      theme: "editorial-dark",
      slides: [
        coverSlide(
          "pf1",
          THEMES.gallery,
          "SELECTED WORKS · 2024 – 2027",
          "Atelier Kova — Brand & Product Design",
          "Visual identity systems, packaging craft, and digital product architecture",
          "Sora Takahashi & Partners · Zurich & Portland",
          "Set a composed, unhurried pace for the creative portfolio review.",
          false
        ),
        twoColumnSlide(
          "pf2",
          THEMES.gallery,
          "ABOUT THE STUDIO",
          "Philosophy & Core Disciplines",
          {
            heading: "Our Approach",
            bullets: [
              "Restraint and clear hierarchy outlast short-lived visual trends.",
              "Every project begins with customer research, disciplined grids, and authentic materials.",
              "Senior designers partner directly with founders from initial sketch through production.",
            ],
          },
          {
            heading: "Capabilities",
            bullets: [
              "Brand Identity, Typography Guidelines & Art Direction",
              "Web & Mobile Product Architecture and Component Systems",
              "Packaging, Print Monographs & Exhibition Wayfinding",
            ],
          },
          "Gallery Charcoal · Atelier Kova Portfolio",
          "Introduce the studio team size (8 designers) and typical engagement length."
        ),
        sectionSlide(
          "pf3",
          THEMES.gallery,
          "FEATURED PROJECTS",
          "Selected Case Studies",
          "Retail packaging, architectural publishing, and smart home hardware",
          "Transition smoothly into the three highlighted client projects."
        ),
        bulletsWithCalloutSlide(
          "pf4",
          THEMES.gallery,
          "01 · BRAND & PACKAGING",
          "Kanso Tea House & Roastery",
          [
            "Built a modular tin packaging system across 18 single-origin loose-leaf teas on uncoated matte stock.",
            "Created a custom wordmark and bilingual tasting notes grid for Kyoto and Seattle cafes.",
            "Extended the visual system across menus, ceramic vessels, and subscription gift boxes.",
          ],
          {
            label: "Commercial Result",
            headline: "+64% Wholesale",
            body: "Retail stockists grew from 12 to 47 specialty grocers within two quarters of relaunch.",
          },
          "Gallery Charcoal · Case Study 01",
          "Note how color-coded bands made 18 SKUs instantly scannable on retail shelves."
        ),
        bulletsWithCalloutSlide(
          "pf5",
          THEMES.gallery,
          "02 · DIGITAL ARCHIVE",
          "Monolith Architectural Library",
          [
            "Redesigned search and reading tools for a catalog of 45,000 historic blueprints and building plans.",
            "Crafted a calm dark-room viewer with crisp deep zoom and structured citation export.",
            "Unified typography and contrast tokens to meet WCAG AAA legibility guidelines.",
          ],
          {
            label: "Engagement Impact",
            headline: "2.4× Session Time",
            body: "Average researcher sessions grew from 6 to 14.5 minutes with 41% more saved boards.",
          },
          "Gallery Charcoal · Case Study 02",
          "Highlight the blend of archival rigor and fast modern search."
        ),
        bulletsWithCalloutSlide(
          "pf6",
          THEMES.gallery,
          "03 · HARDWARE & INTERFACE",
          "Solara Home Energy Monitor",
          [
            "Designed the physical faceplate markings, quick-start unboxing cards, and companion app screens.",
            "Translated technical kilowatt-hour rate charts into clear daily dollar savings summaries.",
            "Trimmed the printed manual by 55% with clean illustrated setup steps.",
          ],
          {
            label: "Support Impact",
            headline: "-38% Setup Calls",
            body: "Self-installation completion reached 91% in the first 30 days post-launch.",
          },
          "Gallery Charcoal · Case Study 03",
          "Emphasize how clear visual communication lowers customer support cost."
        ),
        closingSlide(
          "pf7",
          THEMES.gallery,
          "NEW ENGAGEMENTS",
          "Booking Select Projects for Q2 & Q3",
          "Brand Sprints (4 weeks)  ·  Product Design Systems (8 weeks)  ·  Ongoing Design Advisory",
          "studio@atelierkova.example.com  ·  atelierkova.example.com  ·  +1 (503) 555-0194",
          "Open the floor for questions on timing, deliverables, and collaboration."
        ),
      ],
    },
  },

  /* ---------- 8 SLIDES: QUARTERLY BUSINESS REVIEW (ION CRIMSON) ---------- */
  {
    id: "slide-eight-qbr",
    name: "Quarterly Business Review",
    category: "Executive",
    themeLabel: "Ion Crimson",
    description: "8-slide executive QBR: KPIs, Revenue Mix, Teams, Retrospective, Q1 Section, Roadmap & Budget.",
    data: {
      theme: "crimson-classic",
      slides: [
        coverSlide(
          "qbr1",
          THEMES.ion,
          "QUARTERLY EXECUTIVE REVIEW · Q4 2026",
          "Quarterly Business Review & Q1 Plan",
          "Financial performance, departmental health, lessons learned, and Q1 priorities",
          "Leadership Committee · Northstar Commerce Group",
          "Allocate 15 minutes to Q4 results and 15 minutes to locking in Q1 commitments.",
          false
        ),
        kpiSlide(
          "qbr2",
          THEMES.ion,
          "EXECUTIVE SUMMARY",
          "Q4 Headline Financial Results",
          [
            { value: "$6.84M", label: "Quarterly Revenue", detail: "+18.6% YoY · 104% of plan" },
            { value: "71.4%", label: "Gross Margin", detail: "+2.1 pts above Q3 baseline" },
            { value: "112%", label: "Net Retention", detail: "Strong mid-market expansion" },
          ],
          [
            "Beat revenue forecast by $260K driven by multi-year enterprise renewals and holiday volume.",
            "Disciplined operating spend (3.4% under budget) lifted EBITDA margin to 14.2%.",
          ],
          "Ion Crimson · Q4 Business Review",
          "Highlight beating both top-line growth and margin targets in the same quarter."
        ),
        twoColumnSlide(
          "qbr3",
          THEMES.ion,
          "COMMERCIAL PERFORMANCE",
          "Revenue Drivers & Retention Health",
          {
            heading: "Key Growth Drivers",
            bullets: [
              "Enterprise tier grew 29% YoY with 11 new multi-year agreements closed.",
              "Self-serve plan upgrades added $640K in net-new annual recurring revenue.",
              "European accounts reached 24% of total revenue (up from 17% last year).",
            ],
          },
          {
            heading: "Retention & Renewal Watch",
            bullets: [
              "Overall gross logo retention held firm at 94.1% across all segments.",
              "Seasonal SMB retail accounts saw a 0.8-point churn uptick in November.",
              "Proactive 60-day renewal outreach saved 14 at-risk accounts in December.",
            ],
          },
          "Ion Crimson · Q4 Business Review",
          "Note the SMB seasonal churn trend and connect it to our Q1 retention plan."
        ),
        threePillarSlide(
          "qbr4",
          THEMES.ion,
          "DEPARTMENT SCORECARD",
          "Operational Highlights by Function",
          [
            {
              tag: "Engineering",
              heading: "Platform Reliability",
              body: "• 99.97% uptime through peak holiday traffic.\n\n• Cut checkout API latency from 410ms to 165ms.\n\n• Delivered automated multi-currency tax exports.",
            },
            {
              tag: "Sales & Marketing",
              heading: "Efficient Pipeline",
              body: "• Improved CAC payback from 14 to 11.5 months.\n\n• Partner referrals drove 28% of qualified enterprise demos.",
            },
            {
              tag: "Customer Success",
              heading: "Service Excellence",
              body: "• Global first-response SLA averaged 22 minutes.\n\n• CSAT reached 4.82 / 5.0 across 3,400 resolved tickets.",
            },
          ],
          "Ion Crimson · Q4 Business Review",
          "Invite each department lead to share one standout win from their team."
        ),
        twoColumnSlide(
          "qbr5",
          THEMES.ion,
          "QUARTERLY RETROSPECTIVE",
          "What Worked vs. Areas to Improve",
          {
            heading: "Keep Doing",
            bullets: [
              "Joint sales + engineering technical scoping lifted enterprise close rate to 34%.",
              "Dedicated onboarding leads shortened enterprise go-live time to 19 days.",
              "Bi-weekly pricing experiments increased annual plan selection by 11%.",
            ],
          },
          {
            heading: "Correct in Q1",
            bullets: [
              "Bulk reporting exports slowed down for accounts exceeding 100K monthly orders.",
              "Two senior backend hires slipped 5 weeks—expanding recruiting channels now.",
              "Standardize pre-launch documentation checklists across product squads.",
            ],
          },
          "Ion Crimson · Q4 Business Review",
          "Be transparent about the two misses and confirm active owners for Q1."
        ),
        sectionSlide(
          "qbr6",
          THEMES.ion,
          "NEXT QUARTER · Q1 2027",
          "Q1 Priorities & Execution Plan",
          "Focused roadmap, clear ownership, and disciplined resource allocation",
          "Shift the room from reviewing Q4 to signing off on Q1 execution."
        ),
        timelineSlide(
          "qbr7",
          THEMES.ion,
          "Q1 ROADMAP",
          "Monthly Delivery Milestones",
          [
            { phase: "January", heading: "Scale & Hire", detail: "Close 2 backend engineering hires and release streaming bulk-export engine." },
            { phase: "February", heading: "SMB Retention", detail: "Launch 45-day account health alerts and annual-billing upgrade offers." },
            { phase: "March", heading: "EU Localization", detail: "Launch localized VAT billing and Frankfurt/London support coverage." },
            { phase: "Q1 Exit", heading: "Target Goals", detail: "$7.35M revenue · 95% gross retention · 15% EBITDA margin." },
          ],
          "Ion Crimson · Q1 Strategy Plan",
          "Highlight dependencies between January platform work and March European rollout."
        ),
        bulletsWithCalloutSlide(
          "qbr8",
          THEMES.ion,
          "BUDGET & DECISIONS",
          "Q1 Operating Allocation & Approvals",
          [
            "Product & Engineering: 44% of OpEx (covers 2 senior hires and EU compliance).",
            "Sales & Marketing: 36% of OpEx (rebalancing $80K from paid search into partner co-marketing).",
            "Customer Success & G&A: 20% of OpEx (adds 1 bilingual European support lead).",
            "Maintain a $1.5M minimum operating cash buffer through Q2.",
          ],
          {
            label: "Approvals Requested",
            headline: "2 Sign-Offs",
            body: "1. Approve 3 Q1 headcount requisitions.\n2. Approve $80K marketing channel reallocation.",
          },
          "Ion Crimson · Q1 Strategy Plan",
          "Record approvals and circulate the exported PDF minutes after the session."
        ),
      ],
    },
  },

  /* ---------- 9 SLIDES: CLASSROOM & RESEARCH LECTURE (CIRCUIT INDIGO) ---------- */
  {
    id: "slide-nine-lecture",
    name: "Academic & Research Lecture",
    category: "Education",
    themeLabel: "Circuit Indigo",
    description: "9-slide Circuit indigo lecture deck: Objectives, Theory, Research Design, Findings, Policy & References.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "lec1",
          THEMES.circuit,
          "ECON 412 · SEMINAR LECTURE 07",
          "Urban Transit Access & Local Labor Mobility",
          "Empirical evidence from light-rail expansions across twelve metropolitan regions",
          "Prof. Claire Bennett · Department of Urban Economics · Spring 2027",
          "Remind students that Problem Set 3 applies today's difference-in-differences method.",
          false
        ),
        bulletsWithCalloutSlide(
          "lec2",
          THEMES.circuit,
          "LECTURE ROADMAP",
          "Today's Learning Objectives",
          [
            "Explain how commuting-time elasticity influences job matching across income brackets.",
            "Contrast staggered difference-in-differences models against matched corridor controls.",
            "Interpret empirical impacts on employment rates, earnings, and station-area rents.",
            "Evaluate policy synergies between transit capital investment and housing supply.",
          ],
          {
            label: "Assigned Reading",
            headline: "Chapters 4 & 5",
            body: "Review the 2024 metropolitan rail panel appendix before Thursday's discussion section.",
          },
          "Circuit Indigo · ECON 412",
          "Outline the arc from urban economic theory to empirical evidence and policy."
        ),
        twoColumnSlide(
          "lec3",
          THEMES.circuit,
          "THEORETICAL FRAMEWORK",
          "Spatial Mismatch & Commute Friction",
          {
            heading: "Classic Monocentric Model",
            bullets: [
              "Households balance lower housing prices in outer rings against higher daily travel time.",
              "Weak transit connections isolate lower-income neighborhoods from expanding job centers.",
              "Fixed vehicle ownership costs disproportionately burden entry-level workers.",
            ],
          },
          {
            heading: "Transit Infrastructure Shocks",
            bullets: [
              "New rail stations produce sharp, measurable drops in door-to-door travel time.",
              "Wider 45-minute job accessibility expands employer competition per worker.",
              "Land values capitalize access gains—making housing zoning reform critical.",
            ],
          },
          "Circuit Indigo · ECON 412",
          "Link back to last week's Alonso-Muth-Mills bid-rent curve derivation."
        ),
        bulletsWithCalloutSlide(
          "lec4",
          THEMES.circuit,
          "RESEARCH QUESTIONS",
          "Hypotheses & Identification Strategy",
          [
            "Q1: Does a 15-minute cut in peak commute time raise employment within 1 km of new stations?",
            "Q2: Which worker cohorts capture the largest earnings gains over 5 years?",
            "Q3: How much of the wage gain is absorbed by higher residential rents?",
            "Hypothesis: Net worker welfare gains are largest where multifamily housing is permitted near stops.",
          ],
          {
            label: "Control Strategy",
            headline: "12 Metro Areas",
            body: "Comparing opened corridors to planned-but-delayed lines mitigates placement bias.",
          },
          "Circuit Indigo · ECON 412",
          "Ask students why naive comparisons against city-wide averages would overstate effects."
        ),
        threePillarSlide(
          "lec5",
          THEMES.circuit,
          "DATA & METHODOLOGY",
          "Panel Construction & Econometric Model",
          [
            {
              tag: "Data Sources",
              heading: "Linked Panel",
              body: "Census tract employment counts (2010–2024), GTFS schedules, and parcel rent indices across 1,840 tracts.",
            },
            {
              tag: "Treatment Window",
              heading: "74 New Stations",
              body: "612 census tracts within 1,000 meters of stations delivering >20% peak travel-time reduction.",
            },
            {
              tag: "Estimator",
              heading: "Event-Study DiD",
              body: "Staggered difference-in-differences with tract and city-year fixed effects confirming flat pre-trends.",
            },
          ],
          "Circuit Indigo · ECON 412",
          "Stress inspecting 4-year pre-trends before interpreting post-opening coefficients."
        ),
        kpiSlide(
          "lec6",
          THEMES.circuit,
          "EMPIRICAL ESTIMATES",
          "Five-Year Post-Opening Effects",
          [
            { value: "+4.6%", label: "Employment Rate", detail: "Strongest in healthcare & retail" },
            { value: "+3.2%", label: "Real Earnings", detail: "Driven by higher-wage job matches" },
            { value: "+6.8%", label: "Station Rents", detail: "Only +2.4% where upzoning passed" },
          ],
          [
            "Pre-opening years show zero statistically significant divergence between treated and control lines.",
            "Cities pairing new stations with multifamily zoning experienced 65% smaller rent spikes.",
          ],
          "Circuit Indigo · ECON 412",
          "Highlight how zoning moderates housing rent pass-through."
        ),
        twoColumnSlide(
          "lec7",
          THEMES.circuit,
          "POLICY IMPLICATIONS",
          "Maximizing Public Return on Transit",
          {
            heading: "High-Impact Designs",
            bullets: [
              "Corridors linking dense residential areas directly to major hospitals and universities.",
              "Reliable 10-minute feeder bus headways extending station reach beyond walking distance.",
              "Station-area zoning permitting 4-to-6 story residential infill.",
            ],
          },
          {
            heading: "Common Policy Pitfalls",
            bullets: [
              "Adding rapid transit without housing capacity risks displacing lower-income renters.",
              "Stations surrounded by surface parking lots generate half the employment gains of walkable hubs.",
              "Service reliability matters more than peak speed for shift workers.",
            ],
          },
          "Circuit Indigo · ECON 412",
          "Open a brief 3-minute seminar discussion on local transit examples."
        ),
        bulletsWithCalloutSlide(
          "lec8",
          THEMES.circuit,
          "CRITICAL EVALUATION",
          "Limitations & Open Questions",
          [
            "Post-2020 hybrid work altered downtown peak commuting relative to 2010–2019 cohorts.",
            "Tract-level averages mask household-level shifts such as second-earner entry.",
            "Commercial employer relocation may unfold across an 8-to-12-year horizon.",
            "Next research frontier: linking anonymized origin-destination flows for off-peak shifts.",
          ],
          {
            label: "Term Paper Idea",
            headline: "BRT vs. Rail",
            body: "Can dedicated-lane Bus Rapid Transit achieve 70% of these gains at 15% of capital cost?",
          },
          "Circuit Indigo · ECON 412",
          "Point out that limitations often make the sharpest seminar paper topics."
        ),
        closingSlide(
          "lec9",
          THEMES.circuit,
          "SUMMARY & REFERENCES",
          "Key Takeaways & Further Reading",
          "Faster transit measurably expands employment and earnings—especially when paired with added housing supply.",
          "References: Glaeser (2022) · Baum-Snow & Kahn (2023) · Office Hours: Thu 2–4 PM, Hall 308",
          "Take final questions before wrapping up class."
        ),
      ],
    },
  },

  /* ---------- 10 SLIDES: BUSINESS PLAN & INVESTOR DECK (MADISON NAVY) ---------- */
  {
    id: "slide-ten-pitch",
    name: "Business Plan & Investor Deck",
    category: "Startup",
    themeLabel: "Madison Navy",
    description: "10-slide Madison navy executive pitch: Problem, Solution, Market, Product, Model, Traction, GTM, Moat & Ask.",
    data: {
      theme: "porcelain-minimal",
      slides: [
        coverSlide(
          "sp1",
          THEMES.madison,
          "INVESTOR PRESENTATION · SERIES A",
          "Solara Grid — Modular Commercial Storage",
          "Cutting peak electricity demand charges by 38% for factories and cold-storage facilities",
          "David Morales, CEO & Co-Founder  ·  solaragrid.example.com  ·  Spring 2027",
          "State clearly what Solara builds, who buys it, and the verified monthly utility savings.",
          false
        ),
        bulletsWithCalloutSlide(
          "sp2",
          THEMES.madison,
          "01 · THE PROBLEM",
          "Peak Demand Charges Consume 40% of Power Bills",
          [
            "Mid-size factories and cold-storage warehouses pay steep monthly utility penalties for brief 15-minute load spikes.",
            "Unplanned grid outages cost perishable logistics operators $18K–$65K per event in lost inventory.",
            "Legacy battery integrators require 14-month bespoke engineering and $1M+ upfront budgets.",
            "92% of commercial facilities under 50,000 sq ft remain completely unserved.",
          ],
          {
            label: "Market Pain",
            headline: "$14B / Year",
            body: "Peak demand surcharges paid annually by mid-market light industrial sites across US & EU.",
          },
          "Madison Navy · Solara Grid Investor Deck",
          "Explain how a single 15-minute compressor spike sets an entire month's utility demand charge."
        ),
        twoColumnSlide(
          "sp3",
          THEMES.madison,
          "02 · THE SOLUTION",
          "Drop-In Modular Cabinets + Automated Tariff Control",
          {
            heading: "Standardized Hardware",
            bullets: [
              "Pre-certified 250 kWh LFP battery cabinets installed on a standard concrete pad in 3 days.",
              "Zero utility transformer upgrades needed for 85% of customer sites.",
              "Automatic millisecond failover keeps refrigeration running through blackouts.",
            ],
          },
          {
            heading: "Intelligent Dispatch Software",
            bullets: [
              "Charges during low overnight tariffs and discharges automatically across peak load windows.",
              "Enrolls facilities in utility demand-response programs for additional annual payouts.",
              "Generates verified line-by-line monthly savings reports for finance teams.",
            ],
          },
          "Madison Navy · Solara Grid Investor Deck",
          "Show how standard hardware + tariff software unlocks mid-market payback."
        ),
        kpiSlide(
          "sp4",
          THEMES.madison,
          "03 · MARKET SIZE",
          "A Rapidly Expanding Commercial Electrification Market",
          [
            { value: "$42B", label: "Global TAM", detail: "Commercial behind-the-meter storage" },
            { value: "$9.4B", label: "Serviceable SAM", detail: "310,000 mid-size facilities (US & EU)" },
            { value: "$480M", label: "5-Year SOM", detail: "16,000 deployed cabinets (~5% share)" },
          ],
          [
            "Commercial peak demand tariffs increased 31% between 2022 and 2026 across major industrial grids.",
            "30% clean-storage investment credits shorten customer payback from 4.5 years to 2.4 years.",
          ],
          "Madison Navy · Solara Grid Investor Deck",
          "Walk bottom-up from the 310,000 target sites so investors see grounded market math."
        ),
        threePillarSlide(
          "sp5",
          THEMES.madison,
          "04 · HOW IT WORKS",
          "From Utility Audit to Verified Savings in 3 Weeks",
          [
            {
              tag: "Week 1 · Audit",
              heading: "Tariff Simulation",
              body: "Analyze 12 months of interval meter data to produce an exact kW-shaving model and guaranteed savings quote.",
            },
            {
              tag: "Week 2 · Install",
              heading: "3-Day Drop-In",
              body: "Certified local electrical contractors mount the modular cabinet and tie into existing 480V switchgear.",
            },
            {
              tag: "Week 3+ · Operate",
              heading: "Autonomous Control",
              body: "System shaves daily peaks, earns grid-event revenue, and delivers verified monthly savings statements.",
            },
          ],
          "Madison Navy · Solara Grid Investor Deck",
          "Contrast 3-week deployment speed against the 14-month industry average."
        ),
        twoColumnSlide(
          "sp6",
          THEMES.madison,
          "05 · BUSINESS MODEL",
          "Hardware Margin Paired With High-Margin Recurring SaaS",
          {
            heading: "Revenue Streams",
            bullets: [
              "Cabinet Sale / Equipment Lease: $145K per 250 kWh unit (32% hardware margin).",
              "Annual Dispatch & Telemetry SaaS: $14,400/yr per site (84% software margin).",
              "Grid Services Revenue Share: 20% of utility demand-response payouts (~$6K/yr per site).",
            ],
          },
          {
            heading: "Unit Economics",
            bullets: [
              "5-Year Blended Contract Value: $247,000 per facility.",
              "Customer Payback Period: 2.4 years after clean-energy incentives.",
              "CAC Payback: 9 months via regional electrical contractor partners.",
            ],
          },
          "Madison Navy · Solara Grid Investor Deck",
          "Point out that recurring software + grid share compounds steadily with fleet size."
        ),
        kpiSlide(
          "sp7",
          THEMES.madison,
          "06 · TRACTION",
          "Verified Bill Reductions Across 28 Live Facilities",
          [
            { value: "$3.9M", label: "Booked Revenue", detail: "3.4× YoY growth · 28 live sites" },
            { value: "38%", label: "Avg. Peak Savings", detail: "$5,100/mo verified bill drop" },
            { value: "$11.2M", label: "Signed Backlog", detail: "74 cabinets slated for 2027" },
          ],
          [
            "Zero hardware churn and 100% software renewal across our first two customer cohorts.",
            "Three multi-site cold-chain distributors expanded from 1 pilot site to 12+ warehouses.",
          ],
          "Madison Navy · Solara Grid Investor Deck",
          "Emphasize multi-site expansions as proof that savings show up on real utility invoices."
        ),
        timelineSlide(
          "sp8",
          THEMES.madison,
          "07 · GO-TO-MARKET",
          "Capital-Efficient Channel Scaling",
          [
            { phase: "Channel 1", heading: "Electrical EPCs", detail: "18 regional commercial contractors earn 12% install margin—no heavy internal field crew." },
            { phase: "Channel 2", heading: "Cold-Chain Direct", detail: "Targeted outreach to top 200 regional food distributors with high refrigeration spikes." },
            { phase: "Channel 3", heading: "Zero-CapEx Lease", detail: "Equipment financing partner lets facilities stay cash-flow positive from Month 1." },
            { phase: "Channel 4", heading: "Utility Listings", detail: "Pre-approved vendor status across California, Texas, New York, and Germany." },
          ],
          "Madison Navy · Solara Grid Investor Deck",
          "Explain how zero-CapEx lease financing removes budget friction for mid-market CFOs."
        ),
        twoColumnSlide(
          "sp9",
          THEMES.madison,
          "08 · COMPETITIVE ADVANTAGE",
          "Why Solara Wins the Mid-Market Segment",
          {
            heading: "Legacy Utility Integrators",
            bullets: [
              "Built for multi-megawatt utility substations—ignore sub-500 kWh commercial buildings.",
              "12–18 month custom engineering cycles with heavy consulting overhead.",
              "Static dashboards that fail to reconcile actual monthly utility bill savings.",
            ],
          },
          {
            heading: "Solara's Moat",
            bullets: [
              "UL-9540 pre-certified cabinet cuts permitting and installation time by 80%.",
              "Structured database of 2,400+ commercial utility tariffs automates instant ROI modeling.",
              "Growing network of trained local electrical contractors creates strong regional stickiness.",
            ],
          },
          "Madison Navy · Solara Grid Investor Deck",
          "Keep competitive positioning crisp and grounded in speed and segment focus."
        ),
        bulletsWithCalloutSlide(
          "sp10",
          THEMES.madison,
          "09 · LEADERSHIP & THE ASK",
          "Raising $8.0M Series A to Scale to 250 Sites",
          [
            "David Morales (CEO) — Former VP Operations at SunPeak Commercial (400 MW deployed).",
            "Dr. Priya Nair (CTO) — 11 years in battery management & power electronics; PhD EE.",
            "Marcus Weber (VP Sales) — Built $60M industrial contractor channel across North America.",
            "Allocation: 45% Supply Chain & Inventory · 35% GTM & Partners · 20% Control Software.",
          ],
          {
            label: "Series A Target",
            headline: "$8.0M Round",
            body: "18-month runway to $16M ARR, 250 active commercial sites, and cash-flow breakeven.\n\ndavid@solaragrid.example.com",
          },
          "Madison Navy · Solara Grid Investor Deck",
          "Close crisply with the funding milestones and open the floor for investor Q&A."
        ),
      ],
    },
  },

  /* ---------- 10 SLIDES: ANNUAL COMPANY ALL-HANDS (WISP PLUM) ---------- */
  {
    id: "slide-ten-keynote",
    name: "Annual Company All-Hands",
    category: "Keynote",
    themeLabel: "Wisp Plum",
    description: "10-slide Wisp plum annual deck: Year in Numbers, Milestones, Impact, Culture, 3 Pillars & Q&A.",
    data: {
      theme: "ivory-studio",
      slides: [
        coverSlide(
          "kn1",
          THEMES.wisp,
          "ANNUAL ALL-HANDS KEYNOTE · 2027",
          "Building With Care, Craft & Scale",
          "Celebrating our 2026 milestones and aligning on our three priorities for 2027",
          "Executive Leadership · Civic Health & Wellness Group",
          "Thank everyone attending in person and remotely, and open with genuine energy.",
          false
        ),
        kpiSlide(
          "kn2",
          THEMES.wisp,
          "2026 IN NUMBERS",
          "A Landmark Year Across Every Measure",
          [
            { value: "410K", label: "Patients Served", detail: "+52% year-over-year reach" },
            { value: "38", label: "Partner Clinics", detail: "14 new neighborhood locations" },
            { value: "4.9 / 5", label: "Patient Trust", detail: "Highest satisfaction on record" },
          ],
          [
            "Cut average check-in wait time from 18 minutes to 4 minutes across all 38 clinics.",
            "Welcomed 84 new clinicians, care coordinators, and operations specialists to the team.",
          ],
          "Wisp Plum · Annual All-Hands 2027",
          "Connect every headline number back to the people who made it happen."
        ),
        timelineSlide(
          "kn3",
          THEMES.wisp,
          "YEAR IN REVIEW",
          "Four Defining Milestones of 2026",
          [
            { phase: "Q1 2026", heading: "Unified Care Chart", detail: "Launched single shared patient timeline across primary and specialty visits." },
            { phase: "Q2 2026", heading: "Midwest Expansion", detail: "Opened 8 neighborhood clinics in Chicago, Madison, and Minneapolis." },
            { phase: "Q3 2026", heading: "Same-Day Labs", detail: "Reduced diagnostic turnaround from 5 days to under 12 hours at flagship clinics." },
            { phase: "Q4 2026", heading: "Preventive Care", detail: "Enrolled 95,000 members in proactive annual screening programs." },
          ],
          "Wisp Plum · Annual All-Hands 2027",
          "Recognize the cross-functional teams behind each quarterly launch."
        ),
        bulletsWithCalloutSlide(
          "kn4",
          THEMES.wisp,
          "COMMUNITY IMPACT",
          "Stories That Keep Us Grounded",
          [
            "Pediatric care coordinators helped 12,400 families complete routine school immunizations on time.",
            "Bilingual nurse navigation expanded to 6 languages, lifting follow-up completion by 41%.",
            "Clear upfront visit pricing eliminated surprise billing disputes across 98.7% of appointments.",
          ],
          {
            label: "Patient Feedback",
            headline: "“Felt Truly Heard”",
            body: "“For the first time, my lab results, follow-up plan, and visit cost were clear before I even left.”",
          },
          "Wisp Plum · Annual All-Hands 2027",
          "Read the patient quote aloud slowly—real stories anchor company strategy."
        ),
        twoColumnSlide(
          "kn5",
          THEMES.wisp,
          "PEOPLE & CULTURE",
          "Supporting the Team Behind the Care",
          {
            heading: "2026 Team Highlights",
            bullets: [
              "91% employee engagement score (+6 points over last year's survey).",
              "34 internal promotions across clinical leadership, operations, and product.",
              "Paid continuing-education stipends utilized by 82% of full-time staff.",
            ],
          },
          {
            heading: "2027 Culture Commitments",
            bullets: [
              "Cut after-hours administrative charting time for clinicians by another 30%.",
              "Expand mentorship circles pairing new hires with tenured leads.",
              "Hold transparent quarterly career-growth check-ins across every department.",
            ],
          },
          "Wisp Plum · Annual All-Hands 2027",
          "Emphasize that sustainable patient care depends on healthy team workloads."
        ),
        sectionSlide(
          "kn6",
          THEMES.wisp,
          "OUR 2027 VISION",
          "Three Strategic Pillars Ahead",
          "Clinical Quality · Thoughtful Growth · Simpler Operations",
          "Pivot cleanly into the three strategic pillars guiding every team's annual goals."
        ),
        bulletsWithCalloutSlide(
          "kn7",
          THEMES.wisp,
          "PILLAR 01 · CLINICAL QUALITY",
          "Raising the Bar on Preventive Outcomes",
          [
            "Expand proactive chronic-care check-ins for hypertension and diabetes cohorts.",
            "Bring same-day lab diagnostics to all 38 clinics by Q3 2027.",
            "Provide standardized post-visit care plans written in clear, everyday language.",
          ],
          {
            label: "2027 North Star",
            headline: "85% Follow-Up",
            body: "Target preventive care completion across all enrolled adult members.",
          },
          "Wisp Plum · Pillar 01",
          "Reinforce that clinical quality comes first in every expansion decision."
        ),
        bulletsWithCalloutSlide(
          "kn8",
          THEMES.wisp,
          "PILLAR 02 · THOUGHTFUL GROWTH",
          "Opening 15 New Neighborhood Clinics",
          [
            "Prioritize underserved transit-accessible neighborhoods chosen with community input.",
            "Partner with 12 regional employers to expand zero-copay primary care access.",
            "Add evening and Saturday clinic hours matched to local family schedules.",
          ],
          {
            label: "2027 Reach Goal",
            headline: "600K Patients",
            body: "Growing responsibly while keeping average check-in waits under 5 minutes.",
          },
          "Wisp Plum · Pillar 02",
          "Highlight community advisory boards guiding each new location."
        ),
        bulletsWithCalloutSlide(
          "kn9",
          THEMES.wisp,
          "PILLAR 03 · SIMPLER OPERATIONS",
          "Less Paperwork, Faster Coordination",
          [
            "Automate insurance eligibility checks 48 hours ahead of every scheduled appointment.",
            "Consolidate specialist referrals and authorization packets into a single digital queue.",
            "Give clinic directors live daily staffing and room-utilization visibility.",
          ],
          {
            label: "Time Reclaimed",
            headline: "-40% Admin Time",
            body: "Returning 6+ hours per week per care team directly back to patients.",
          },
          "Wisp Plum · Pillar 03",
          "Every administrative hour eliminated means more unhurried time with patients."
        ),
        closingSlide(
          "kn10",
          THEMES.wisp,
          "THANK YOU",
          "Let's Build an Extraordinary 2027 Together",
          "Department breakout sessions begin at 1:30 PM to map Q1 goals to our three pillars.",
          "Live Q&A Now  ·  Full Keynote Slides & Q1 OKR Workbook posted in Team Hub",
          "Thank the team warmly and open the floor for live Q&A."
        ),
      ],
    },
  },
];
