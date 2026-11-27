import React, { useState, useEffect } from 'react';
import {
  FileText, Upload, ZoomIn, ZoomOut, RotateCcw, ChevronLeft, ChevronRight,
  CheckCircle2, AlertTriangle, ShieldAlert, FileCheck2, Sparkles, Download,
  ClipboardPlus, Edit3, Lock, Loader2, Eye
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext';
import {
  createDemoMedicalDocument,
  createTasksFromDocument,
  downloadDocumentSummaryMarkdown,
  updateDocumentReview,
  uploadMedicalDocuments,
} from '../../api/aiCareClient';

const DOC_TYPE_LABELS = {
  laboratory_report: { hi: 'प्रयोगशाला रिपोर्ट (Lab Report)', en: 'Laboratory Report' },
  prescription: { hi: 'चिकित्सक पर्चा (Prescription)', en: 'Prescription (As Written)' },
  discharge_summary: { hi: 'डिस्चार्ज सारांश (Discharge Summary)', en: 'Discharge Summary' },
  doctors_note: { hi: 'डॉक्टर नोट (Doctor Note)', en: "Doctor's Note" },
  imaging_report: { hi: 'इमेजिंग रिपोर्ट (Imaging)', en: 'Imaging Report' },
  general_health_document: { hi: 'सामान्य स्वास्थ्य दस्तावेज़', en: 'General Health Document' },
  uncertain: { hi: 'अनिश्चित प्रकार (सत्यापन आवश्यक)', en: 'Uncertain Classification — Verify' },
};

const STAGE_LABELS = {
  document_uploaded: { hi: 'दस्तावेज़ अपलोड हुआ', en: 'Document Uploaded' },
  validating_file: { hi: 'फ़ाइल जांच व सुरक्षा सत्यापन', en: 'File Validation' },
  processing_document: { hi: 'पृष्ठ और पूर्वावलोकन निर्माण', en: 'Processing Pages' },
  extracting_text: { hi: 'टेक्स्ट एवं स्थानीय OCR निष्कर्षण', en: 'OCR & Text Extraction' },
  classifying_document: { hi: 'दस्तावेज़ वर्गीकरण (OpenRouter)', en: 'Classification (OpenRouter)' },
  extracting_structured_info: { hi: 'संरचित जानकारी और पृष्ठ संदर्भ', en: 'Structured Extraction' },
  reviewing_uncertainties: { hi: 'अनिश्चितता व स्रोत सत्यापन', en: 'Uncertainty & Provenance Check' },
  preparing_summary: { hi: 'सरल भाषा सारांश तैयार करना', en: 'Simple-Language Explanation' },
  proposing_actions: { hi: 'अनुसरण कार्य प्रस्ताव', en: 'Proposing Follow-Up Actions' },
};

export default function DocumentIntelligenceWorkspace({
  sessionId,
  documents = [],
  openrouterStatus,
  onStateUpdated,
  onOpenSettings,
  onGoToCoordinator,
}) {
  const { l } = useLanguage();
  const [selectedDocId, setSelectedDocId] = useState(documents[0]?.doc_id || null);
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [showRawText, setShowRawText] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [creatingTasks, setCreatingTasks] = useState(false);
  const [selectedTaskIndices, setSelectedTaskIndices] = useState([]);
  const [editingFields, setEditingFields] = useState([]);
  const [isEditingMode, setIsEditingMode] = useState(false);

  const activeDoc = documents.find((d) => d.doc_id === selectedDocId) || documents[0] || null;

  useEffect(() => {
    if (documents.length > 0 && !documents.some((d) => d.doc_id === selectedDocId)) {
      setSelectedDocId(documents[0].doc_id);
    }
  }, [documents, selectedDocId]);

  const activeDocId = activeDoc?.doc_id || null;
  const activeExtractedFields = activeDoc?.extracted_fields;
  const activeProposedTasks = activeDoc?.proposed_tasks;

  useEffect(() => {
    setPageIdx(0);
    setZoom(1);
    setIsEditingMode(false);
  }, [activeDocId]);

  useEffect(() => {
    setEditingFields(activeExtractedFields || []);
    setSelectedTaskIndices((activeProposedTasks || []).map((_, idx) => idx));
  }, [activeDocId, activeExtractedFields, activeProposedTasks]);

  const handleFileUpload = async (e) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setUploading(true);
    try {
      const res = await uploadMedicalDocuments(sessionId, fileList);
      if (res?.latest_document?.doc_id) {
        setSelectedDocId(res.latest_document.doc_id);
      }
      await onStateUpdated?.();
      if (res?.latest_document?.pipeline_status === 'awaiting_openrouter_config') {
        toast(l('OCR पूर्ण हुआ। AI विश्लेषण हेतु OpenRouter कुंजी जोड़ें।', 'Local OCR extracted text. Configure OpenRouter key for AI structuring.'), { icon: '🔑' });
      } else if (res?.latest_document?.pipeline_status === 'openrouter_error') {
        toast.error(res.latest_document.error || 'OpenRouter error');
      } else {
        toast.success(l('दस्तावेज़ सफलतापूर्वक विश्लेषित हुआ!', 'Document processed cleanly — review & confirm below.'));
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('दस्तावेज़ अपलोड विफल रहा।', 'Document upload validation failed.'));
    } finally {
      setUploading(false);
    }
  };

  const handleLoadDemoDoc = async (scenario) => {
    setUploading(true);
    try {
      const res = await createDemoMedicalDocument(sessionId, scenario);
      if (res?.document?.doc_id) {
        setSelectedDocId(res.document.doc_id);
      }
      await onStateUpdated?.(res?.state);
      toast.success(l('सिंथेटिक डेमो दस्तावेज़ लोड हुआ।', 'Synthetic Demo A document loaded & verified.'));
    } catch {
      toast.error(l('डेमो लोड करने में त्रुटि।', 'Failed to load demo document.'));
    } finally {
      setUploading(false);
    }
  };

  const handleFieldEditChange = (idx, key, val) => {
    setEditingFields((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [key]: val, uncertainty_flag: false } : item))
    );
  };

  const handleConfirmReview = async () => {
    if (!activeDoc) return;
    setConfirming(true);
    try {
      const res = await updateDocumentReview(activeDoc.doc_id, {
        session_id: sessionId,
        extracted_fields: editingFields,
        uncertainties_resolved: activeDoc.uncertainties || [],
        user_confirmed: true,
        summary_approved: true,
      });
      setIsEditingMode(false);
      await onStateUpdated?.(res?.state);
      toast.success(l('निष्कर्ष व सारांश उपयोगकर्ता द्वारा स्वीकृत।', 'Extracted fields and summary confirmed!'));
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save confirmation.');
    } finally {
      setConfirming(false);
    }
  };

  const handleCreateTasks = async () => {
    if (!activeDoc || selectedTaskIndices.length === 0) return;
    setCreatingTasks(true);
    try {
      const res = await createTasksFromDocument(activeDoc.doc_id, {
        session_id: sessionId,
        selected_task_indices: selectedTaskIndices,
      });
      await onStateUpdated?.(res?.state);
      toast.success(l('दस्तावेज़ से अनुसरण कार्य केयर कोऑर्डिनेटर में जोड़े गए।', 'Follow-up tasks created in Care Coordinator!'));
      onGoToCoordinator?.();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create tasks.');
    } finally {
      setCreatingTasks(false);
    }
  };

  const pages = activeDoc?.pages || [];
  const currentPage = pages[pageIdx] || pages[0] || null;
  const docTypeInfo = DOC_TYPE_LABELS[activeDoc?.document_type] || DOC_TYPE_LABELS.uncertain;
  const summary = activeDoc?.summary || {};
  const proposedTasks = activeDoc?.proposed_tasks || [];

  return (
    <div className="space-y-6">
      {/* Top Upload & Demo A Control Bar */}
      <section className="clean-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
              <FileText className="w-3.5 h-3.5" />
              <span>Feature 1 • Medical Document Intelligence Agent</span>
            </span>
            <h2 className="font-serif font-bold text-xl text-primary">
              {l('चिकित्सा दस्तावेज़ विश्लेषण और सत्यापन', 'Multimodal Medical Document Intelligence')}
            </h2>
            <p className="text-xs sm:text-sm text-secondary max-w-3xl">
              {l(
                'PDF, JPG, JPEG या PNG लैब रिपोर्ट, पर्चा या डिस्चार्ज सारांश अपलोड करें। स्थानीय OCR व OpenRouter से सटीक पृष्ठ संदर्भ सहित सरल व्याख्या प्राप्त करें।',
                'Upload PDF, JPG, JPEG, or PNG lab reports, prescriptions, or discharge summaries. Local RapidOCR/PDF extraction + OpenRouter interpretation with source provenance and uncertainty flags.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="btn-primary min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{uploading ? l('प्रोसेसिंग जारी...', 'Processing...') : l('दस्तावेज़ अपलोड करें (PDF/Image)', 'Upload PDF / Image')}</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                multiple
                onChange={handleFileUpload}
                disabled={uploading}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => handleLoadDemoDoc('lab_report')}
              disabled={uploading}
              className="btn-secondary min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-terracotta" />
              <span>{l('डेमो A: लैब रिपोर्ट', 'Demo A: Sample Lab Report')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleLoadDemoDoc('prescription')}
              disabled={uploading}
              className="btn-secondary min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-forest dark:text-sage" />
              <span>{l('डेमो A: पर्चा नमूना', 'Demo A: Sample Prescription')}</span>
            </button>
          </div>
        </div>

        {/* Data Handling & OpenRouter Notice */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-secondary/75 border border-border-subtle text-xs text-secondary">
          <span className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
            <span>
              {openrouterStatus?.configured
                ? l(
                    `स्थानीय फ़ाइल जांच व OCR सर्वर पर सुरक्षित है; केवल आपकी सत्यापित OpenRouter कुंजी (${openrouterStatus.selected_model}) को विश्लेषण हेतु भेजा जाता है।`,
                    `Local validation & OCR run on-server; extracted pages are sent strictly to your configured OpenRouter key (${openrouterStatus.selected_model}).`
                  )
                : l(
                    'स्थानीय OCR व PDF निष्कर्षण बिना कुंजी के चलता है; AI संरचित व्याख्या के लिए OpenRouter कुंजी जोड़ें या Demo A आज़माएं।',
                    'Local OCR & PDF rendering run without any cloud calls. Configure OpenRouter key for AI structuring or try Demo A.'
                  )}
            </span>
          </span>
          {!openrouterStatus?.configured && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-bold text-forest dark:text-sage hover:underline cursor-pointer shrink-0"
            >
              {l('OpenRouter सेट करें →', 'Configure OpenRouter →')}
            </button>
          )}
        </div>

        {/* Document Switcher Strip */}
        {documents.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pt-1 pb-0.5">
            {documents.map((d) => {
              const active = d.doc_id === activeDoc?.doc_id;
              return (
                <button
                  key={d.doc_id}
                  type="button"
                  onClick={() => setSelectedDocId(d.doc_id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-forest text-white border-forest'
                      : 'bg-surface text-secondary border-border-subtle hover:border-forest'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{d.filename}</span>
                  {d.is_demo && (
                    <span className="px-1.5 py-0.2 rounded bg-terracotta text-white text-[10px]">DEMO</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Dual-Panel Document Workspace */}
      {!activeDoc ? (
        <div className="clean-card p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-muted mx-auto" />
          <h3 className="font-serif font-bold text-lg text-primary">
            {l('अभी कोई दस्तावेज़ अपलोड नहीं हुआ है', 'No Medical Document Uploaded Yet')}
          </h3>
          <p className="text-xs sm:text-sm text-secondary max-w-lg mx-auto">
            {l(
              'ऊपर "दस्तावेज़ अपलोड करें" से PDF या फोटो चुनें, या लाइव प्रस्तुति के लिए "Demo A" नमूना लोड करें।',
              'Choose a PDF, JPG, or PNG file above — or click "Demo A: Sample Lab Report" for an instant presentation walkthrough.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* ── LEFT PANEL: PREVIEW, THUMBNAILS, PAGE NAV & ZOOM ── */}
          <div className="lg:col-span-5 clean-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-primary truncate">{activeDoc.filename}</h3>
                <p className="text-[11px] font-mono text-muted">
                  {activeDoc.file_type.toUpperCase()} • {Math.max(1, Math.round((activeDoc.file_size || 0) / 1024))} KB • Page {pageIdx + 1} / {pages.length || 1}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
                  aria-label="Zoom out"
                  className="p-2 rounded-lg bg-surface-secondary border border-border-subtle hover:border-forest cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-xs px-1.5 text-secondary">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}
                  aria-label="Zoom in"
                  className="p-2 rounded-lg bg-surface-secondary border border-border-subtle hover:border-forest cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset zoom"
                  className="p-2 rounded-lg bg-surface-secondary border border-border-subtle hover:border-forest cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Rendered Page Preview */}
            <div className="rounded-2xl bg-surface-secondary border border-border-subtle overflow-auto max-h-[470px] flex items-center justify-center p-2">
              {currentPage?.preview_data_url ? (
                <img
                  src={currentPage.preview_data_url}
                  alt={`${activeDoc.filename} page ${currentPage.page_number}`}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                  className="max-w-full rounded-lg shadow-xs transition-transform"
                />
              ) : (
                <div className="py-12 text-xs text-muted">Preview unavailable</div>
              )}
            </div>

            {/* Page Navigation & Thumbnails */}
            {pages.length > 1 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <button
                    type="button"
                    disabled={pageIdx === 0}
                    onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                    className="px-2.5 py-1 rounded-lg bg-surface-secondary border border-border-subtle disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="font-mono text-muted">Page {pageIdx + 1} of {pages.length}</span>
                  <button
                    type="button"
                    disabled={pageIdx >= pages.length - 1}
                    onClick={() => setPageIdx((p) => Math.min(pages.length - 1, p + 1))}
                    className="px-2.5 py-1 rounded-lg bg-surface-secondary border border-border-subtle disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {pages.map((pg, i) => (
                    <button
                      key={pg.page_number}
                      type="button"
                      onClick={() => setPageIdx(i)}
                      className={`p-1 rounded-lg border shrink-0 cursor-pointer ${
                        i === pageIdx ? 'border-forest ring-2 ring-forest/30' : 'border-border-subtle opacity-75'
                      }`}
                    >
                      {pg.thumbnail_data_url && (
                        <img src={pg.thumbnail_data_url} alt={`Thumb ${pg.page_number}`} className="w-14 h-16 object-cover rounded" />
                      )}
                      <span className="block text-[10px] font-mono text-center mt-0.5">P.{pg.page_number}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggle Local OCR / PDF Extracted Raw Text */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRawText((p) => !p)}
                className="text-xs font-bold text-forest dark:text-sage inline-flex items-center gap-1.5 hover:underline cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {showRawText
                    ? l('कच्चा OCR टेक्स्ट छिपाएं', 'Hide Raw OCR / PDF Text')
                    : l('कच्चा OCR / PDF टेक्स्ट देखें', 'Inspect Raw OCR / PDF Text')}
                </span>
              </button>
              {showRawText && currentPage && (
                <pre className="mt-2 p-3 rounded-xl bg-surface-secondary border border-border-subtle text-[11px] font-mono text-secondary whitespace-pre-wrap max-h-52 overflow-y-auto">
                  {currentPage.extracted_text || '[No readable text extracted on this page]'}
                </pre>
              )}
            </div>
          </div>

          {/* ── RIGHT PANEL: TRUTHFUL PIPELINE, STRUCTURED EXTRACTION, UNCERTAINTIES & ACTIONS ── */}
          <div className="lg:col-span-7 space-y-5">
            {/* Truthful Animated Processing Pipeline Card */}
            <div className="clean-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif font-bold text-base text-primary">
                  {l('दस्तावेज़ प्रोसेसिंग चरण (सत्यापित)', 'Truthful Document Pipeline Trace')}
                </h3>
                {activeDoc.is_demo && (
                  <span className="px-2.5 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border text-xs font-bold">
                    DEMO A • Synthetic Sample
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(activeDoc.pipeline_stages || []).map((st, idx) => {
                  const lbl = STAGE_LABELS[st.stage] || { hi: st.stage, en: st.stage };
                  const pill =
                    st.status === 'completed'
                      ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                      : st.status === 'failed' || st.status === 'blocked'
                      ? 'bg-tier-red-bg text-tier-red-text border-tier-red-border'
                      : 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border';
                  return (
                    <div key={`${st.stage}-${idx}`} className={`p-2.5 rounded-xl border text-xs space-y-0.5 ${pill}`}>
                      <div className="font-bold flex items-center justify-between gap-1">
                        <span>{idx + 1}. {l(lbl.hi, lbl.en)}</span>
                      </div>
                      <p className="text-[11px] opacity-90 line-clamp-2">{st.detail}</p>
                    </div>
                  );
                })}
              </div>

              {activeDoc.error && (
                <div className="p-3 rounded-xl bg-tier-red-bg border border-tier-red-border text-xs text-tier-red-text flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{activeDoc.error}</span>
                  </span>
                  {activeDoc.pipeline_status === 'awaiting_openrouter_config' && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="px-3 py-1 rounded-lg bg-[#B42824] text-white font-bold shrink-0 cursor-pointer"
                    >
                      Configure Key
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Document Category + Extracted Fields (With Review & Edit) */}
            <div className="clean-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold border border-border-subtle">
                      {l(docTypeInfo.hi, docTypeInfo.en)}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      Confidence: {Math.round((activeDoc.classification_confidence || 0) * 100)}%
                    </span>
                    {activeDoc.user_confirmed && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-tier-green-bg text-tier-green-text border border-tier-green-border text-xs font-bold">
                        <FileCheck2 className="w-3.5 h-3.5" /> Confirmed
                      </span>
                    )}
                  </div>
                  {summary.classification_reason && (
                    <p className="text-xs text-secondary">{summary.classification_reason}</p>
                  )}
                </div>

                {editingFields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsEditingMode((p) => !p)}
                    className="btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEditingMode ? l('संपादन बंद करें', 'Done Editing') : l('निष्कर्ष सुधारें', 'Edit Fields')}</span>
                  </button>
                )}
              </div>

              {/* Structured Extraction List */}
              {editingFields.length > 0 ? (
                <div className="space-y-2.5">
                  {editingFields.map((field, idx) => (
                    <div
                      key={idx}
                      className={`p-3.5 rounded-2xl border space-y-2 ${
                        field.uncertainty_flag
                          ? 'bg-tier-yellow-bg/35 border-tier-yellow-border'
                          : 'bg-surface-secondary/50 border-border-subtle'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <strong className="text-sm text-primary">{field.label}</strong>
                          <button
                            type="button"
                            onClick={() => setPageIdx(Math.max(0, (field.source_page || 1) - 1))}
                            className="px-2 py-0.5 rounded-md bg-surface border border-border-subtle text-[11px] font-mono text-forest dark:text-sage hover:underline cursor-pointer"
                          >
                            Page {field.source_page || 1}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-bold">
                          {field.verified_in_source_text ? (
                            <span className="text-tier-green-text">✓ Source Matched</span>
                          ) : (
                            <span className="text-tier-yellow-text">Verify Text</span>
                          )}
                          {field.uncertainty_flag && (
                            <span className="px-2 py-0.5 rounded-full bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border">
                              Needs Confirmation
                            </span>
                          )}
                        </div>
                      </div>

                      {isEditingMode ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={field.value || ''}
                            onChange={(e) => handleFieldEditChange(idx, 'value', e.target.value)}
                            placeholder="Extracted value"
                            className="px-2.5 py-1.5 rounded-lg border border-border-strong bg-surface text-xs"
                          />
                          <input
                            type="text"
                            value={field.unit || field.frequency || ''}
                            onChange={(e) => handleFieldEditChange(idx, field.field_group === 'medication' ? 'frequency' : 'unit', e.target.value)}
                            placeholder="Unit / Frequency"
                            className="px-2.5 py-1.5 rounded-lg border border-border-strong bg-surface text-xs"
                          />
                          <input
                            type="text"
                            value={field.reference_range || field.duration || ''}
                            onChange={(e) => handleFieldEditChange(idx, field.field_group === 'medication' ? 'duration' : 'reference_range', e.target.value)}
                            placeholder="Ref Range / Duration"
                            className="px-2.5 py-1.5 rounded-lg border border-border-strong bg-surface text-xs"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <div>
                            <span className="text-muted block text-[11px]">Extracted Value:</span>
                            <span className="font-mono font-bold text-primary">
                              {field.value} {field.unit}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted block text-[11px]">
                              {field.field_group === 'medication' ? 'Frequency & Duration:' : 'Reference Range:'}
                            </span>
                            <span className="text-secondary">
                              {field.field_group === 'medication'
                                ? `${field.frequency || 'Not written'} • ${field.duration || 'Not written'}`
                                : field.reference_range || 'Not documented in original'}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted block text-[11px]">Source Excerpt:</span>
                            <span className="italic text-secondary line-clamp-2">{field.source_excerpt || field.instructions || '—'}</span>
                          </div>
                        </div>
                      )}

                      {field.uncertainty_flag && field.uncertainty_reason && (
                        <p className="text-[11px] text-tier-yellow-text flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{field.uncertainty_reason}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted">No structured fields extracted yet.</p>
              )}

              {/* Highlighted Uncertainties */}
              {(activeDoc.uncertainties || []).length > 0 && (
                <div className="p-3.5 rounded-xl bg-tier-yellow-bg/45 border border-tier-yellow-border space-y-1.5 text-xs text-tier-yellow-text">
                  <strong className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{l('अनिश्चित व जाँचनीय बिंदु (कृपया सत्यापित करें):', 'Flagged Uncertainties — Confirm Before Proceeding:')}</span>
                  </strong>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {(activeDoc.uncertainties || []).map((u, i) => (
                      <li key={i}>{u}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Clear Distinction: Verified Document Facts vs Simple-Language Explanation */}
              {(summary.simple_explanation || (summary.facts_verified || []).length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2">
                  <div className="p-3.5 rounded-2xl bg-surface-secondary/75 border border-border-subtle space-y-1.5">
                    <p className="text-xs font-bold text-primary">
                      {l('1. दस्तावेज़ से सत्यापित तथ्य (Verified Facts)', '1. Document-Grounded Facts')}
                    </p>
                    <ul className="list-disc pl-4 text-xs text-secondary space-y-1">
                      {(summary.facts_verified || []).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-forest-subtle/60 border border-forest/20 space-y-1.5">
                    <p className="text-xs font-bold text-primary">
                      {l('2. सरल भाषा व्याख्या (AI Explanation)', '2. Simple-Language Explanation')}
                    </p>
                    <p className="text-xs text-secondary leading-relaxed">{summary.simple_explanation}</p>
                    <p className="text-[11px] font-semibold text-terracotta">{summary.safety_notice}</p>
                  </div>
                </div>
              )}

              {/* Doctor Questions */}
              {(summary.questions_for_doctor || []).length > 0 && (
                <div className="p-3.5 rounded-2xl bg-surface-secondary/60 border border-border-subtle space-y-1.5">
                  <p className="text-xs font-bold text-primary">
                    {l('डॉक्टर से पूछने योग्य प्रश्न (Doctor Visit Questions)', 'Suggested Questions for Your Doctor')}
                  </p>
                  <ul className="list-disc pl-5 text-xs text-secondary space-y-1">
                    {summary.questions_for_doctor.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Confirm Summary + Export Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={handleConfirmReview}
                  disabled={confirming}
                  className="btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {confirming
                      ? l('सहेजा जा रहा है...', 'Saving...')
                      : activeDoc.user_confirmed
                      ? l('सुधार सहेजें / पुनः स्वीकृत करें', 'Update & Confirm Review')
                      : l('तथ्य सत्यापित करें व सारांश स्वीकारें', 'Confirm Fields & Approve Summary')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadDocumentSummaryMarkdown(activeDoc)}
                  className="btn-secondary min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{l('सारांश डाउनलोड (.md)', 'Export Summary (.md)')}</span>
                </button>
              </div>
            </div>

            {/* Proposed Non-Medical Follow-up Tasks */}
            {proposedTasks.length > 0 && (
              <div className="clean-card p-5 space-y-3 border-2 border-forest/30 dark:border-sage/35">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif font-bold text-base text-primary">
                    {l('प्रस्तावित अनुसरण कार्य (केयर कोऑर्डिनेटर हेतु)', 'Proposed Non-Medical Follow-Up Tasks')}
                  </h3>
                  <span className="text-xs text-muted">Select tasks to queue for approval</span>
                </div>

                <div className="space-y-2">
                  {proposedTasks.map((pt, idx) => {
                    const checked = selectedTaskIndices.includes(idx);
                    return (
                      <label
                        key={idx}
                        className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-secondary/70 border border-border-subtle cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTaskIndices((prev) =>
                              prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
                            )
                          }
                          className="mt-0.5 accent-[#123B32]"
                        />
                        <div>
                          <strong className="text-primary block">{pt.title}</strong>
                          <span className="text-secondary">{pt.description}</span>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleCreateTasks}
                  disabled={creatingTasks || selectedTaskIndices.length === 0}
                  className="btn-primary min-h-[44px] px-5 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <ClipboardPlus className="w-4 h-4" />
                  <span>
                    {creatingTasks
                      ? l('कार्य बनाए जा रहे हैं...', 'Creating Tasks...')
                      : l(`चयनित कार्य बनाएं (${selectedTaskIndices.length})`, `Create Approved Follow-Up Tasks (${selectedTaskIndices.length})`)}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
