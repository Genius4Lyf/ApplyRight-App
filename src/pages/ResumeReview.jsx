import React, { useEffect, useState, useRef, useLayoutEffect, useMemo, useCallback } from 'react';
import AriaLoader from '../components/ui/AriaLoader';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { Capacitor } from '@capacitor/core';
import useInterstitial from '../hooks/useInterstitial';
import {
  Download,
  Printer,
  LayoutTemplate,
  Share2,
  Check,
  Mail,
  MessageSquare,
  AlertTriangle,
  Crown,
  ChevronDown,
  ChevronUp,
  FileText,
  FileType,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import SidebarToggle from '../components/workspace/SidebarToggle';
import EditOriginMenu from '../components/workspace/EditOriginMenu';
import { useWorkspaceSidebar } from '../hooks/useWorkspaceSidebar';
import api from '../services/api';
import { toast } from 'sonner';
import ATSCleanTemplate from '../components/templates/ATSCleanTemplate';
import StudentATSTemplate from '../components/templates/StudentATSTemplate';
import ModernProfessionalTemplate from '../components/templates/ModernProfessionalTemplate';
import ModernCleanTemplate from '../components/templates/ModernCleanTemplate';
import MinimalistTemplate from '../components/templates/MinimalistTemplate';
import MinimalistSerifTemplate from '../components/templates/MinimalistSerifTemplate';
import MinimalistGridTemplate from '../components/templates/MinimalistGridTemplate';
import MinimalistMonoTemplate from '../components/templates/MinimalistMonoTemplate';
import TemplateThumbnail from '../components/TemplateThumbnail';
import TemplatePreviewThumb from '../components/TemplatePreviewThumb';
import CreativePortfolioTemplate from '../components/templates/CreativePortfolioTemplate';
import ExecutiveLeadTemplate from '../components/templates/ExecutiveLeadTemplate';
import TechStackTemplate from '../components/templates/TechStackTemplate';
import SwissModernTemplate from '../components/templates/SwissModernTemplate';
import ElegantLuxuryTemplate from '../components/templates/ElegantLuxuryTemplate';
import LuxuryRoyalTemplate from '../components/templates/LuxuryRoyalTemplate';
import LuxuryChicTemplate from '../components/templates/LuxuryChicTemplate';
import LuxuryClassicTemplate from '../components/templates/LuxuryClassicTemplate';
import LuxuryGoldTemplate from '../components/templates/LuxuryGoldTemplate';
import ExecutiveBoardTemplate from '../components/templates/ExecutiveBoardTemplate';
import ExecutiveStrategyTemplate from '../components/templates/ExecutiveStrategyTemplate';
import ExecutiveCorporateTemplate from '../components/templates/ExecutiveCorporateTemplate';
import TechDevOpsTemplate from '../components/templates/TechDevOpsTemplate';
import TechSiliconTemplate from '../components/templates/TechSiliconTemplate';
import TechGoogleTemplate from '../components/templates/TechGoogleTemplate';
import ExecutiveEnergyTemplate from '../components/templates/ExecutiveEnergyTemplate';
import OperationsBlueprintTemplate from '../components/templates/OperationsBlueprintTemplate';
import ApplyRightNavyTemplate from '../components/templates/ApplyRightNavyTemplate';
import ApplyRightMonoTemplate from '../components/templates/ApplyRightMonoTemplate';
import ApplyRightBandTemplate from '../components/templates/ApplyRightBandTemplate';
import ApplyRightBandTwinTemplate from '../components/templates/ApplyRightBandTwinTemplate';
import EnergySLBTemplate from '../components/templates/EnergySLBTemplate';
import EnergyTotalTemplate from '../components/templates/EnergyTotalTemplate';
import EnergySeplatTemplate from '../components/templates/EnergySeplatTemplate';
import EnergyHalliburtonTemplate from '../components/templates/EnergyHalliburtonTemplate';
import EnergyNLNGTemplate from '../components/templates/EnergyNLNGTemplate';
import TheProfileTemplate from '../components/templates/TheProfileTemplate';
import TheAscentTemplate from '../components/templates/TheAscentTemplate';
import {
  AngularCorporateTemplate,
  NavyPortraitTemplate,
  SalesSidebarTemplate,
  SlateTimelineTemplate,
} from '../components/templates/SignatureCollectionTemplates';
import {
  TEMPLATES,
  TEMPLATE_GROUP_ORDER,
  templateGroupOf,
  sidebarFill,
  sidebarOf,
  groundColor,
  GROUND_CHOICES,
} from '../data/templates';
import { paperGeometry, pageCountFor, RAW_PAGE_HEIGHT_PX } from '../lib/cvPageGeometry';
import { designVars, designClassName, typeScaleStyle, flowElementFor } from '../lib/cvDesignVars';
import { fitToOnePage } from '../lib/cvFit';
import { CV_DESIGN_CSS } from '../lib/cvDesignCss';
import { resolveDesign, DEFAULT_DESIGN } from '../lib/cvDesign';
import StudioDesignRail from '../components/cv/StudioDesignRail';
import SidebarFitWarning from '../components/cv/SidebarFitWarning';
import StudioOverlay from '../components/ariaStudio/StudioOverlay';
import useCvRailInline from '../hooks/useCvRailLayout';
import { generateMarkdownFromDraft } from '../utils/markdownUtils';
import {
  downloadPdf,
  downloadDocx,
  readCheckoutFormat,
  clearCheckoutFormat,
} from '../lib/cvDownload';
import { useMinVisible } from '../hooks/useMinVisible';
import { useTemplatePromo } from '../lib/promos';
import { isTemplateUnlocked } from '../lib/templateAccess';
import CVService from '../services/cv.service';
import AdPlayer from '../components/AdPlayer'; // Import AdPlayer
import LoadingScreen from '../components/LoadingScreen'; // Full-screen loading overlay with rotating tips
import ScreenshotCover from '../components/ScreenshotCover';
import { useScreenshotGuard } from '../hooks/useScreenshotGuard';
import DownloadPaywallModal from '../components/DownloadPaywallModal';
import DownloadPassPill, { DownloadPassHeader } from '../components/DownloadPassPill';
import { useDownloadPasses } from '../hooks/useDownloadPasses';
import LengthCoach from '../components/cv/LengthCoach';
import SummaryTrim from '../components/cv/SummaryTrim';
import RoleTrim from '../components/cv/RoleTrim';
import { extractSummary, replaceSummaryInMarkdown } from '../lib/summaryMarkdown';
import { localizeCvMarkdown } from '../lib/cvLabels';
import CvLanguageToggle from '../components/cv/CvLanguageToggle';
import AriaOrbit from '../components/cv/AriaOrbit';
import { useTranslation } from 'react-i18next';
import {
  Lock,
  PlayCircle,
  X,
  Loader,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Palette,
  MessageCircle,
  Expand,
  Shrink,
  SlidersHorizontal,
} from 'lucide-react'; // Import extra icons

// Watch-ad-for-credits is native-only; web has no ads. Downloads on web are
// gated by the server-side paywall (DownloadPaywallModal), not an ad.
const isAndroidNative = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

// How long the measured height must hold still before the sidebar nudge trusts it. Fonts
// settling and a photo loading each move it once more after the first layout pass.
const SIDEBAR_WARNING_SETTLE_MS = 350;

// The sidebar-fill registry moved to data/templates (sidebarFill) so Aria Studio's
// template preview can render the same band. It only existed here, which is why a
// sidebar template looked right in CV Studio and stopped halfway down the page there.

// EMBEDDED: the same Studio, drawn inside Aria Studio on a phone (the bottom nav's Studio
// tab) instead of on its own route. The document comes from `draftId` rather than the URL,
// and everything that belongs to the PAGE rather than the document is left to the host:
// the workspace sidebar and its toggle, the full-screen loader, the app navbar. Edit with
// Aria goes to the host's Edit page (`onEditHere`) instead of reloading Aria Studio.
// The host also gives it a box to live in: the root scrolls itself, because the host's
// screen does not, and the host makes that box the containing block for this page's
// `position: fixed` bars so they sit above its bottom nav rather than under it.
const ResumeReview = ({ embedded = false, draftId: embeddedId = null, onEditHere } = {}) => {
  const { t } = useTranslation();
  const { id: routeId } = useParams();
  const id = embedded ? embeddedId : routeId;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [checkoutTemplateId] = useState(() => {
    if (searchParams.get('paid') !== '1') return null;
    try {
      const stored = localStorage.getItem('arCheckoutTemplateId');
      return TEMPLATES.some((template) => template.id === stored) ? stored : null;
    } catch {
      return null;
    }
  });
  // Which format the paywall interrupted. Read once, on the same terms as the template
  // id above: only on a ?paid=1 return, and only a value we recognise. Anything else
  // falls back to 'pdf', which is what this page did before Word existed.
  const [checkoutFormat] = useState(() => {
    if (searchParams.get('paid') !== '1') return 'pdf';
    try {
      return readCheckoutFormat();
    } catch {
      return 'pdf';
    }
  });
  const { triggerInterstitial } = useInterstitial();
  const [atsReadiness, setAtsReadiness] = useState(location.state?.atsReadiness || null);
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [templateId, setTemplateId] = useState(checkoutTemplateId || 'ats-clean');
  const [userProfile, setUserProfile] = useState(null);
  const [isDraftMode, setIsDraftMode] = useState(false);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'resume'); // 'resume' or 'cover-letter'
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false); // PDF/Word split menu
  const [downloadSheetOpen, setDownloadSheetOpen] = useState(false); // mobile PDF/Word bottom sheet
  // Download passes the user owns ("2 of 5 used"). Shown on the Download button, so
  // someone with passes sees what they have and downloads without a paywall.
  const downloadPasses = useDownloadPasses();
  // Blur the CV when the page loses focus (snip-tool / alt-tab capture deterrent).
  const screenshotObscured = useScreenshotGuard();
  // Keep the loader visible long enough for users to read a tip even when the
  // underlying task finishes faster than the rotation interval.
  // Embedded, it is a tab: a 4-second floor on every switch would make the tab feel broken.
  const showLoader = useMinVisible(loading, embedded ? 0 : 4000);

  // Fullscreen-style focus mode: hides Navbar + page header + action bar so
  // the CV gets the whole viewport.
  const [immersive, setImmersive] = useState(false);

  // Every CV you own, not just the ones the wizard built — this is where a finished CV
  // lives, whoever wrote it, so the list here has to match. Drawn over the page: the
  // studio spends its whole width on the document and its design controls.
  const { openSidebar, closeSidebar, sidebar, pagePush } = useWorkspaceSidebar({
    scope: 'cvStudio',
    activeId: id,
    chatStyle: true,
  });
  // Embedded in Aria Studio's Studio tab there is no drawer here, so nothing to push.
  const push = embedded ? null : pagePush;
  const toggleImmersive = () => setImmersive((v) => !v);

  // Accuracy advisory — reminds users that AI-generated content can include
  // claims that don't match their real experience. Dismissal persists in
  // localStorage so power users only see it once, but the celebration card on
  // the dashboard still surfaces a fresh reminder after each generation.
  const ACCURACY_ADVISORY_KEY = 'accuracy_advisory_dismissed';
  const [advisoryDismissed, setAdvisoryDismissed] = useState(
    () => localStorage.getItem(ACCURACY_ADVISORY_KEY) === 'true'
  );
  const dismissAdvisory = () => {
    localStorage.setItem(ACCURACY_ADVISORY_KEY, 'true');
    setAdvisoryDismissed(true);
  };

  // Studio rail: collapsible insights strip + Templates/Design tab switch.
  const [insightsOpen, setInsightsOpen] = useState(true);
  const [railTab, setRailTab] = useState('templates'); // 'templates' | 'design'
  // Which family of templates the picker is showing. It shows ONE at a time — see
  // TEMPLATE_GROUP_ORDER — and opens on the family the CV is ALREADY using, so the
  // current template is on screen and ticked rather than hidden behind a chip.
  const [templateGroup, setTemplateGroup] = useState(() => templateGroupOf(templateId));
  // The draft's real templateId arrives from the server after mount, so the initialiser
  // above ran against the 'ats-clean' placeholder. Follow it ONCE — a latch, not a sync:
  // after this the filter belongs to the user, and re-deriving it on every templateId
  // change would yank the panel back to another group the moment they picked something.
  const groupFollowedRef = useRef(false);
  useEffect(() => {
    if (groupFollowedRef.current || !templateId) return;
    groupFollowedRef.current = true;
    setTemplateGroup(templateGroupOf(templateId));
  }, [templateId]);
  // Design tab controls — every one of them a CSS variable or a class on
  // #resume-content, mapped in lib/cvDesignVars and therefore inherited by the PDF, which
  // is a clone of that node.
  //
  // Seeded from DEFAULT_DESIGN rather than an object literal: this was a hand-copied twin
  // of it, and a twin is a thing that falls behind. Note `paper` is the SHEET SIZE and
  // `ground` is the colour OF the page — two fields a standing invitation to confuse.
  const [design, setDesign] = useState(DEFAULT_DESIGN);

  // Where the design comes from when a CV opens: defaults, then this device's copy,
  // then the server's — which wins, because it is the one that crosses devices.
  //
  // ONCE, AND THEN NEVER AGAIN. A latch, not a sync. The save effect below is armed only
  // after this has run, and that ordering is the whole point: without it, the save could
  // fire before the local copy had been merged, write DEFAULTS to the server, and then
  // server-wins would beat the user's real choice permanently the next time they opened
  // the CV anywhere. Re-merging on every `application` identity change would be its own
  // bug — it would yank a half-made edit back to the stored copy mid-adjustment.
  const designHydratedRef = useRef(false);
  useEffect(() => {
    const cvId = application?._id;
    if (!cvId || designHydratedRef.current) return;
    let stored = null;
    try {
      stored = JSON.parse(localStorage.getItem(`cvDesign:${cvId}`) || 'null');
    } catch {
      /* localStorage unavailable, or the stored value is not JSON — non-fatal */
    }
    // Both sources are filtered: the local copy predates the server field and still
    // carries keys for controls that no longer exist (`accent`), which must not be
    // resurrected — least of all into the database.
    setDesign(resolveDesign(stored, application.design));
    designHydratedRef.current = true;
  }, [application?._id, application?.design]);

  // Save on every change.
  useEffect(() => {
    const id = application?._id;
    if (!id) return;
    try {
      localStorage.setItem(`cvDesign:${id}`, JSON.stringify(design));
    } catch {
      /* non-fatal */
    }
  }, [design, application?._id]);

  // Splice a new professional summary into the CV markdown: updates the live
  // preview (which re-flows → the page-count badge re-counts) and persists via the
  // same saveDraft path the title uses.
  // Inline summary-trim modal (length-coach entry point).
  const [showSummaryTrim, setShowSummaryTrim] = useState(false);

  const mergedUserProfile = React.useMemo(() => {
    if (!userProfile) return null;

    // If we have draft data, merge it in
    if (isDraftMode && application?.personalInfo) {
      const draftInfo = application.personalInfo;

      return {
        ...userProfile,
        // Direct overrides
        email: draftInfo.email || userProfile.email,
        phone: draftInfo.phone || userProfile.phone,
        location: draftInfo.address || userProfile.location, // Address field maps to location

        // LinkedIn & Website (CV Builder uses 'linkedin'/'website', Profile uses 'linkedinUrl'/'portfolioUrl')
        linkedinUrl: draftInfo.linkedin || userProfile.linkedinUrl,
        portfolioUrl: draftInfo.website || userProfile.portfolioUrl,
        photoUrl: draftInfo.photoUrl || userProfile.photoUrl,

        // THE TITLE PRINTED UNDER THE NAME BY EVERY TEMPLATE.
        //
        // Missing from this merge until now, which is why a job title set on the CV
        // itself — in Aria Studio's preview editor, which writes personalInfo
        // .currentJobTitle — saved correctly and then never appeared on the document.
        // The templates read `userProfile.currentJobTitle`, and without this line that
        // only ever resolved to the ACCOUNT-wide title from Profile settings. A CV aimed
        // at Plumber and one aimed at Maintenance Technician need different titles (see
        // the field's own note in DraftCV.js); the draft's value has to win.
        currentJobTitle: draftInfo.currentJobTitle || userProfile.currentJobTitle,

        // Name splitting if needed (Profile uses first/last, Draft uses fullName)
        firstName: draftInfo.fullName ? draftInfo.fullName.split(' ')[0] : userProfile.firstName,
        lastName: draftInfo.fullName
          ? draftInfo.fullName.split(' ').slice(1).join(' ')
          : userProfile.lastName,
        otherName: '', // Draft usually just has full name
      };
    }

    return userProfile;
  }, [userProfile, application, isDraftMode]);

  const applySummary = async (newText) => {
    if (!application) return;
    const md = replaceSummaryInMarkdown(application.optimizedCV || '', newText);
    setApplication((a) => ({ ...a, optimizedCV: md, professionalSummary: newText }));
    setShowSummaryTrim(false);
    try {
      await CVService.saveDraft({ ...application, optimizedCV: md, professionalSummary: newText });
      toast.success('Summary updated');
    } catch (err) {
      console.error('Save summary failed:', err);
      toast.error('Summary changed here, but saving failed — try again.');
    }
  };

  // Collapsible controls pill — expanded shows zoom + fit + fullscreen toggle;
  // collapsed shows just a single icon. Auto-collapses on entering immersive.
  const [controlsExpanded, setControlsExpanded] = useState(true);
  useEffect(() => {
    setControlsExpanded(!immersive);
  }, [immersive]);
  // Compute the scale that makes a 210mm A4 page fit the viewport width
  // (with a small padding margin). Used for both the initial scale on mobile
  // and the explicit "Fit" button.
  const computeFitScale = () => {
    if (typeof window === 'undefined') return 1;
    const A4_PX = 793.7; // 210mm at 96dpi
    const padding = window.innerWidth < 768 ? 32 : 64;
    const available = window.innerWidth < 1024 ? window.innerWidth : window.innerWidth - 384;
    const fit = (available - padding) / A4_PX;
    return Math.max(0.3, Math.min(2.0, fit));
  };

  const [scale, setScale] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? computeFitScale() : 0.8
  );

  // Re-fit when the viewport changes — only update if the user hasn't manually
  // zoomed (we detect this via a ref so window resizes don't fight the user).
  const userZoomedRef = React.useRef(false);
  useEffect(() => {
    const handleResize = () => {
      if (!userZoomedRef.current && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setScale(computeFitScale());
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleZoomIn = () => {
    userZoomedRef.current = true;
    setScale((s) => Math.min(2.0, s + 0.1));
  };
  const handleZoomOut = () => {
    userZoomedRef.current = true;
    setScale((s) => Math.max(0.3, s - 0.1));
  };
  const handleFit = () => {
    userZoomedRef.current = false;
    setScale(computeFitScale());
  };

  // The CV preview uses `transform: scale()`, which scales visually but not
  // the layout box. If we hardcode the wrapper to 297mm * scale (one A4 page),
  // multi-page resumes get clipped — content extends beyond the wrapper's
  // allocated height, so the bottom is unreachable. Measure the rendered
  // content's actual height and scale that.
  const previewContentRef = useRef(null);
  // Separate from previewContentRef (#resume-content, which carries a forced
  // minHeight: paperHeight for the "always looks like a full page" visual). This
  // ref sits on an inner wrapper with no forced height, so its offsetHeight
  // reflects the CV's true rendered content height for page-count purposes.
  const templateContentRef = useRef(null);
  const [contentHeight, setContentHeight] = useState(null);
  useLayoutEffect(() => {
    const el = templateContentRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let cancelled = false;
    const update = () => {
      if (cancelled) return;
      // Not `el` itself on a sidebar template: on screen the sidebar is in normal flow so
      // the node measures max(sidebar, main column), but the print clone pins the sidebar
      // with `position: fixed` and Chrome repeats it on every page — the only thing that
      // pushes content onto page 2 is the main column. A long skills sidebar over a short
      // history was reporting pages that never printed.
      setContentHeight((flowElementFor(el, templateId) || el).offsetHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    // Web fonts (Lora/Merriweather/…) may still be swapping from a fallback, which
    // changes the measured height vs the final PDF — re-measure once fonts settle.
    if (document.fonts?.ready) document.fonts.ready.then(update);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
    // Deps re-attach the observer once the preview mounts (after the loading screen
    // clears) and when the document switches (resume/cover) — an empty [] would run
    // only on the first commit, while previewContentRef is still null.
  }, [showLoader, application, activeTab, templateId]);

  // Paper geometry (A4 vs US Letter) + a live one-page-fit indicator derived from
  // the ResizeObserver-measured content height. Approximate — an indicator, not an
  // exact paginator.
  //
  // The numbers moved to lib/cvPageGeometry, next to the reason for each. They were
  // three loose constants here and they had already drifted: this file reserved a 10px
  // Puppeteer margin that lib/cvDownload had deliberately removed, which made every
  // page 20px shorter than it really is. Survivable for a badge; not survivable for a
  // line drawn across the document, which is what they now also feed.
  const { width: paperWidth, height: paperHeight, label: paperLabel } = paperGeometry(design.paper);
  // The RAW sheet height, not the usable one: the preview must never draw a sheet
  // shorter than a physical page, even for a half-empty CV.
  const rawPageHeightPx = RAW_PAGE_HEIGHT_PX[design.paper] || RAW_PAGE_HEIGHT_PX.a4;
  const pageCount = pageCountFor(contentHeight, design.paper);

  // ── The sidebar-template one-page nudge ──
  // Armed by a deliberate pick (selectTemplate, below) and read by the effect here once
  // the new layout has been measured. A ref and not state: at the moment of the pick,
  // `pageCount` still describes the OUTGOING template, so the verdict cannot be reached
  // until after the next commit. Nothing arms it on arrival, which is what keeps the
  // dialog off a page someone merely opened. A warned template is remembered, so
  // re-picking it says nothing.
  const pendingSidebarCheckRef = useRef(null);
  const warnedTemplatesRef = useRef(new Set());
  const [sidebarWarning, setSidebarWarning] = useState(null); // { templateId, fitState }

  // THE VERDICT, once the measurement has stopped moving.
  //
  // Three things move `contentHeight` after a template change: the layout effect above,
  // then `document.fonts.ready`, then any photo finishing loading (every sidebar template
  // prints one). Reading the count at the first of those would ask before the answer
  // exists, and re-reading at each would risk the dialog appearing twice. So the timer is
  // restarted by every height change and only the quiet that follows counts as settled.
  useEffect(() => {
    const pending = pendingSidebarCheckRef.current;
    if (!pending || pending !== templateId || contentHeight == null) return undefined;

    const timer = window.setTimeout(() => {
      pendingSidebarCheckRef.current = null;
      warnedTemplatesRef.current.add(pending);
      if (pageCountFor(contentHeight, design.paper) > 1) {
        setSidebarWarning({ templateId: pending, fitState: 'idle' });
      }
    }, SIDEBAR_WARNING_SETTLE_MS);

    return () => window.clearTimeout(timer);
  }, [contentHeight, templateId, design.paper]);

  // FIT TO ONE PAGE. Measures the live DOM rather than going through React: the ladder
  // tries up to eight designs, and a render-plus-ResizeObserver round trip per rung is
  // both slow and a race with itself. Only the winner is committed to state.
  const handleFitOnePage = () => {
    const node = previewContentRef.current;
    const root = templateContentRef.current;
    const result = fitToOnePage({
      node,
      flowEl: flowElementFor(root, templateId) || root,
      design,
      templateId,
      paperWidth,
      paper: design.paper,
    });
    if (result.changed) setDesign(result.design);
    return result;
  };

  const [error, setError] = useState(null);
  // The design panel's presentation, derived rather than synced: widening past the
  // breakpoint dismisses the sheet for free, with no effect to keep in step.
  const railInline = useCvRailInline();
  const [designWanted, setDesignWanted] = useState(false);
  const designOverlay = designWanted && !railInline;
  const closeDesign = useCallback(() => setDesignWanted(false), []);
  // ONE SHEET AT A TIME. The CV-list drawer is also a StudioOverlay, also z-50, and it
  // opens at EVERY width (its hook is not asked for a persistent column). Two mounted at
  // once means two focus traps, and — because both listen on `document` in the capture
  // phase — one Escape closing both and one back press popping three history entries.
  // Making them exclusive here is what stops that being possible.
  const openDesign = useCallback(() => {
    closeSidebar();
    setDesignWanted(true);
  }, [closeSidebar]);
  const openCvList = useCallback(() => {
    setDesignWanted(false);
    openSidebar();
  }, [openSidebar]);
  // Picking a template should dismiss the SHEET and do nothing to the column. The rail
  // does not know which one it is in, so the decision lives here and reaches it as
  // `onClose` — passed by the sheet, omitted by the column.
  const selectTemplate = useCallback((nextId) => {
    setTemplateId((current) => {
      if (nextId !== current && sidebarOf(nextId) && !warnedTemplatesRef.current.has(nextId)) {
        pendingSidebarCheckRef.current = nextId;
      }
      return nextId;
    });
  }, []);

  const [showRoleTrim, setShowRoleTrim] = useState(false);
  const [roleTrimDraft, setRoleTrimDraft] = useState(null);
  const [roleTrimLoading, setRoleTrimLoading] = useState(false);
  const [roleTrimSaving, setRoleTrimSaving] = useState(false);
  // The professional-summary section of the current CV markdown (drives the modal
  // + whether the coach offers the "Shorten your summary" jump-link).
  const currentSummary = useMemo(
    () => extractSummary(application?.optimizedCV || ''),
    [application?.optimizedCV]
  );
  // The draft to edit roles in. In draft mode the URL `id` IS the draft; for a job
  // Application the linked draft is `application.draftCVId`.
  const builderId = isDraftMode ? id : application?.draftCVId;

  const openRoleTrim = async () => {
    if (!builderId) return;
    setShowRoleTrim(true);

    if (application?.rawDraft?._id === builderId) {
      setRoleTrimDraft(application.rawDraft);
      return;
    }

    setRoleTrimLoading(true);
    try {
      const draft = await CVService.getDraftById(builderId);
      setRoleTrimDraft(draft);
    } catch (err) {
      console.error('Load roles for trimming failed:', err);
      toast.error(t('cvBuilder.roleTrim.loadError'));
      setShowRoleTrim(false);
    } finally {
      setRoleTrimLoading(false);
    }
  };

  const syncTrimmedDraft = (draft) => {
    const { optimizedCV } = generateMarkdownFromDraft(draft);
    setRoleTrimDraft(draft);
    setApplication((current) => ({
      ...current,
      optimizedCV,
      rawDraft: draft,
    }));
  };

  const restoreTrimmedRoles = async (draft) => {
    try {
      const saved = await CVService.saveDraft({ _id: builderId, experience: draft.experience });
      syncTrimmedDraft({ ...draft, ...saved });
      toast.success(t('cvBuilder.roleTrim.restored'));
    } catch (err) {
      console.error('Restore trimmed roles failed:', err);
      toast.error(t('cvBuilder.roleTrim.restoreError'));
    }
  };

  const applyRoleTrim = async (selectedKeys) => {
    if (!builderId || !roleTrimDraft) return;
    const previousDraft = roleTrimDraft;
    const selected = new Set(selectedKeys);
    let removedCount = 0;
    const experience = (previousDraft.experience || []).map((role, roleIndex) => {
      const key = role._sortId || `role-${roleIndex}`;
      let removedFromRole = 0;
      const lines = (role.description || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const kept = lines.filter((_, bulletIndex) => {
        const remove = selected.has(`${key}::${bulletIndex}`);
        if (remove) {
          removedCount += 1;
          removedFromRole += 1;
        }
        return !remove;
      });
      return removedFromRole ? { ...role, description: kept.join('\n') } : role;
    });
    if (!removedCount) return;

    setRoleTrimSaving(true);
    try {
      const saved = await CVService.saveDraft({ _id: builderId, experience });
      syncTrimmedDraft({ ...previousDraft, ...saved, experience });
      setShowRoleTrim(false);
      toast.success(t('cvBuilder.roleTrim.removed', { count: removedCount }), {
        action: {
          label: t('cvBuilder.roleTrim.undo'),
          onClick: () => restoreTrimmedRoles(previousDraft),
        },
        duration: 8000,
      });
    } catch (err) {
      console.error('Trim roles failed:', err);
      toast.error(t('cvBuilder.roleTrim.saveError'));
    } finally {
      setRoleTrimSaving(false);
    }
  };

  // Ad & Unlock State
  const [downloadAdOpen, setDownloadAdOpen] = useState(false);
  const [showDownloadPaywall, setShowDownloadPaywall] = useState(false); // Web ₦500 download paywall
  // The launch promo on premium templates. A hook, not a plain read: it arrives on
  // GET /auth/config after this page has usually mounted, and a value that cannot
  // notify would leave the padlocks on until some other state change re-rendered.
  const promo = useTemplatePromo();

  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [templateToUnlock, setTemplateToUnlock] = useState(null);
  const [unlocking, setUnlocking] = useState(false);
  const [adForCreditsOpen, setAdForCreditsOpen] = useState(false); // For earning credits within unlock modal
  const [creditSuccessModalOpen, setCreditSuccessModalOpen] = useState(false); // New success modal state
  const [showFeedbackPrompt, setShowFeedbackPrompt] = useState(false); // Feedback after download

  // Listen for global user updates
  useEffect(() => {
    const handleUserUpdate = (e) => {
      setUserProfile((prev) => ({ ...prev, ...e.detail }));
    };
    window.addEventListener('userDataUpdated', handleUserUpdate);
    return () => window.removeEventListener('userDataUpdated', handleUserUpdate);
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        // 1. Try fetching as Application (Standard flow)
        try {
          const res = await api.get('/applications');
          // Match by application ID or by linked draft CV ID (for bundles)
          const app = res.data.find((a) => a._id === id || a.draftCVId === id);
          if (app) {
            // If Application has draftCVId but no optimizedCV (bundle flow),
            // fetch the draft and generate markdown from it
            if (!app.optimizedCV && app.draftCVId) {
              try {
                const draft = await CVService.getDraftById(app.draftCVId);
                if (draft) {
                  const { optimizedCV } = generateMarkdownFromDraft(draft);
                  app.optimizedCV = optimizedCV;
                  app.personalInfo = draft.personalInfo;
                  app.outputLang = draft.outputLang;
                }
              } catch (e) {
                console.error('Failed to load draft CV for bundle:', e);
              }
            }
            setApplication(app);
            if (!checkoutTemplateId && app.templateId) setTemplateId(app.templateId);
            return; // Found application, exit
          }
        } catch (e) {
          // Ignore error, try next
        }

        // 2. Try fetching as Draft
        try {
          const draft = await CVService.getDraftById(id);
          if (draft) {
            setIsDraftMode(true);
            if (!checkoutTemplateId && draft.templateId) setTemplateId(draft.templateId);
            // Convert draft to pseudo-application structure for the templates
            const { optimizedCV } = generateMarkdownFromDraft(draft);

            const isDraftComplete =
              !!draft.personalInfo?.fullName &&
              (draft.experience?.length || 0) > 0 &&
              (draft.education?.length || 0) > 0 &&
              (draft.skills?.length || 0) > 0 &&
              !!draft.professionalSummary?.trim();

            setApplication({
              _id: draft._id,
              optimizedCV: optimizedCV,
              jobId: draft.targetJob
                ? { title: draft.targetJob.title, company: 'Target Role' }
                : {},
              fitScore: 'N/A', // Drafts don't have fit scores yet usually
              status: 'draft',
              isDraft: true,
              personalInfo: draft.personalInfo, // Include personal info for contact details merging
              isDraftComplete,
              outputLang: draft.outputLang,
              rawDraft: draft,
            });
            return;
          }
        } catch (e) {
          console.error('Failed to load draft', e);
        }

        setError('Document not found');
        // toast.error("Document not found"); // Optional: Keep or remove toast if UI is enough
      } catch (error) {
        console.error('Failed to load data', error);
        setError('Failed to load document');
      } finally {
        setLoading(false);
      }
    };

    const fetchUserProfile = async () => {
      try {
        const res = await api.get('/auth/me');
        setUserProfile(res.data);
      } catch (error) {
        console.error('Failed to load user profile', error);
      }
    };

    if (id) {
      loadData();
      fetchUserProfile();
    }
  }, [id, navigate, checkoutTemplateId]);

  // Auto-save how this CV is PRESENTED — its template and its design — for both
  // Applications and DraftCVs. Drafts used to skip the template entirely, so reopening
  // Studio always fell back to ATS Clean; the design half was never saved at all and
  // lived only in this browser.
  //
  // Deps are `application?._id`, not `application`: only the id is read, and the object's
  // identity changes on edits that have nothing to do with presentation (applySummary,
  // syncTrimmedDraft), each of which used to re-arm this debounce for no reason.
  useEffect(() => {
    if (!application?._id || !templateId) return;
    // Nothing is saved until the design has been hydrated. See the latch above: saving
    // first would write defaults over a real choice.
    if (!designHydratedRef.current) return;

    const savePresentation = setTimeout(async () => {
      try {
        if (isDraftMode) {
          await CVService.saveDraft({ _id: application._id, templateId, design });
        } else {
          await api.patch(`/applications/${application._id}/presentation`, {
            templateId,
            design,
          });
        }
      } catch (error) {
        console.error('Failed to save presentation', error);
      }
    }, 2000); // 2 second debounce

    return () => clearTimeout(savePresentation);
  }, [templateId, design, application?._id, isDraftMode]);

  // Listen for global user updates

  // Unlocking Logic — the shared rule (lib/templateAccess), which both this page and
  // TemplateSelector now use. It also guards both download buttons below, which is why
  // this page having its own slightly different copy was worse than it looked.
  const isUnlocked = (id) =>
    isTemplateUnlocked(
      TEMPLATES.find((t) => t.id === id),
      userProfile,
      promo.active
    );

  // Everything the panel needs, in one object so the two hosts cannot drift apart —
  // the whole failure this extraction exists to prevent is the column and the sheet
  // slowly becoming two different panels.
  const railProps = {
    application,
    isDraftMode,
    activeTab,
    atsReadiness,
    userProfile,
    railTab,
    setRailTab,
    insightsOpen,
    setInsightsOpen,
    templateGroup,
    setTemplateGroup,
    design,
    setDesign,
    templateId,
    onSelectTemplate: selectTemplate,
    isUnlocked,
    navigate,
  };

  // NATIVE ANDROID ONLY: AdMob SSV has already credited the account server-side,
  // so we just refresh the user profile. The AdPlayer never mounts on web, so
  // this only runs on native.
  const handleAdForCreditsComplete = async () => {
    setAdForCreditsOpen(false);
    try {
      const res = await api.get('/auth/me');
      setUserProfile(res.data);

      // Dispatch global event to update navbar and other components
      window.dispatchEvent(new CustomEvent('userDataUpdated', { detail: res.data }));
      window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.data.credits }));

      // Show success modal instead of toast + unlock modal
      setCreditSuccessModalOpen(true);
      // Ensure unlock modal is closed (though it should be already if we closed it before ad)
      setUnlockModalOpen(false);
    } catch (e) {
      console.error('Error in handleAdForCreditsComplete:', e);
      console.error('Error response:', e.response);

      // Provide more specific error message
      if (e.response?.status === 401) {
        toast.error('Session expired. Please login again.');
        // Optionally redirect to login after a delay
        setTimeout(() => {
          window.location.href = '/login';
        }, 2000);
      } else if (e.response?.data?.message) {
        toast.error(`Failed to award credits: ${e.response.data.message}`);
      } else {
        toast.error('Failed to award credits. Please try again.');
      }

      // If failed, reopen unlock modal
      setUnlockModalOpen(true);
    }
  };

  // WHICH FORMAT THE USER ACTUALLY ASKED FOR.
  //
  // Three gates can interrupt a download and resume it later: a locked template, the
  // native rewarded ad, and the download paywall. None of them used to remember the
  // format, so all three resumed as a PDF. Someone who clicked "Download Word", hit the
  // paywall, paid for the single-download pass and was sent back got a PDF — and the
  // pass was spent on it, because the backend consumes a download unit per request in
  // either format. They then had to pay again for the file they originally asked for.
  const pendingFormatRef = useRef('pdf');

  // Download Ad Logic
  const performDownload = async () => {
    try {
      // Inline spinner on the button (isDownloading) — no overlay, no artificial
      // delay. Just generate and hand over the file.
      setIsDownloading(true);

      // Serialization + backend render + file handover all live in lib/cvDownload,
      // shared with Aria Studio. It returns a typed result instead of throwing, so the
      // paywall branch below is the same on every surface.
      const result = await downloadPdf({
        elementId: activeTab === 'resume' ? 'resume-content' : 'cover-letter-content',
        paperWidth,
        paperHeight,
        paper: design.paper,
        templateId,
        ground: design.ground,
        applicationId: application._id,
        isDraft: isDraftMode,
        userProfile,
        kind: activeTab === 'resume' ? 'resume' : 'cover-letter',
      });

      if (result.needsPaywall) {
        setShowDownloadPaywall(true);
        setIsDownloading(false);
        return;
      }
      if (!result.ok) {
        toast.error('Download failed');
        setIsDownloading(false);
        return;
      }

      setIsDownloading(false);
      toast.success('PDF Downloaded');

      // Completion moment — interstitial (no-op on web / paid / non-eligible).
      triggerInterstitial('pdf_download_success');

      // Show the feedback prompt once per session, just after the download.
      const hasSeenFeedback = sessionStorage.getItem('feedback_prompt_shown');
      if (!hasSeenFeedback) {
        setTimeout(() => {
          setShowFeedbackPrompt(true);
          sessionStorage.setItem('feedback_prompt_shown', 'true');
        }, 800);
      }
    } catch (e) {
      // downloadPdf swallows its own network/serialization failures into a typed
      // result; anything reaching here is unexpected (e.g. a missing DOM node).
      console.error('PDF Download Error Details:', e);
      toast.error('Download failed');
      setIsDownloading(false); // Close immediately on error
    }
  };

  // Word (.docx) export — built from the CV DATA (no DOM clone needed). The gates
  // themselves live in handleDownloadClick, shared with the PDF, so a Word click is
  // gated identically and — crucially — resumes as Word. One download unit covers
  // either format (the backend consumes it once).
  const performDownloadDocx = async () => {
    try {
      setIsDownloadingDocx(true);

      // The document body uses the MERGED profile while the filename uses the raw one —
      // preserved exactly as it was, so filenames don't silently change.
      const result = await downloadDocx({
        markdown: application.optimizedCV,
        userProfile: mergedUserProfile || userProfile,
        filenameProfile: userProfile,
        applicationId: application._id,
        isDraft: isDraftMode,
        templateId,
        kind: activeTab === 'resume' ? 'resume' : 'cover-letter',
        outputLang: application?.outputLang,
      });

      if (result.needsPaywall) {
        setShowDownloadPaywall(true);
        setIsDownloadingDocx(false);
        return;
      }
      if (!result.ok) {
        toast.error('Download failed');
        setIsDownloadingDocx(false);
        return;
      }

      setIsDownloadingDocx(false);
      toast.success('Word document downloaded');
      triggerInterstitial('docx_download_success');
    } catch (e) {
      console.error('DOCX Download Error Details:', e);
      toast.error('Download failed');
      setIsDownloadingDocx(false);
    }
  };

  // The ONE place a requested format becomes an actual download. Every resume path
  // (paid, ad watched, template unlocked) calls this instead of performDownload, so the
  // format the user clicked is the format they get.
  const resumeDownload = (format = pendingFormatRef.current) =>
    format === 'docx' ? performDownloadDocx() : performDownload();

  const handleDownloadClick = (format = 'pdf') => {
    // Remembered BEFORE any gate can return early — every branch below hands the user
    // off to something that comes back later, and this is the only record of what they
    // asked for.
    pendingFormatRef.current = format;

    // 1. Check if unlocked
    if (!isUnlocked(templateId)) {
      const template = TEMPLATES.find((t) => t.id === templateId);
      setTemplateToUnlock(template);
      setUnlockModalOpen(true);
      return;
    }

    // 2. Ad requirement — NATIVE APP ONLY. On the native app, downloads are paid
    // for by watching a rewarded ad (alternating: Ad, Free, Ad, Free...). On web
    // we dropped the click-ad: downloads are gated server-side (1 free, then a
    // ₦500 pass or a subscription) and the paywall is shown on a NEED_DOWNLOAD
    // error from performDownload.
    const isNativeApp = Capacitor.isNativePlatform();
    if (isNativeApp && userProfile?.plan !== 'paid') {
      const downloadCount = parseInt(localStorage.getItem('download_count') || '0');
      // Policy: 0 (1st) = Ad, 1 (2nd) = Free, 2 (3rd) = Ad, etc.
      if (downloadCount % 2 === 0) {
        setDownloadAdOpen(true);
        return;
      }
    }

    // If no ad needed (or user is paid), proceed
    resumeDownload(format);
    // Increment count after successful download start (or we can do it inside performDownload?
    // Better here to avoid double counting if fail? No, performDownload is async but starts immediately.
    // Let's increment here.
    if (userProfile?.plan !== 'paid') {
      const current = parseInt(localStorage.getItem('download_count') || '0');
      localStorage.setItem('download_count', (current + 1).toString());
    }
  };

  const handleUnlock = async () => {
    if (!templateToUnlock) return;
    setUnlocking(true);
    try {
      // Price is server-owned (config/templates) — send only the id. The cost this
      // used to send was ignored server-side, but a client that appears to set a
      // price is an invitation to trust one.
      const res = await api.post('/billing/unlock-template', {
        templateId: templateToUnlock.id,
      });

      if (res.data.success) {
        toast.success('Template unlocked!');
        // Update local profile
        setUserProfile((prev) => ({
          ...prev,
          credits: res.data.credits,
          unlockedTemplates: res.data.unlockedTemplates,
        }));

        // Dispatch global event to update navbar and other components
        window.dispatchEvent(
          new CustomEvent('userDataUpdated', {
            detail: { credits: res.data.credits, unlockedTemplates: res.data.unlockedTemplates },
          })
        );
        window.dispatchEvent(new CustomEvent('credit_updated', { detail: res.data.credits }));

        setTemplateId(templateToUnlock.id); // Select it
        setUnlockModalOpen(false);
        setTemplateToUnlock(null);
        // Resume the download the lock interrupted. This used to stop here, so a click
        // on Download (either format) against a locked template was silently swallowed
        // and the user had to find the button again after unlocking.
        resumeDownload();
      }
    } catch (error) {
      console.error('Unlock failed', error);
      if (error.response?.data?.error === 'INSUFFICIENT_CREDITS') {
        toast.error('Insufficient A.I credits.');
      } else {
        toast.error('Failed to unlock template');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleDownloadAdComplete = () => {
    setDownloadAdOpen(false);
    // Increment count since they "paid" with an ad for this download
    const current = parseInt(localStorage.getItem('download_count') || '0');
    localStorage.setItem('download_count', (current + 1).toString());

    resumeDownload();
  };

  // Auto-download after a successful CV-download purchase. When a free user pays
  // for the single-download pass, BillingReturn sends them back here with
  // ?paid=1. The pass is now on their account, so we fire the download straight
  // away — a one-time pass should deliver the file, not dump them on a page to
  // hunt for the button again. The Download button stays visible as a fallback in
  // case the browser blocks the programmatic save (some mobile in-app webviews).
  //
  // IN THE FORMAT THEY PAID FOR. Checkout is a full page navigation, so the in-memory
  // pendingFormatRef is gone by the time we get back; the format rides across in
  // localStorage beside the template id, the same way and cleared in the same place.
  const autoDownloadFiredRef = useRef(false);
  useEffect(() => {
    // Checkout returns to the Studio's own page, never to the copy inside Aria Studio.
    if (embedded || autoDownloadFiredRef.current) return;
    if (searchParams.get('paid') !== '1') return;
    if (loading || showLoader || !application || !userProfile) return;

    const paidFormat = checkoutFormat === 'docx' ? 'docx' : 'pdf';

    // The PDF is a serialization of the rendered preview, so it has to wait for the DOM.
    // The Word file is built from the CV's markdown and needs no node at all — gating it
    // on one would strand a paid download on any page that never painted a preview.
    if (paidFormat === 'pdf') {
      const contentId = activeTab === 'resume' ? 'resume-content' : 'cover-letter-content';
      if (!document.getElementById(contentId)) return;
    }

    autoDownloadFiredRef.current = true;

    // Strip ?paid=1 (keep any other params, e.g. tab) so a refresh won't re-fire.
    const cleanParams = new URLSearchParams(searchParams);
    cleanParams.delete('paid');
    const qs = cleanParams.toString();
    navigate(`${location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });

    // Let the visible Studio paint once before serialization. The final download
    // result is the only notification shown for this paid handoff.
    setTimeout(() => {
      resumeDownload(paidFormat);
    }, 600);
    try {
      localStorage.removeItem('arCheckoutTemplateId');
      clearCheckoutFormat();
    } catch {
      /* non-fatal */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, loading, showLoader, application, userProfile, activeTab, searchParams]);

  // The CV's DOCUMENT language. null/absent (every CV predating this feature)
  // means English, so existing CVs render exactly as they always did.
  const cvLang = application?.outputLang || 'en';

  // Section LABELS are translated here, at the render boundary — the stored
  // markdown keeps its canonical English headings so markdownParser can still
  // read the CV back. The PDF is a serialization of this rendered DOM, so it
  // picks the translation up for free. English returns the input untouched.
  const localizedCV = React.useMemo(
    () => localizeCvMarkdown(application?.optimizedCV, cvLang),
    [application?.optimizedCV, cvLang]
  );

  // MERGE PROFILE DATA: Prioritize draft personal info (CV Builder) over user profile

  if (showLoader && embedded)
    return (
      <div className="flex h-full items-center justify-center bg-white dark:bg-slate-950">
        <AriaLoader size={40} label="Loading your CV..." />
      </div>
    );

  if (showLoader)
    return (
      <LoadingScreen
        messages={[
          'Loading your CV...',
          'Preparing templates...',
          'Getting everything ready...',
          'Almost there...',
        ]}
        showProgress={false}
        duration={30000}
      />
    );

  if (error)
    return (
      <div
        className={`${embedded ? 'h-full' : 'min-h-screen'} bg-white dark:bg-slate-950 flex flex-col items-center justify-center p-4`}
      >
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 dark:bg-red-500/15 rounded-full flex items-center justify-center mx-auto mb-4 text-red-600 dark:text-red-300">
            <LayoutTemplate size={32} />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-200 mb-2">
            Unavailable
          </h2>
          <p className="text-slate-600 dark:text-slate-300 mb-6">{error}</p>
          {/* The CV this address named cannot be opened. The studio's own list is the
              honest place to land — the CVs that CAN be opened, one click from here.
              (It used to say "Return to Dashboard"; there is no dashboard.) */}
          <button onClick={() => navigate('/cv-studio')} className="w-full btn-primary py-3">
            {t('workspace.cvStudio.title')}
          </button>
        </div>
      </div>
    );

  if (!application) return null;

  const handleEdit = async () => {
    // Always use the loaded application's _id, not the URL :id. The URL param
    // can be a draftCVId when this page was reached via a bundle/edit flow,
    // and `/analysis/<draftId>/edit` would 404 with "application not found".
    const applicationId = application?._id || id;

    const toastId = toast.loading('Preparing your CV for editing...');
    try {
      const res = await api.post(`/analysis/${applicationId}/edit`);
      toast.dismiss(toastId);

      if (res.data.draftId) {
        if (res.data.cached) {
          toast.success('Resuming previous edit…');
        } else {
          toast.success('Draft created! Redirecting to builder...');
        }
        navigate(`/cv-builder/${res.data.draftId}`);
        return;
      }
      toast.error('Failed to create editable draft');
    } catch (error) {
      toast.dismiss(toastId);

      // The edit endpoint runs an LLM extraction (5-15s) before creating the
      // draft. An upstream proxy can drop the connection while the backend
      // finishes successfully. The backend stamps sourceApplicationId on the
      // draft so we can find it after a dropped POST.
      try {
        const drafts = await CVService.getMyDrafts();
        const recent = (drafts || []).find(
          (d) =>
            d.sourceApplicationId === applicationId || d.sourceApplicationId?._id === applicationId
        );
        if (recent && recent._id) {
          toast.success('Resuming the draft we already created…');
          navigate(`/cv-builder/${recent._id}`);
          return;
        }
      } catch (_) {
        /* fall through to error toast */
      }

      console.error('Edit failed', error);
      const code = error.response?.data?.code;
      const msg = error.response?.data?.message;
      if (code === 'AI_UNAVAILABLE') {
        toast.error(msg || 'AI is unavailable. You have not been charged.');
      } else {
        toast.error(msg || 'Failed to prepare edit mode. Please try again.');
      }
    }
  };

  // Where this CV was WRITTEN, which is where Edit has to send it back to.
  //
  // DraftCV.studioKind is the marker and its mere presence is the answer: only an Aria
  // Studio session ever sets it. Everything else — typed in the builder, uploaded,
  // generated from an analysis — is edited in the builder form, so they all read as
  // 'builder' and all go to the same right place.
  //
  // An Application (the non-draft case) has no studioKind of its own; its Edit has always
  // meant "extract this into a builder draft", which is what handleEdit does. Reporting it
  // as builder-origin is therefore a description of the flow, not a guess about it.
  const editOrigin = application?.rawDraft?.studioKind ? 'aria' : 'builder';

  // Aria binds a DRAFT, so she needs the draft id — which in draft mode is this record
  // and otherwise the draft the application was cut from. `openDraft` resumes that exact
  // session with its transcript rather than starting a new one; see AriaStudio.jsx.
  const openEditWithAria = () =>
    embedded && onEditHere
      ? onEditHere()
      : navigate('/aria-studio', { state: { openDraft: application?.rawDraft?._id || builderId } });

  // Unchanged behaviour, just named: a draft resumes at the finalize step, an application
  // goes through the extraction handleEdit already owned.
  const openEditInBuilder = isDraftMode
    ? () => navigate(`/cv-builder/${application._id}/finalize`)
    : handleEdit;

  if (isDraftMode && application && !application.isDraftComplete) {
    return (
      <div
        className={`${embedded ? 'h-full overflow-y-auto' : 'min-h-screen'} bg-white dark:bg-slate-950 flex flex-col relative`}
      >
        {!embedded && <Navbar />}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-md w-full p-8 text-center animate-in fade-in zoom-in-95 duration-300">
            {/* Locked Badge */}
            <div className="relative mb-6 mx-auto w-16 h-16 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-900 dark:text-white">
              <Lock className="w-7 h-7 animate-pulse" />
              <div className="absolute -bottom-1 -right-1 bg-amber-500 text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border border-white dark:border-slate-900">
                !
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2 font-heading">
              Preview & Download Locked
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6 leading-relaxed max-w-sm mx-auto font-medium">
              You must complete all required steps of your CV journey in the builder before you can
              view templates or download the PDF.
            </p>

            {/* Checklist of missing sections */}
            <div className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 mb-6 space-y-3">
              <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider block mb-1">
                Required Sections
              </span>
              {[
                { label: 'Heading', done: !!application.rawDraft?.personalInfo?.fullName },
                {
                  label: 'Work History',
                  done: (application.rawDraft?.experience?.length || 0) > 0,
                },
                { label: 'Education', done: (application.rawDraft?.education?.length || 0) > 0 },
                { label: 'Skills', done: (application.rawDraft?.skills?.length || 0) > 0 },
                { label: 'Summary', done: !!application.rawDraft?.professionalSummary?.trim() },
              ].map((sec, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs font-semibold">
                  <span
                    className={
                      sec.done
                        ? 'text-slate-600 dark:text-slate-300'
                        : 'text-slate-400 dark:text-slate-500 font-bold'
                    }
                  >
                    {idx + 1}. {sec.label}
                  </span>
                  <span
                    className={sec.done ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'}
                  >
                    {sec.done ? (
                      <Check className="w-4 h-4 inline" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 inline" />
                    )}
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={() => navigate(`/cv-builder/${application._id}`)}
              className="w-full btn-primary h-12 py-0 rounded-xl flex items-center justify-center gap-2 font-semibold text-[15px]"
            >
              Return to CV Builder
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={push?.pageProps.ref}
      style={push?.pageProps.style}
      className={`${
        embedded ? 'h-full overflow-y-auto' : 'min-h-screen lg:h-screen lg:overflow-hidden'
      } bg-[#f9f9f9] dark:bg-slate-900 flex flex-col relative ${push?.pageProps.className || ''}`}
    >
      {push?.backdrop}
      <DownloadPaywallModal
        open={showDownloadPaywall}
        onClose={() => setShowDownloadPaywall(false)}
        templateId={templateId}
        // Read at render, which is safe: the ref is set before the setState that opens
        // the modal, so the render that mounts it already carries the right format.
        format={pendingFormatRef.current}
        returnPath={embedded ? `/resume/${id}` : undefined}
      />

      <SummaryTrim
        open={showSummaryTrim}
        currentSummary={currentSummary}
        onApply={applySummary}
        onClose={() => setShowSummaryTrim(false)}
      />

      {/* Fires once, after a deliberate pick of a sidebar template on a CV that runs long.
          Every remedy below is a handler LengthCoach already owns — this dialog decides
          nothing about page length, it only asks the question at the moment the choice is
          being made. */}
      <SidebarFitWarning
        open={!!sidebarWarning}
        pageCount={pageCount}
        templateName={TEMPLATES.find((t) => t.id === sidebarWarning?.templateId)?.name || ''}
        fitState={sidebarWarning?.fitState || 'idle'}
        canTrimSummary={!!currentSummary}
        canTrimRoles={!!builderId}
        onContinue={() => setSidebarWarning(null)}
        onClose={() => setSidebarWarning(null)}
        onFitOnePage={() => {
          const result = handleFitOnePage();
          // Only close on a real win. The ladder's strongest rung (type scale) is inert on
          // sidebar templates, so "could not fit" is a likely outcome here and the dialog
          // has to say so rather than appearing to do nothing.
          if (result?.fits) setSidebarWarning(null);
          else setSidebarWarning((prev) => (prev ? { ...prev, fitState: 'partial' } : prev));
        }}
        onShortenSummary={() => {
          setSidebarWarning(null);
          setShowSummaryTrim(true);
        }}
        onTrimRoles={() => {
          setSidebarWarning(null);
          if (isDraftMode) openRoleTrim();
          else navigate(`/cv-builder/${builderId}/history?trim=1`);
        }}
        onPickAnother={() => {
          setSidebarWarning(null);
          // The same escape hatch the ATS panel offers: the templates tab, on the family
          // that has no sidebar at all.
          setRailTab('templates');
          setTemplateGroup('Simple');
          openDesign();
        }}
      />

      {showRoleTrim && (
        <RoleTrim
          key={(roleTrimDraft?.experience || [])
            .map((role, index) => role._sortId || `role-${index}`)
            .join(':')}
          open
          roles={roleTrimDraft?.experience || []}
          loading={roleTrimLoading}
          saving={roleTrimSaving}
          onApply={applyRoleTrim}
          onClose={() => setShowRoleTrim(false)}
        />
      )}

      {downloadAdOpen && isAndroidNative() && (
        <AdPlayer
          userId={userProfile?._id || userProfile?.id}
          onComplete={handleDownloadAdComplete}
          onClose={() => setDownloadAdOpen(false)} // User can close, but won't get reward
          androidTitle="Unlock High-Quality PDF"
          androidSubtitle="Watch a short video to unlock your download instantly."
          androidButtonText="Unlock Download"
          androidSuccessTitle="Ready to Download!"
          androidSuccessMessage="Your PDF will start downloading shortly."
        />
      )}

      {adForCreditsOpen && isAndroidNative() && (
        <AdPlayer
          userId={userProfile?._id || userProfile?.id}
          onComplete={handleAdForCreditsComplete}
          onClose={() => setAdForCreditsOpen(false)}
        />
      )}

      {creditSuccessModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 max-w-sm w-full shadow-2xl scale-100 animate-in zoom-in-95 duration-200 relative text-center">
            <div className="w-20 h-20 bg-green-100 dark:bg-green-500/15 rounded-full flex items-center justify-center mx-auto mb-6">
              <Check className="w-10 h-10 text-green-600 dark:text-green-300" />
            </div>

            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              A.I Credits Earned!
            </h3>
            <p className="text-slate-500 dark:text-slate-400 mb-6">
              You successfully watched the ad.
            </p>

            <div className="bg-white dark:bg-slate-900 rounded-xl p-4 mb-6 border border-slate-200 dark:border-slate-800">
              <span className="text-sm text-slate-500 dark:text-slate-400 uppercase tracking-wider font-bold block mb-1">
                New Balance
              </span>
              <div className="flex items-center justify-center gap-2 font-heading text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                <AriaOrbit size={24} />
                {userProfile?.credits || 0}
              </div>
            </div>

            <div className="space-y-3">
              {templateToUnlock && (userProfile?.credits || 0) >= templateToUnlock.cost ? (
                <button
                  onClick={() => {
                    setCreditSuccessModalOpen(false);
                    setUnlockModalOpen(true);
                  }}
                  className="w-full btn-primary h-12 py-0 rounded-xl flex items-center justify-center gap-2"
                >
                  Proceed to Unlock {templateToUnlock.name}
                </button>
              ) : (
                <button
                  onClick={() => {
                    setCreditSuccessModalOpen(false);
                    // If they still don't have enough, maybe offer to watch another?
                    // For now just close or maybe reopen unlock modal to see options
                    setUnlockModalOpen(true);
                  }}
                  className="w-full btn-primary py-3 rounded-xl"
                >
                  Continue
                </button>
              )}

              <button
                onClick={() => {
                  setCreditSuccessModalOpen(false);
                  setUnlockModalOpen(false);
                }}
                className="w-full py-3 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 font-medium text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {unlockModalOpen && templateToUnlock && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 max-w-md w-full shadow-2xl scale-100 animate-in zoom-in-95 duration-200 relative">
            <button
              onClick={() => setUnlockModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center mb-6">
              <div className="w-16 h-16 mx-auto mb-4 relative">
                <TemplateThumbnail
                  type={templateToUnlock.id}
                  className="w-full h-full rounded-lg shadow-md object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-lg">
                  <Lock className="w-8 h-8 text-white" />
                </div>
              </div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                Unlock {templateToUnlock.name}
              </h3>
              <p className="text-slate-500 dark:text-slate-400 mt-2">
                This is a premium template. Unlock it to download and use for your applications.
              </p>
            </div>

            <div className="space-y-3">
              <button
                onClick={handleUnlock}
                disabled={unlocking || (userProfile?.credits || 0) < templateToUnlock.cost}
                className={`w-full py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all ${
                  (userProfile?.credits || 0) >= templateToUnlock.cost
                    ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                {unlocking ? (
                  <AriaLoader inline tone="mono" size={16} label="Unlocking…" />
                ) : (
                  <>
                    <AriaOrbit size={20} tone="mono" />
                    Unlock for {templateToUnlock.cost} A.I Credits
                  </>
                )}
              </button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-slate-700"></div>
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white dark:bg-slate-900 px-2 text-slate-500 dark:text-slate-400">
                    {isAndroidNative() ? 'or earn A.I credits' : 'or'}
                  </span>
                </div>
              </div>

              {isAndroidNative() ? (
                // NATIVE ANDROID: earn credits by watching a rewarded video.
                <>
                  <button
                    onClick={() => {
                      setUnlockModalOpen(false);
                      setAdForCreditsOpen(true);
                    }}
                    className="w-full py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700 transition-all shadow-lg shadow-green-100"
                  >
                    <PlayCircle className="w-5 h-5" />
                    View Offer for +5 A.I Credits
                  </button>

                  <p className="text-xs text-slate-400 dark:text-slate-500 text-center leading-relaxed px-4">
                    💚 We use ads to keep ApplyRight free for everyone. Thank you for your support!
                  </p>
                </>
              ) : (
                // WEB: no ads. Buy more credits to unlock the template.
                <>
                  <button
                    onClick={() => navigate('/credits')}
                    className="w-full py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 transition-all shadow-lg shadow-black/10 dark:shadow-black/30"
                  >
                    <AriaOrbit size={20} tone="mono" />
                    Get more credits
                  </button>
                </>
              )}

              {(userProfile?.credits || 0) < templateToUnlock.cost && (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center mt-2">
                  You have {userProfile?.credits || 0} A.I credits. Need{' '}
                  {templateToUnlock.cost - (userProfile?.credits || 0)} more.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Feedback Prompt Modal - After Download */}
      {showFeedbackPrompt && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 max-w-sm w-full shadow-2xl scale-100 animate-in zoom-in-95 duration-200 relative text-center">
            <button
              onClick={() => setShowFeedbackPrompt(false)}
              className="absolute top-4 right-4 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 border border-slate-200 dark:border-slate-700 rounded-full flex items-center justify-center mx-auto mb-5">
              <MessageSquare className="w-8 h-8 text-slate-700 dark:text-slate-300" />
            </div>

            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
              Enjoying ApplyRight?
            </h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-6 leading-relaxed">
              Your CV is ready! We'd love to hear how your experience was. Your feedback helps us
              improve.
            </p>

            <div className="space-y-3">
              <button
                onClick={() => {
                  setShowFeedbackPrompt(false);
                  window.open('/feedback', '_blank');
                }}
                className="w-full py-3 bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 transition-all rounded-xl font-bold flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Give Feedback
              </button>
              <button
                onClick={() => setShowFeedbackPrompt(false)}
                className="w-full py-3 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 font-medium text-sm transition-colors"
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* No app Navbar here. CV Studio is a workspace surface (/resume is in
        WORKSPACE_PREFIXES), so Home, the CV list and the account row all live in the
        sidebar the header's toggle opens — a second bar above the studio's own header was
        two navigations stacked, saying different things about where you are. The locked
        "draft incomplete" screen further up KEEPS its Navbar: it renders no sidebar, so
        that bar is the only way off it.

        Portaled to the body, so where it sits in this tree doesn't matter — but it is
        deliberately outside the immersive guard: dismissing fullscreen is not the same
        gesture as closing the sidebar, and one shouldn't strand the other. */}
      {!embedded && sidebar}

      {/* Page header — gives job context, back button, and tab toggle. */}
      {!immersive && (
        <div className="relative h-14 flex items-center justify-end gap-3 px-4 md:px-6 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
          {/* mr-auto, not a flex order change: the row is justify-end with an absolutely
              centred title, and this is the least invasive way to pin one control left
              without disturbing either. */}
          {/* openCvList, not openSidebar: opening one sheet closes the other. */}
          {!embedded && <SidebarToggle onClick={openCvList} className="mr-auto -ml-1" />}

          {/* CENTER: the page-length coach (a draft) or the job title beside it (an
              application). A DRAFT SHOWS NO NAME HERE: you arrived by picking this CV out
              of the recents rail, which shows its name and is where it is renamed, so the
              header was repeating the label you had just read — and "Untitled draft", the
              commonest case, named nothing at all. */}
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 max-w-[calc(100%-9rem)] lg:max-w-[calc(100%-26rem)]">
            {!isDraftMode && (
              <h1 className="font-heading text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {application?.jobId?.title || application?.jobTitle || 'Untitled role'}
                {(application?.jobId?.company || application?.jobCompany) && (
                  <span className="text-slate-500 dark:text-slate-400 font-normal">
                    {' '}
                    at {application?.jobId?.company || application?.jobCompany}
                  </span>
                )}
              </h1>
            )}
            {/* Live page-length coach — tappable badge with layout trims (resume
                only); a plain PDF·paper chip on the cover-letter tab. */}
            <LengthCoach
              onFitOnePage={handleFitOnePage}
              pageCount={pageCount}
              paperLabel={paperLabel}
              design={design}
              setDesign={setDesign}
              activeTab={activeTab}
              onShortenSummary={() => setShowSummaryTrim(true)}
              canTrimSummary={!!currentSummary}
              onTrimRoles={
                isDraftMode
                  ? openRoleTrim
                  : () => navigate(`/cv-builder/${builderId}/history?trim=1`)
              }
              canTrimRoles={!!builderId}
            />
            {/* The language this CV is written in. Only editable on a draft — an
                Application inherits the language of the CV it came from. */}
            {isDraftMode && activeTab === 'resume' && (
              <CvLanguageToggle
                compact
                draftId={id}
                value={application?.outputLang}
                onChange={(next) => setApplication((a) => ({ ...a, outputLang: next }))}
                className="hidden sm:flex"
              />
            )}
          </div>

          {/* RIGHT: tab toggle (non-draft) + desktop actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Templates & design. It used to live in the phone's bottom action bar,
                beside Download and Edit — two commitments and a way to browse, given
                equal weight at the bottom of the screen. Up here it ends the header the
                way the sidebar toggle begins it, leaving the page indicator alone in the
                middle. Only when the panel is NOT already an inline column: at ≥1024px
                it is permanently on screen and a button to open it opens nothing. */}
            {/* The way back to the chat: the drawer no longer carries page links. */}
            {!embedded && (
              <button
                type="button"
                onClick={() => navigate('/aria-studio')}
                aria-label={t('workspace.backToChat')}
                title={t('workspace.backToChat')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <MessageCircle className="w-[18px] h-[18px]" />
              </button>
            )}
            {!railInline && (
              <button
                type="button"
                onClick={openDesign}
                aria-haspopup="dialog"
                aria-expanded={designOverlay}
                aria-label={t('cvStudio.designPanel.label')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Palette className="w-[18px] h-[18px]" />
              </button>
            )}
            {/* Resume / Cover Letter tab toggle — single source of truth in the
            header for all screen sizes. Labels collapse to "CV"/"Letter" on
            phones to keep the row compact alongside the back button + title.
            The dedicated 52px mobile tab strip we used to render below the
            header was eating into the CV preview height — gone now. */}
            {!isDraftMode && (
              <div className="flex border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('resume')}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    activeTab === 'resume'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span className="sm:hidden">CV</span>
                  <span className="hidden sm:inline">Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cover-letter')}
                  className={`px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                    activeTab === 'cover-letter'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span className="sm:hidden">Letter</span>
                  <span className="hidden sm:inline">Cover Letter</span>
                </button>
              </div>
            )}
            {/* Desktop primary actions — the mobile action bar is the phone equivalent. */}
            <div className="hidden lg:flex items-center gap-2 shrink-0">
              {/* Edit is a CHOICE OF PLACE, not a single destination: this CV lives in
                  Aria or in the builder, and only that one can edit it. Both are drawn
                  so the other surface is named rather than merely missing. */}
              <EditOriginMenu
                origin={editOrigin}
                onEditWithAria={openEditWithAria}
                onEditInBuilder={openEditInBuilder}
                triggerClassName="inline-flex items-center gap-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-sm px-3 py-1.5 rounded-lg transition-colors"
              />
              {/* Download → PDF or Word (.docx). Same paywall/unlock gating. */}
              <div className="relative">
                <button
                  type="button"
                  disabled={isDownloading || isDownloadingDocx}
                  onClick={() => setDownloadMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={downloadMenuOpen}
                  className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 disabled:opacity-50 disabled:cursor-wait text-white font-semibold text-sm px-3.5 py-1.5 rounded-lg shadow-sm transition-colors"
                >
                  {isDownloading || isDownloadingDocx ? (
                    <AriaLoader inline tone="mono" size={16} label="" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{`Download ${activeTab === 'resume' ? 'CV' : 'Letter'}`}</span>
                  <DownloadPassPill passes={downloadPasses} />
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {downloadMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setDownloadMenuOpen(false)}
                      aria-hidden="true"
                    />
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-2 z-50 w-60 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1"
                    >
                      <DownloadPassHeader passes={downloadPasses} />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isDownloading}
                        onClick={() => {
                          setDownloadMenuOpen(false);
                          handleDownloadClick();
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-wait transition-colors"
                      >
                        {isDownloading ? (
                          <AriaLoader
                            inline
                            tone="mono"
                            size={16}
                            label="Preparing your download…"
                          />
                        ) : (
                          <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isDownloadingDocx}
                        onClick={() => {
                          setDownloadMenuOpen(false);
                          handleDownloadClick('docx');
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-wait transition-colors"
                      >
                        {isDownloadingDocx ? (
                          <AriaLoader
                            inline
                            tone="mono"
                            size={16}
                            label="Preparing your download…"
                          />
                        ) : (
                          <FileType className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        )}
                        <span>Download Word (.docx)</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {!immersive && !advisoryDismissed && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 py-2.5 flex items-start gap-2.5 text-slate-600 dark:text-slate-300 shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500 dark:text-amber-300" />
          <p className="text-[12px] sm:text-[13px] leading-snug flex-1">
            AI can introduce inaccuracies. Review every claim against your real experience and edit
            anything that overstates what you did — before you download, print, or submit.
          </p>
          <button
            type="button"
            onClick={dismissAdvisory}
            aria-label="Dismiss"
            className="p-1 -m-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile: no internal overflow — let the page document scroll naturally
          so users always reach the bottom regardless of zoom. Desktop keeps
          the fixed-viewport split with each pane scrolling independently. */}
      <div className="flex-1 flex flex-col lg:flex-row-reverse lg:min-h-0 lg:overflow-hidden">
        {/* LEFT: Document Preview Area */}
        <div className="flex-1 overflow-x-auto custom-scrollbar p-4 pb-20 md:p-8 lg:pb-8 flex justify-center bg-[#f9f9f9] dark:bg-slate-950 relative min-h-[80vh] lg:min-h-0 lg:overflow-y-auto">
          {/* Zoom + view controls — collapses to a single icon on demand */}
          <motion.div
            layout
            transition={{ type: 'spring', duration: 0.35, bounce: 0.15 }}
            className="fixed bottom-20 lg:bottom-8 left-1/2 -translate-x-1/2 lg:left-[calc(50%+12rem)] z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl rounded-full flex items-center overflow-hidden"
          >
            <AnimatePresence mode="wait" initial={false}>
              {controlsExpanded ? (
                <motion.div
                  key="expanded"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center gap-1 p-1.5"
                >
                  <button
                    onClick={handleZoomOut}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
                    title="Zoom Out"
                  >
                    <ZoomOut size={18} />
                  </button>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-12 text-center tabular-nums">
                    {Math.round(scale * 100)}%
                  </span>
                  <button
                    onClick={handleZoomIn}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
                    title="Zoom In"
                  >
                    <ZoomIn size={18} />
                  </button>
                  <span
                    className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5"
                    aria-hidden="true"
                  />
                  <button
                    onClick={handleFit}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
                    title="Fit to screen"
                  >
                    <Maximize2 size={16} />
                  </button>
                  <span
                    className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5"
                    aria-hidden="true"
                  />
                  <button
                    onClick={toggleImmersive}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
                    title={immersive ? 'Exit fullscreen' : 'Fullscreen CV'}
                    aria-label={immersive ? 'Exit fullscreen' : 'Fullscreen CV'}
                  >
                    {immersive ? <Shrink size={16} /> : <Expand size={16} />}
                  </button>
                  <span
                    className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5"
                    aria-hidden="true"
                  />
                  <button
                    onClick={() => setControlsExpanded(false)}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                    title="Collapse controls"
                    aria-label="Collapse controls"
                  >
                    <X size={16} />
                  </button>
                </motion.div>
              ) : (
                <motion.button
                  key="collapsed"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => setControlsExpanded(true)}
                  className="p-3 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full text-slate-600 dark:text-slate-300 transition-colors"
                  aria-label="Open controls"
                  title="Open controls"
                >
                  <SlidersHorizontal size={18} />
                </motion.button>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Wrapper for Layout Sizing — height tracks the actual rendered
              content (resume or cover letter) so multi-page documents fully
              scroll into view at any zoom. Falls back to one A4 page until
              the ResizeObserver delivers its first measurement. */}
          <div
            className="shrink-0 transition-[width,height] duration-200 origin-top"
            style={{
              width: `calc(${paperWidth} * ${scale})`,
              height: contentHeight
                ? `${Math.max(contentHeight, rawPageHeightPx) * scale}px`
                : `calc(${paperHeight} * ${scale})`,
            }}
          >
            {/* Section spacing. Deliberately a <style> here and not a block in
                index.css: the PDF's head loads the Tailwind v3 CDN and NOTHING else, so a
                rule that lives only in the app stylesheet looks right on screen and does
                nothing in the downloaded file. lib/cvDownload injects this exact string. */}
            <style>{CV_DESIGN_CSS}</style>
            <div
              ref={previewContentRef}
              id="resume-content"
              // No `bg-white` class — the page's colour is the inline backgroundColor
              // below (paperColor). The class was dead (inline wins) but read as if the
              // page were always white, which is the belief this whole fix removed.
              className={`cv-template-container shadow-2xl mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative transition-transform select-none ${
                activeTab === 'resume' && sidebarFill(templateId) ? 'cv-continuous-sidebar' : ''
              } ${
                // Section spacing is the one control that cannot be a variable — it lives
                // as Tailwind classes inside all nineteen templates, so an id-scoped rule
                // is what reaches it (lib/cvDesignCss). Resume only: the cover letter is
                // not what the Design tab is describing.
                activeTab === 'resume' ? designClassName(design) : ''
              }`}
              style={{
                width: paperWidth,
                minWidth: paperWidth,
                minHeight: paperHeight,
                // The page takes the template's paper colour. This used to be a ternary
                // naming two of the four tinted templates from memory, so Modern
                // Professional and Operations Blueprint got a white page under their
                // warm content — a hard colour break wherever the CV ran short of the
                // full A4 height. paperColor reads it off the template's own entry,
                // and groundColor lets the user override it where that is allowed.
                backgroundColor: groundColor(templateId, design.ground),
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                // Copy-protection: block long-press callout / drag-to-save on mobile.
                WebkitTouchCallout: 'none',
                // EVERY design-tab control, from the one mapping in lib/cvDesignVars.
                // Set here on #resume-content — the node the PDF clones — so the download
                // inherits all of it without a second code path, and shared with the
                // Studio's print surface and the fit engine so those cannot drift from it.
                ...designVars(design, { templateId, paperWidth }),
              }}
              onContextMenu={(e) => e.preventDefault()}
              onCopy={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
              onDragStart={(e) => e.preventDefault()}
            >
              {/* Blur + "Content hidden" cover while the tab is hidden/unfocused. */}
              <ScreenshotCover show={screenshotObscured} />

              {/* Full-page sidebar fill — out-of-flow (absolute), so it contributes
                  nothing to templateContentRef's offsetHeight and can't affect the
                  LengthCoach page-count measurement. The template's own sidebar
                  paints over this in the content region; below the content, only
                  this layer shows, reaching the page bottom. */}
              {activeTab === 'resume' && sidebarFill(templateId) && (
                <div
                  aria-hidden="true"
                  className={`absolute inset-y-0 ${sidebarFill(templateId).className}`}
                  style={{
                    [sidebarFill(templateId).side]: 0,
                    width: sidebarFill(templateId).width,
                    zIndex: 0,
                  }}
                />
              )}

              {/* Tab Switcher inside the paper (optional) or floating above? Let's put it floating above in the layout or switch the content */}

              <div ref={templateContentRef} style={{ position: 'relative', zIndex: 1 }}>
                {/* TEXT SIZE — `zoom`, never `transform: scale()`. Zoom changes the LAYOUT
                    box, so the parent above (the node measured for the page count) sees the
                    scaled height. A transform would look identical on screen and silently
                    make every page count wrong, which is worse than having no control.
              
                    The wrapper is INSIDE the measured node on purpose: an element reports
                    its own offsetHeight in its own zoomed coordinate space, and the two
                    Chrome implementations of zoom disagree about that. A zoom:1 parent
                    holding a zoomed child has no such ambiguity.
              
                    Undefined on sidebar templates — the print clone pins their sidebar with
                    `position: fixed`, and a zoomed ancestor of a fixed element would fail
                    only in the PDF. */}
                <div style={typeScaleStyle(templateId)}>
                  {activeTab === 'resume' ? (
                    /* RESUME TEMPLATE RENDER */
                    templateId === 'modern' ? (
                      <ModernCleanTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'modern-professional' ? (
                      <ModernProfessionalTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'ats-clean' ? (
                      <ATSCleanTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'student-ats' ? (
                      <StudentATSTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'minimal' ? (
                      <MinimalistTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'minimal-serif' ? (
                      <MinimalistSerifTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'minimal-grid' ? (
                      <MinimalistGridTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'minimal-mono' ? (
                      <MinimalistMonoTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'creative' ? (
                      <CreativePortfolioTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'executive' ? (
                      <ExecutiveLeadTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'tech' ? (
                      <TechStackTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'swiss' ? (
                      <SwissModernTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'luxury' ? (
                      <ElegantLuxuryTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'luxury-royal' ? (
                      <LuxuryRoyalTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'luxury-chic' ? (
                      <LuxuryChicTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'luxury-classic' ? (
                      <LuxuryClassicTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'luxury-gold' ? (
                      <LuxuryGoldTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'executive-board' ? (
                      <ExecutiveBoardTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'executive-strategy' ? (
                      <ExecutiveStrategyTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'executive-corporate' ? (
                      <ExecutiveCorporateTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'tech-devops' ? (
                      <TechDevOpsTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'tech-silicon' ? (
                      <TechSiliconTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'tech-google' ? (
                      <TechGoogleTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'executive-energy' ? (
                      <ExecutiveEnergyTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'operations-blueprint' ? (
                      <OperationsBlueprintTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'applyright-navy' ? (
                      <ApplyRightNavyTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'applyright-mono' ? (
                      <ApplyRightMonoTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'applyright-band' ? (
                      <ApplyRightBandTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'applyright-band-twin' ? (
                      <ApplyRightBandTwinTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'energy-slb' ? (
                      <EnergySLBTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'energy-total' ? (
                      <EnergyTotalTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'energy-seplat' ? (
                      <EnergySeplatTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'energy-halliburton' ? (
                      <EnergyHalliburtonTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'energy-nlng' ? (
                      <EnergyNLNGTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'the-profile' ? (
                      <TheProfileTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'the-ascent' ? (
                      <TheAscentTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'slate-timeline' ? (
                      <SlateTimelineTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'navy-portrait' ? (
                      <NavyPortraitTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'angular-corporate' ? (
                      <AngularCorporateTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : templateId === 'sales-sidebar' ? (
                      <SalesSidebarTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    ) : (
                      /* Unknown/legacy templateId → safe ATS-clean default so saved
                       CVs referencing a no-longer-offered template still render. */
                      <ATSCleanTemplate
                        markdown={localizedCV}
                        userProfile={mergedUserProfile || userProfile}
                      />
                    )
                  ) : (
                    /* COVER LETTER RENDER */
                    <div id="cover-letter-content" className="bg-white min-h-screen">
                      <div className="p-12">
                        <div className="mb-8 border-b border-slate-200 pb-6">
                          {/* Simple Header for Cover Letter */}
                          <h1 className="text-3xl font-bold text-slate-900 mb-2">
                            {mergedUserProfile?.firstName
                              ? [
                                  mergedUserProfile.firstName,
                                  mergedUserProfile.otherName,
                                  mergedUserProfile.lastName,
                                ]
                                  .filter(Boolean)
                                  .join(' ')
                              : 'Your Name'}
                          </h1>
                          <div className="text-sm text-slate-500 flex flex-wrap gap-4">
                            {mergedUserProfile?.email && <span>{mergedUserProfile.email}</span>}
                            {mergedUserProfile?.phone && <span>{mergedUserProfile.phone}</span>}
                          </div>
                        </div>
                        {application.coverLetter ? (
                          <ReactMarkdown
                            components={{
                              h1: ({ node, ...props }) => (
                                <h1 className="text-xl font-bold mb-4 text-slate-900" {...props} />
                              ),
                              h2: ({ node, ...props }) => (
                                <h2
                                  className="text-lg font-semibold mb-3 mt-4 text-slate-800"
                                  {...props}
                                />
                              ),
                              p: ({ node, ...props }) => (
                                <p
                                  className="mb-4 text-slate-700 leading-relaxed whitespace-pre-line text-base font-serif"
                                  {...props}
                                />
                              ),
                            }}
                          >
                            {application.coverLetter}
                          </ReactMarkdown>
                        ) : (
                          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
                            <Mail className="w-10 h-10 mb-3 text-slate-300" />
                            <p className="font-medium text-slate-500">
                              Cover letter not yet generated.
                            </p>
                            <p className="text-sm mt-1">
                              Generate one from the Dashboard to see it here.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile sticky action bar — surfaces Download + Edit directly so users
            don't need to discover the sidebar to find the primary actions. The
            "More" button opens the existing sidebar drawer for templates etc.
            Hidden in fullscreen so the CV truly fills the screen. */}
        {!immersive && (
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-[0_-4px_20px_rgba(0,0,0,0.1)] px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDownloadSheetOpen(true)}
              aria-haspopup="menu"
              aria-expanded={downloadSheetOpen}
              className="flex-1 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-white font-semibold text-sm px-4 py-2.5 rounded-lg flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              {isDownloading || isDownloadingDocx ? (
                <AriaLoader inline tone="mono" size={16} label="" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {isDownloading || isDownloadingDocx
                  ? 'Working…'
                  : `Download ${activeTab === 'resume' ? 'CV' : 'Letter'}`}
              </span>
              {!(isDownloading || isDownloadingDocx) && (
                <DownloadPassPill passes={downloadPasses} />
              )}
              {downloadSheetOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            {/* Same menu, presented as a sheet — matching Download beside it rather than
                dropping a popover off the bottom edge of a phone. */}
            <EditOriginMenu
              presentation="sheet"
              origin={editOrigin}
              onEditWithAria={openEditWithAria}
              onEditInBuilder={openEditInBuilder}
              triggerClassName="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-sm px-3 py-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all"
            />
          </div>
        )}

        {/* Mobile download chooser bottom sheet — mirrors the desktop PDF/Word
            split menu. Gating lives inside the handlers, not here. */}
        {downloadSheetOpen && (
          <>
            <div
              className="lg:hidden fixed inset-0 bg-black/40 z-50"
              onClick={() => setDownloadSheetOpen(false)}
              aria-hidden="true"
            />
            <div
              role="menu"
              className="lg:hidden fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_-4px_20px_rgba(0,0,0,0.15)] pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
              <DownloadPassHeader passes={downloadPasses} sheet />
              <button
                type="button"
                role="menuitem"
                disabled={isDownloading}
                onClick={() => {
                  setDownloadSheetOpen(false);
                  handleDownloadClick();
                }}
                className="flex w-full items-center gap-3 px-5 py-3.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-wait transition-colors"
              >
                {isDownloading ? (
                  <AriaLoader inline tone="mono" size={16} label="Preparing your download…" />
                ) : (
                  <FileText className="w-5 h-5 text-rose-500 shrink-0" />
                )}
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={isDownloadingDocx}
                onClick={() => {
                  setDownloadSheetOpen(false);
                  handleDownloadClick('docx');
                }}
                className="flex w-full items-center gap-3 px-5 py-3.5 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-wait transition-colors"
              >
                {isDownloadingDocx ? (
                  <AriaLoader inline tone="mono" size={16} label="Preparing your download…" />
                ) : (
                  <FileType className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                <span>Download Word (.docx)</span>
              </button>
            </div>
          </>
        )}

        {/* The design panel, in whichever home this width has for it.
            CONDITIONALLY MOUNTED, not CSS-hidden: below the breakpoint it renders inside
            StudioOverlay, which portals to the body, traps focus and pushes a history
            entry. Kept mounted-but-hidden on a desktop it would quietly steal Tab and
            eat a back press on a page that shows no sheet at all. */}
        {railInline ? (
          <div className="relative z-20 w-96 h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-xl">
            <StudioDesignRail {...railProps} />
          </div>
        ) : (
          <StudioOverlay
            open={designOverlay}
            onClose={closeDesign}
            side="right"
            label={t('cvStudio.designPanel.label')}
          >
            {/* The sheet is FULL WIDTH on a phone, so there is no scrim left to tap —
                StudioOverlay says so itself. This ✕ and the back button are the way out,
                which is why the shell deliberately renders no chrome of its own. */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                {t('cvStudio.designPanel.label')}
              </span>
              <button
                type="button"
                onClick={closeDesign}
                aria-label={t('common.close')}
                className="-mr-2 rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 dark:text-slate-500 dark:hover:bg-slate-800"
              >
                <X size={20} />
              </button>
            </div>
            <StudioDesignRail {...railProps} onClose={closeDesign} />
          </StudioOverlay>
        )}
      </div>
    </div>
  );
};

export default ResumeReview;
