import React, { useState, useEffect } from 'react';
import {
  KeyRound, CheckCircle2, AlertTriangle, Trash2, RefreshCw,
  Shield, Cpu, Eye, Wrench, FileJson, Volume2, EyeOff, Eye as EyeIcon
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchOpenRouterModels,
  removeOpenRouterKey,
  saveOpenRouterConfig,
  testOpenRouterConnection,
} from '../../api/aiCareClient';

function CapBadge({ icon: Icon, label, supported }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
        supported
          ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
          : 'bg-surface-secondary text-muted border-border-subtle'
      }`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{label}: {supported ? 'Yes' : 'Fallback'}</span>
    </span>
  );
}

export default function OpenRouterConfigPanel({ openrouterStatus, onConfigUpdated }) {
  const { l } = useLanguage();
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [selectedModel, setSelectedModel] = useState(openrouterStatus?.selected_model || 'openai/gpt-4o-mini');
  const [customModel, setCustomModel] = useState('');
  const [models, setModels] = useState([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testOutcome, setTestOutcome] = useState(null);

  useEffect(() => {
    if (openrouterStatus?.selected_model) {
      setSelectedModel(openrouterStatus.selected_model);
    }
  }, [openrouterStatus?.selected_model]);

  useEffect(() => {
    fetchOpenRouterModels()
      .then((res) => {
        if (Array.isArray(res?.models)) setModels(res.models);
      })
      .catch(() => {});
  }, []);

  const effectiveModel = customModel.trim() || selectedModel;
  const activeCaps = openrouterStatus?.model_capabilities || {};
  const isConfigured = Boolean(openrouterStatus?.configured);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!apiKeyInput.trim() && !isConfigured) {
      toast.error(l('कृपया पहले अपना OpenRouter API कुंजी दर्ज करें।', 'Please enter your OpenRouter API key first.'));
      return;
    }
    setSaving(true);
    try {
      const next = await saveOpenRouterConfig({
        api_key: apiKeyInput.trim() || undefined,
        selected_model: effectiveModel,
      });
      setApiKeyInput('');
      setCustomModel('');
      onConfigUpdated?.(next);
      toast.success(
        l('OpenRouter सेटिंग्स एन्क्रिप्ट कर सहेजी गईं।', 'OpenRouter configuration encrypted and saved cleanly.')
      );
    } catch (err) {
      toast.error(err?.response?.data?.detail || l('सेटिंग्स सहेजने में त्रुटि।', 'Failed to save OpenRouter settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestOutcome(null);
    try {
      const res = await testOpenRouterConnection({
        api_key: apiKeyInput.trim() || undefined,
        selected_model: effectiveModel,
      });
      setTestOutcome(res);
      if (res.ok) {
        toast.success(res.message || 'OpenRouter connected!');
      } else {
        toast.error(res.message || 'OpenRouter test failed.');
      }
      const cfg = await saveOpenRouterConfig({ selected_model: effectiveModel }).catch(() => null);
      if (cfg) onConfigUpdated?.(cfg);
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Connection test failed.';
      setTestOutcome({ ok: false, message: msg });
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleRemove = async () => {
    setSaving(true);
    try {
      const next = await removeOpenRouterKey();
      setApiKeyInput('');
      setTestOutcome(null);
      onConfigUpdated?.(next);
      toast.success(l('OpenRouter कुंजी हटाई गई।', 'OpenRouter API key removed.'));
    } catch {
      toast.error(l('कुंजी हटाने में समस्या हुई।', 'Could not remove API key.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label={l('OpenRouter स्वतंत्र API सेटिंग्स', 'Independent OpenRouter Configuration')}
      className="clean-card p-5 sm:p-6 space-y-5 border-2 border-border-strong"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage text-xs font-bold">
              <KeyRound className="w-3.5 h-3.5" />
              <span>OpenRouter Exclusive LLM</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                isConfigured
                  ? 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                  : 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
              }`}
            >
              {isConfigured ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              <span>
                {isConfigured
                  ? l(`सक्रिय (${openrouterStatus.masked_key})`, `Connected (${openrouterStatus.masked_key})`)
                  : l('OpenRouter कुंजी आवश्यक', 'OpenRouter Key Not Configured')}
              </span>
            </span>
          </div>
          <h2 className="font-serif font-bold text-lg text-primary">
            {l('स्वतंत्र OpenRouter API और मॉडल नियंत्रण', 'Independent OpenRouter API & Model Control')}
          </h2>
          <p className="text-xs text-secondary leading-relaxed">
            {l(
              'संजीवनी AI Care केवल आपकी OpenRouter कुंजी का उपयोग करता है। यह मुख्य चैटबॉट की Groq/Gemini/Sarvam कुंजियों से पूरी तरह अलग है।',
              'AI Care routes LLM calls exclusively through OpenRouter using your own key — zero shared keys or fallback from the clinical chatbot.'
            )}
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* API Key Input */}
        <div className="lg:col-span-6 space-y-1.5">
          <label htmlFor="openrouter-api-key" className="block text-xs font-bold text-primary">
            {isConfigured
              ? l('OpenRouter कुंजी बदलें (वैकल्पिक)', 'Update OpenRouter API Key (Optional)')
              : l('अपनी OpenRouter API कुंजी दर्ज करें', 'Enter Your OpenRouter API Key')}
          </label>
          <div className="relative flex items-center">
            <input
              id="openrouter-api-key"
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              autoComplete="off"
              placeholder={isConfigured ? openrouterStatus.masked_key : 'sk-or-v1-...'}
              className="w-full min-h-[44px] pl-3.5 pr-10 rounded-xl border border-border-strong bg-surface text-sm font-mono text-primary placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-forest/30"
            />
            <button
              type="button"
              onClick={() => setShowKey((p) => !p)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-2.5 p-1.5 text-muted hover:text-primary cursor-pointer"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Model Selector */}
        <div className="lg:col-span-6 space-y-1.5">
          <label htmlFor="openrouter-model-select" className="block text-xs font-bold text-primary">
            {l('OpenRouter मॉडल चुनें', 'Select OpenRouter Model')}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              id="openrouter-model-select"
              value={selectedModel}
              onChange={(e) => {
                setSelectedModel(e.target.value);
                setCustomModel('');
              }}
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-border-strong bg-surface text-xs sm:text-sm font-semibold text-primary"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.pricing_tier})
                </option>
              ))}
              {!models.some((m) => m.id === selectedModel) && (
                <option value={selectedModel}>{selectedModel} (Custom)</option>
              )}
            </select>
            <input
              type="text"
              value={customModel}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder={l('या कस्टम स्लग (उदा. openrouter/auto)', 'Or custom slug...')}
              aria-label="Custom OpenRouter model slug"
              className="sm:w-44 min-h-[44px] px-3 rounded-xl border border-border-strong bg-surface text-xs font-mono text-primary placeholder:text-muted"
            />
          </div>
        </div>

        {/* Model Capability Pills */}
        <div className="lg:col-span-12 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-secondary/75 border border-border-subtle">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-primary inline-flex items-center gap-1 mr-1">
              <Cpu className="w-3.5 h-3.5 text-forest dark:text-sage" />
              <span>{l('क्षमता जांच:', 'Active Model Capabilities:')}</span>
            </span>
            <CapBadge icon={Eye} label="Vision" supported={Boolean(activeCaps.vision)} />
            <CapBadge icon={Wrench} label="Tools" supported={Boolean(activeCaps.tools)} />
            <CapBadge icon={FileJson} label="Structured JSON" supported={Boolean(activeCaps.structured_output)} />
            <CapBadge icon={Volume2} label="Audio" supported={Boolean(activeCaps.audio)} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || saving}
              className="btn-secondary min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              <span>{testing ? l('जांच हो रही है...', 'Testing...') : l('कनेक्शन जांचें', 'Test Connection')}</span>
            </button>
            <button
              type="submit"
              disabled={saving || testing}
              className="btn-primary min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{saving ? l('सहेजा जा रहा है...', 'Saving...') : l('कुंजी व मॉडल सहेजें', 'Save Key & Model')}</span>
            </button>
            {isConfigured && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={saving}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-tier-red-border text-tier-red-text bg-tier-red-bg/50 hover:bg-tier-red-bg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{l('कुंजी हटाएं', 'Remove Key')}</span>
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Connection Test Result Banner */}
      {testOutcome && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            testOutcome.ok
              ? 'bg-tier-green-bg border-tier-green-border text-tier-green-text'
              : 'bg-tier-red-bg border-tier-red-border text-tier-red-text'
          }`}
        >
          {testOutcome.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
          <div className="space-y-0.5">
            <strong className="block">{testOutcome.ok ? 'OpenRouter Connected' : 'Connection / Key Validation Issue'}</strong>
            <p>{testOutcome.message}</p>
          </div>
        </div>
      )}

      {/* Server Storage Encryption Security Disclosure */}
      <p className="text-[11px] text-muted flex items-start gap-2 leading-relaxed">
        <Shield className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0 mt-0.5" />
        <span>
          {openrouterStatus?.storage_security_disclosure ||
            l(
              'सुरक्षा सूचना: आपकी OpenRouter कुंजी केवल AI Care डेटाबेस में Fernet एन्क्रिप्शन के साथ सहेजी जाती है, लॉग या URL में नहीं दिखती।',
              'Security: Key is encrypted server-side via Fernet inside isolated AI Care storage, masked in UI, and never exposed to logs or clinical chatbot.'
            )}
        </span>
      </p>
    </section>
  );
}
