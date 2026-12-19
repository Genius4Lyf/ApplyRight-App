import CVService from '../services/cv.service';
import { downloadBlob } from '../utils/download';
import { TEMPLATES, groundColor } from '../data/templates';
import { PDF_PAGE_MARGIN } from './cvPageGeometry';
import { CV_DESIGN_CSS } from './cvDesignCss';

// The template a download falls back to when nothing has been chosen. 'ats-clean' is the
// free, single-column, ATS-parseable one — the safe default to hand someone who never
// opened the editor. Exported so the UI can NAME the template a blind download will use
// and resolve it identically, rather than each surface hard-coding the same string and
// drifting apart.
export const DEFAULT_TEMPLATE_ID = 'ats-clean';

/**
 * Resolve a template id to what the download will actually use, plus its human name.
 * @param {string} [templateId]
 * @returns {{ id: string, name: string, isDefault: boolean }}
 */
export function resolveDownloadTemplate(templateId) {
  const id = templateId || DEFAULT_TEMPLATE_ID;
  const match = TEMPLATES.find((t) => t.id === id);
  // An unknown/legacy id renders as ATS Clean (CVTemplateRenderer's own fallback), so
  // report it that way rather than echoing an id the user would never see.
  if (!match) {
    return {
      id: DEFAULT_TEMPLATE_ID,
      name: TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID)?.name || 'ATS Clean',
      isDefault: true,
    };
  }
  return { id, name: match.name, isDefault: id === DEFAULT_TEMPLATE_ID };
}

// The CV download pipeline, extracted from ResumeReview so more than one surface can
// use it. This is a MOVE, not a rewrite: the HTML assembly, the service arguments and
// the error decoding are byte-for-byte what ResumeReview did, because the only working
// download path in the product runs through here.
//
// What deliberately did NOT move: the premium-template unlock gate, the native
// rewarded-ad gate, the interstitial, the feedback prompt and every spinner. Those are
// the CALLER's policy — ResumeReview has all of them, the Studio has none — and folding
// them in would have made this a rewrite instead of a move.
//
// Every function here returns a typed RESULT rather than throwing, so both callers
// handle the paywall the same way:
//   { ok: true }
//   { ok: false, needsPaywall: true }   → show DownloadPaywallModal (402 NEED_DOWNLOAD)
//   { ok: false, error }                → show a failure toast

// WHICH FORMAT THE USER ASKED FOR, ACROSS A PAYMENT.
//
// Checkout is a full page navigation to Flutterwave and back, so nothing in memory
// survives it. The template id already rode across in localStorage; the format did not,
// and the return path was hard-coded to the PDF. So clicking "Download Word", paying
// for the single-download pass and coming back delivered a PDF — and spent the
// pass on it, because the backend consumes a download unit per request in either format.
// Getting the Word file then cost a second pass.
//
// Read and write live together here so the writer (the paywall modal) and the reader (the
// CV Studio page) cannot drift on the key or on what counts as a valid value. Both sides
// swallow storage errors: a private window with storage blocked should still be able to
// buy a download, and falling back to 'pdf' is what this page did before Word existed.
export const CHECKOUT_FORMAT_KEY = 'arCheckoutFormat';

/** @param {unknown} value @returns {'pdf'|'docx'} */
export const normalizeDownloadFormat = (value) => (value === 'docx' ? 'docx' : 'pdf');

export function stashCheckoutFormat(format) {
  try {
    localStorage.setItem(CHECKOUT_FORMAT_KEY, normalizeDownloadFormat(format));
  } catch {
    /* non-fatal — the return path falls back to pdf */
  }
}

export function readCheckoutFormat() {
  try {
    return normalizeDownloadFormat(localStorage.getItem(CHECKOUT_FORMAT_KEY));
  } catch {
    return 'pdf';
  }
}

export function clearCheckoutFormat() {
  try {
    localStorage.removeItem(CHECKOUT_FORMAT_KEY);
  } catch {
    /* non-fatal */
  }
}

/**
 * The filename both formats use. Falls back to "Document" when the profile has no name.
 * @param {object} userProfile
 * @param {'resume'|'cover-letter'} kind
 * @param {'pdf'|'docx'} ext
 */
export function buildDownloadFilename(userProfile, kind, ext) {
  const name = userProfile?.firstName
    ? [userProfile.firstName, userProfile.otherName, userProfile.lastName].filter(Boolean).join(' ')
    : 'Document';
  return `${name}_${kind === 'resume' ? 'CV' : 'CoverLetter'}.${ext}`;
}

/**
 * Serialize a rendered CV node into the standalone HTML the PDF backend renders.
 *
 * The clone is what makes the PDF clean and full-scale: the on-screen node is
 * transform-scaled to fit the preview and carries a watermark plus a screenshot-guard
 * blur for free users. Stripping those from the CLONE (never the live DOM) is why a
 * paid PDF never contains them.
 *
 * @param {HTMLElement} element the live preview node (#resume-content)
 * @param {{ paperWidth: string, paperHeight: string, paper: string, isDarkTemplate: boolean, templateId: string, ground?: string }} opts
 * @returns {string} a complete HTML document
 */
export function buildPrintHtml(
  element,
  { paperWidth, paperHeight, paper, isDarkTemplate, templateId, ground }
) {
  const clone = element.cloneNode(true);
  const sidebar = clone.querySelector('[data-cv-sidebar]');
  if (sidebar) {
    // Real browser mechanism (verified against actual rendered PDF output), not a
    // measured/guessed height: position:fixed elements in Chrome's print engine are
    // anchored to the page box and repeat on every page automatically, unlike normal
    // flow content which only ever sizes to itself. Reads the width DIRECTLY off the
    // sidebar's own existing Tailwind class (e.g. `w-[34%]`) so this never drifts out
    // of sync with the template and needs no per-template registration.
    const widthMatch = sidebar.className.match(/\bw-\[([^\]]+)\]/);
    const sidebarWidth = widthMatch ? widthMatch[1] : null;
    // Which EDGE the rail belongs to, declared by the template itself:
    // `data-cv-sidebar="right"`. Read off the DOM rather than the template registry, so
    // this stays the self-describing mechanism the width already is. Anything else (the
    // bare attribute every left rail carries) is a left rail.
    const onRight = sidebar.getAttribute('data-cv-sidebar') === 'right';
    if (sidebarWidth) {
      sidebar.style.position = 'fixed';
      sidebar.style.top = '0';
      sidebar.style.bottom = '0';
      sidebar.style[onRight ? 'right' : 'left'] = '0';
      sidebar.style.width = sidebarWidth;
      // The sidebar no longer takes up space in flow once fixed, so its sibling (the
      // main content column) needs the same inset pushed back in, or it would expand
      // to the full page width and sit underneath the fixed sidebar. A right rail is
      // last in DOM order, so its main column is the PREVIOUS sibling — pinning that one
      // with a left margin pushed the text the wrong way, under the rail.
      const mainCol = onRight ? sidebar.previousElementSibling : sidebar.nextElementSibling;
      if (mainCol) mainCol.style[onRight ? 'marginRight' : 'marginLeft'] = sidebarWidth;
    }
  }
  // Strip the on-screen preview watermark + any screenshot-guard blur so the
  // paid PDF is always clean.
  clone.querySelectorAll('[data-preview-watermark]').forEach((el) => el.remove());
  clone.style.filter = 'none';
  clone.style.transform = 'none';
  clone.style.transformOrigin = 'top left';
  clone.style.width = paperWidth;
  clone.style.minWidth = paperWidth;
  clone.style.minHeight = 'auto'; // strips the inherited page-floor from #resume-content
  clone.style.margin = '0 auto';

  const contentHtml = clone.outerHTML;

  // THE PAGE BEHIND THE CV, in the actual PDF.
  //
  // The clone's minHeight is stripped just above, so the CV node ends with its content —
  // but the PDF PAGE is still a full sheet. Whatever `body` is painted shows below the
  // content, and 'transparent' prints as white. On a tinted template that put a hard
  // white band under every CV that ran short of a page, in the paid download.
  //
  // Royal Elegance keeps its own dark page (its template is designed against it).
  //
  // `ground` is the user's Design-tab choice. The --cv-ground variable rides into the
  // PDF on the clone for free, but this page sits BEHIND that node — so a chosen
  // ground has to be passed in explicitly or a short CV prints its new colour above
  // and the template's original one below. groundColor ignores the choice on any
  // template that does not allow one.
  const bgColor = isDarkTemplate ? '#0f172a' : groundColor(templateId, ground);

  return `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <script src="https://cdn.tailwindcss.com"></script>
                    <link rel="preconnect" href="https://fonts.googleapis.com">
                    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
                    <link href="https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;500;600;700&family=Merriweather:wght@400;700;900&family=Inter:wght@400;600;700&family=Lora:wght@400;500;600;700&display=swap" rel="stylesheet">
                    <style>
                        /* Backend renders with preferCSSPageSize:true, so this sets the PDF page size. */
                        @page { size: ${paper === 'letter' ? 'letter' : 'A4'}; }
                        html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; background: ${bgColor}; height: 100%; }

                        /* Table Layout Method for Print Margins */
                        .print-container {
                            width: 100%;
                            border-collapse: collapse;
                            border: 0 none;
                            margin-top: -5mm; /* Pull up to hide first page header */
                        }
                        .print-container td, .print-container th {
                            border: 0 none;
                            padding: 0;
                            margin: 0;
                        }
                        thead, tfoot {
                            height: 5mm;
                            display: table-header-group; /* Ensure repeat on break */
                        }
                        tfoot { display: table-footer-group; }

                        /* Spacer divs - transparent to show background */
                        .margin-spacer { height: 5mm; background: transparent; }

                        #resume-content, #cover-letter-content { padding: 0 !important; margin: 0 !important; box-shadow: none !important; }

                        /* SECTION SPACING — the same string the app renders into a <style>
                           tag, injected here because this head loads the Tailwind v3 CDN
                           and nothing else. The design VARIABLES need no help: they are
                           inline on #resume-content and ride in on the clone. These are
                           rules, so without this the control works on screen and does
                           nothing in the file the user paid for. */
                        ${CV_DESIGN_CSS}
                    </style>
                </head>
                <body>
                    <table class="print-container">
                        <thead>
                            <tr><td><div class="margin-spacer"></div></td></tr>
                        </thead>
                        <tbody>
                            <tr><td>
                                ${contentHtml}
                            </td></tr>
                        </tbody>
                        <tfoot>
                            <tr><td><div class="margin-spacer"></div></td></tr>
                        </tfoot>
                    </table>
                </body>
                </html>
            `;
}

// Because the download requests use responseType:'blob', a server error arrives as a
// Blob rather than JSON — so it has to be read back asynchronously just to be logged.
function logBlobError(e) {
  if (e?.response?.data instanceof Blob) {
    const reader = new FileReader();
    reader.onload = () => {
      console.error('Server Error Response (decoded):', reader.result);
    };
    reader.readAsText(e.response.data);
  } else if (e?.response) {
    console.error('Server Error Response:', e.response.data);
  }
}

// A 402 { code: 'NEED_DOWNLOAD' } means the entitlement is spent: on web, one free
// lifetime download then a pass or subscription. CVService already decodes the blob
// 402 into a typed error; we only classify it. The entitlement rules themselves live
// server-side and are deliberately NOT duplicated here.
const isPaywall = (e) => e?.code === 'NEED_DOWNLOAD';

// A finished download may have spent a pass, so anything showing the pass count
// ("2 of 5 used" on the download button) refetches. Harmless when nothing was spent.
const announceDownloadSpent = () => {
  try {
    window.dispatchEvent(new Event('entitlement_updated'));
  } catch {
    /* no window (tests) — nothing to refresh */
  }
};

/**
 * Render the on-screen CV to PDF and hand the file over.
 *
 * @param {object} opts
 * @param {string} opts.elementId    DOM id of the rendered CV (e.g. 'resume-content')
 * @param {string} opts.paperWidth
 * @param {string} opts.paperHeight
 * @param {string} opts.paper        'a4' | 'letter'
 * @param {string} opts.templateId
 * @param {string} [opts.ground] the Design tab's page-colour choice, if the template allows one
 * @param {string} [opts.applicationId]
 * @param {boolean} [opts.isDraft]
 * @param {object} [opts.userProfile]
 * @param {'resume'|'cover-letter'} [opts.kind]
 * @returns {Promise<{ok:boolean, needsPaywall?:boolean, error?:Error}>}
 */
export async function downloadPdf({
  elementId = 'resume-content',
  paperWidth,
  paperHeight,
  paper,
  templateId,
  ground,
  applicationId,
  isDraft,
  userProfile,
  kind = 'resume',
}) {
  try {
    const element = document.getElementById(elementId);
    if (!element) {
      throw new Error(`${kind === 'resume' ? 'Resume' : 'Cover letter'} content not found`);
    }

    const fullHtml = buildPrintHtml(element, {
      paperWidth,
      paperHeight,
      paper,
      isDarkTemplate: templateId === 'luxury-royal',
      templateId,
      ground,
    });

    // The ONLY margin now: the template's own internal padding, plus the 5mm
    // thead/tfoot spacer in the print-container (structurally required — it's what
    // gives page 2+ of a multi-page CV a top margin at all, since a block's own
    // padding only applies once at the very start/end of the whole flowing document,
    // not per page break). Puppeteer's own page margin is removed entirely so nothing
    // stacks on top of that.
    //
    // Imported, not written here: lib/cvPageGeometry derives the usable page height
    // from this same value, and the two drifted the last time it changed — the page
    // maths went on reserving a 10px margin that had already been removed.
    const pdfMargin = PDF_PAGE_MARGIN;
    const blob = await CVService.generatePdf(
      fullHtml,
      { margin: { top: pdfMargin, right: pdfMargin, bottom: pdfMargin, left: pdfMargin } },
      { templateId, applicationId, isDraft }
    );

    await downloadBlob(blob, buildDownloadFilename(userProfile, kind, 'pdf'));
    announceDownloadSpent();
    return { ok: true };
  } catch (e) {
    console.error('PDF Download Error Details:', e);
    if (isPaywall(e)) return { ok: false, needsPaywall: true };
    logBlobError(e);
    return { ok: false, error: e };
  }
}

/**
 * Export the CV as .docx. Built from the CV DATA (markdown), so unlike the PDF it
 * needs no rendered DOM. One download unit covers either format — the backend
 * consumes it once.
 *
 * @returns {Promise<{ok:boolean, needsPaywall?:boolean, error?:Error}>}
 */
export async function downloadDocx({
  markdown,
  userProfile,
  applicationId,
  isDraft,
  templateId,
  kind = 'resume',
  filenameProfile,
  outputLang,
}) {
  try {
    // outputLang drives the section LABELS in the .docx. The markdown sent up is
    // the untouched English-headed source — the backend translates at render time,
    // exactly as the on-screen templates do.
    const blob = await CVService.generateDocx(
      { markdown, userProfile, outputLang },
      { applicationId, isDraft, templateId }
    );
    // The filename uses the RAW profile while the document body uses the merged one —
    // preserving ResumeReview's existing split rather than quietly changing filenames.
    await downloadBlob(blob, buildDownloadFilename(filenameProfile ?? userProfile, kind, 'docx'));
    announceDownloadSpent();
    return { ok: true };
  } catch (e) {
    console.error('DOCX Download Error Details:', e);
    if (isPaywall(e)) return { ok: false, needsPaywall: true };
    logBlobError(e);
    return { ok: false, error: e };
  }
}
