import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function generateSampleMoonPdf(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("Moon Workspace Guide");
  pdfDoc.setAuthor("Moon Digital Workspace");
  pdfDoc.setSubject("Interactive Sample PDF for MoonPDF");

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const crimson = rgb(0.722, 0.114, 0.141); // #B81D24
  const deepInk = rgb(0.11, 0.098, 0.09);
  const mutedInk = rgb(0.38, 0.35, 0.34);
  const blushBg = rgb(0.992, 0.95, 0.95);
  const borderCol = rgb(0.9, 0.87, 0.87);

  // Page 1: Cover & Overview
  const p1 = pdfDoc.addPage([612, 792]);
  p1.drawRectangle({ x: 0, y: 740, width: 612, height: 52, color: crimson });
  p1.drawText("MOON", {
    x: 48,
    y: 758,
    size: 16,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  p1.drawText("PDF EDITING & SMART DIGITAL WORKSPACE", {
    x: 112,
    y: 760,
    size: 9,
    font: fontRegular,
    color: rgb(0.98, 0.86, 0.86),
  });

  p1.drawText("Moon Sample Document", {
    x: 48,
    y: 676,
    size: 28,
    font: fontBold,
    color: deepInk,
  });
  p1.drawText("Interactive PDF Review & Annotation Packet", {
    x: 48,
    y: 648,
    size: 13,
    font: fontRegular,
    color: crimson,
  });
  p1.drawLine({
    start: { x: 48, y: 632 },
    end: { x: 564, y: 632 },
    thickness: 1,
    color: borderCol,
  });

  const introLines = [
    "Welcome to MoonPDF. This sample document is generated right in your browser so you can test",
    "every editing and review capability immediately before uploading your own PDF files.",
    "",
    "Try the following tools from the MoonPDF ribbon above:",
    "  1. Add crisp text annotations or review notes anywhere on the page.",
    "  2. Highlight key passages or apply permanent solid redaction blocks.",
    "  3. Sketch freehand markups or apply your signature directly onto a contract.",
    "  4. Stamp APPROVED, DRAFT, or CONFIDENTIAL badges onto pages.",
    "  5. Rotate, reorder, duplicate, delete, split, or merge multiple PDFs.",
    "  6. Export your edited document with every annotation and watermark flattened cleanly.",
  ];
  let y = 598;
  for (const line of introLines) {
    p1.drawText(line, { x: 48, y, size: 11, font: fontRegular, color: deepInk });
    y -= 20;
  }

  p1.drawRectangle({
    x: 48,
    y: 300,
    width: 516,
    height: 82,
    color: blushBg,
    borderColor: crimson,
    borderWidth: 1,
  });
  p1.drawText("Private Browser-Native Processing", {
    x: 64,
    y: 358,
    size: 11,
    font: fontBold,
    color: crimson,
  });
  p1.drawText(
    "Every PDF render, redaction, signature, merge, and export runs directly inside your browser.",
    { x: 64, y: 338, size: 10, font: fontRegular, color: deepInk }
  );
  p1.drawText(
    "Your documents stay on your device with fast local workspace auto-saving.",
    { x: 64, y: 322, size: 10, font: fontRegular, color: deepInk }
  );

  p1.drawText("Page 1 of 3 · Moon Sample PDF", {
    x: 48,
    y: 36,
    size: 9,
    font: fontRegular,
    color: mutedInk,
  });

  // Page 2: Workspace Suite Summary
  const p2 = pdfDoc.addPage([612, 792]);
  p2.drawRectangle({ x: 0, y: 784, width: 612, height: 8, color: crimson });
  p2.drawText("2. Smart Digital Workspace Suite", {
    x: 48,
    y: 726,
    size: 20,
    font: fontBold,
    color: deepInk,
  });

  const sections = [
    {
      title: "MoonDoc — Editorial Document Studio",
      body: "Craft formatted reports, proposals, and resumes with ribbon typography controls, tables, page setup, inline review comments, and direct export to PDF, HTML, or Markdown.",
    },
    {
      title: "MoonSlide — Visual Presentation Deck Builder",
      body: "Assemble clean decks with structured layouts, shapes, typography styling, speaker notes, full-screen live presentation mode, and instant PDF slide export.",
    },
    {
      title: "MoonSheet — Formula-Ready Spreadsheet Workspace",
      body: "Model budgets and metrics with real formula evaluation (SUM, AVERAGE, IF, MIN, MAX, SUMIF, COUNTIF), multi-tab workbooks, bar charts, and CSV import/export.",
    },
  ];

  let y2 = 674;
  for (const sec of sections) {
    p2.drawText(sec.title, { x: 48, y: y2, size: 13, font: fontBold, color: crimson });
    y2 -= 22;
    const words = sec.body.split(" ");
    let line = "";
    for (const w of words) {
      if ((line + " " + w).length > 84) {
        p2.drawText(line.trim(), { x: 48, y: y2, size: 10.5, font: fontRegular, color: deepInk });
        y2 -= 17;
        line = w;
      } else {
        line += " " + w;
      }
    }
    if (line.trim()) {
      p2.drawText(line.trim(), { x: 48, y: y2, size: 10.5, font: fontRegular, color: deepInk });
    }
    y2 -= 42;
  }

  p2.drawText("Page 2 of 3 · Moon Sample PDF", {
    x: 48,
    y: 36,
    size: 9,
    font: fontRegular,
    color: mutedInk,
  });

  // Page 3: Sign-Off / Signature Test Page
  const p3 = pdfDoc.addPage([612, 792]);
  p3.drawRectangle({ x: 0, y: 784, width: 612, height: 8, color: crimson });
  p3.drawText("3. Approval & Signature Sheet", {
    x: 48,
    y: 726,
    size: 20,
    font: fontBold,
    color: deepInk,
  });
  p3.drawText(
    "Use the Freehand Draw or Stamp tool in MoonPDF to sign, approve, or date this sample page.",
    { x: 48, y: 694, size: 11, font: fontRegular, color: mutedInk }
  );

  p3.drawRectangle({
    x: 48,
    y: 500,
    width: 516,
    height: 150,
    borderColor: borderCol,
    borderWidth: 1.2,
    color: rgb(0.995, 0.992, 0.992),
  });
  p3.drawText("Authorized Signature", { x: 68, y: 626, size: 10, font: fontBold, color: mutedInk });
  p3.drawLine({
    start: { x: 68, y: 536 },
    end: { x: 340, y: 536 },
    thickness: 1,
    color: mutedInk,
  });
  p3.drawText("Date", { x: 376, y: 626, size: 10, font: fontBold, color: mutedInk });
  p3.drawLine({
    start: { x: 376, y: 536 },
    end: { x: 540, y: 536 },
    thickness: 1,
    color: mutedInk,
  });

  p3.drawText("Page 3 of 3 · Moon Sample PDF", {
    x: 48,
    y: 36,
    size: 9,
    font: fontRegular,
    color: mutedInk,
  });

  return pdfDoc.save();
}

export async function generateBlankPdf(pageCount = 1): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    pdfDoc.addPage([612, 792]);
  }
  return pdfDoc.save();
}

export async function generateSignOffPdf(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("Approval & Sign-Off Sheet");
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const crimson = rgb(0.722, 0.114, 0.141);
  const deepInk = rgb(0.11, 0.098, 0.09);
  const mutedInk = rgb(0.38, 0.35, 0.34);
  const borderCol = rgb(0.86, 0.82, 0.82);

  const page = pdfDoc.addPage([612, 792]);
  page.drawRectangle({ x: 0, y: 782, width: 612, height: 10, color: crimson });

  page.drawText("Approval & Sign-Off Form", {
    x: 52,
    y: 724,
    size: 24,
    font: fontBold,
    color: deepInk,
  });
  page.drawText("Document Authorization Record", {
    x: 52,
    y: 698,
    size: 11,
    font: fontRegular,
    color: crimson,
  });
  page.drawLine({ start: { x: 52, y: 682 }, end: { x: 560, y: 682 }, thickness: 1, color: borderCol });

  const fields = [
    { label: "Document / Project Title", y: 636 },
    { label: "Prepared By", y: 578 },
    { label: "Department / Organization", y: 520 },
    { label: "Summary Notes", y: 462 },
  ];
  for (const f of fields) {
    page.drawText(f.label, { x: 52, y: f.y, size: 10, font: fontBold, color: mutedInk });
    page.drawRectangle({
      x: 52,
      y: f.y - 34,
      width: 508,
      height: 28,
      borderColor: borderCol,
      borderWidth: 1,
      color: rgb(0.996, 0.994, 0.994),
    });
  }

  page.drawRectangle({
    x: 52,
    y: 220,
    width: 508,
    height: 155,
    borderColor: borderCol,
    borderWidth: 1.2,
    color: rgb(0.995, 0.992, 0.992),
  });
  page.drawText("Authorized Signature", { x: 72, y: 350, size: 10, font: fontBold, color: mutedInk });
  page.drawLine({ start: { x: 72, y: 260 }, end: { x: 344, y: 260 }, thickness: 1, color: mutedInk });
  page.drawText("Date", { x: 376, y: 350, size: 10, font: fontBold, color: mutedInk });
  page.drawLine({ start: { x: 376, y: 260 }, end: { x: 536, y: 260 }, thickness: 1, color: mutedInk });

  return pdfDoc.save();
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x2000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
