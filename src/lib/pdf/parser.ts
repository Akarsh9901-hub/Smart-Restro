export const MAX_PDF_PAGES = 20;

export interface ParsedPdfPage {
  pageNumber: number;
  text: string;
  hasExtractableText: boolean;
}

export interface ParsedPdfDocument {
  totalPages: number;
  pages: ParsedPdfPage[];
  isLikelyScanned: boolean;
}

/**
 * Extracts text per page from a PDF buffer using pdfjs-dist on the server.
 * Enforces MAX_PDF_PAGES limit and flags scanned PDFs for Gemini Vision fallback.
 */
export async function extractTextFromPdf(
  pdfBuffer: Uint8Array | Buffer
): Promise<ParsedPdfDocument> {
  if (typeof window !== "undefined") {
    throw new Error("extractTextFromPdf() is intended for server-side execution");
  }

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data =
    pdfBuffer instanceof Uint8Array
      ? new Uint8Array(pdfBuffer)
      : new Uint8Array(pdfBuffer);

  const loadingTask = pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });

  const pdfDocument = await loadingTask.promise;
  const totalPages = pdfDocument.numPages;

  if (totalPages > MAX_PDF_PAGES) {
    throw new Error(
      `PDF exceeds the maximum limit of ${MAX_PDF_PAGES} pages (received ${totalPages} pages).`
    );
  }

  const pages: ParsedPdfPage[] = [];

  for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    pages.push({
      pageNumber,
      text: pageText,
      hasExtractableText: pageText.length >= 20,
    });
  }

  const pagesWithText = pages.filter((p) => p.hasExtractableText).length;
  const isLikelyScanned = totalPages > 0 && pagesWithText === 0;

  return {
    totalPages,
    pages,
    isLikelyScanned,
  };
}
