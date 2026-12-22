import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  PhoneCall, ShieldAlert, HeartHandshake, Users, MessageSquare,
  Plus, CheckCircle2, MapPin, Send, ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { fetchEmergencyConfig, dispatchEmergencySos } from '../api/authClient';
import {
  DEMO_EMERGENCY_PHONE,
  DEMO_EMERGENCY_TEL,
  normalizeIndianMobile,
  collectEmergencyFamilyContacts,
  getEmergencySmsRecipients,
} from '../lib/emergencyConfig';
import { getFamilyMembers, saveFamilyMember } from '../lib/familyStore';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import Button from '../design-system/primitives/Button';

const EmergencyContext = createContext(null);

export function EmergencyProvider({ children }) {
  const { user, updateUser } = useAuth();
  const { l } = useLanguage();

  const [config, setConfig] = useState({
    block_real_108: true,
    emergency_number: DEMO_EMERGENCY_PHONE,
    formatted_number: `+91 ${DEMO_EMERGENCY_PHONE}`,
    tel_uri: DEMO_EMERGENCY_TEL,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [sosContext, setSosContext] = useState({
    source: 'sos_button',
    reason: '',
    flags: [],
  });
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [gpsCoords, setGpsCoords] = useState(null);

  // Quick-add family emergency contact inline right inside SOS modal
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');

  useEffect(() => {
    fetchEmergencyConfig()
      .then((res) => {
        if (res?.tel_uri) setConfig(res);
      })
      .catch(() => {});
  }, []);

  const familyContacts = collectEmergencyFamilyContacts(user, getFamilyMembers(user));

  const triggerBackendDispatch = useCallback(
    async (ctx, coords = null) => {
      setDispatching(true);
      try {
        const contactsPayload = collectEmergencyFamilyContacts(user, getFamilyMembers(user)).map((c) => ({
          name: c.name,
          phone: c.phone,
          relationship: c.relationship,
        }));
        const res = await dispatchEmergencySos({
          patient_name: user?.name || 'Sanjeevani Citizen',
          reason: ctx.reason || (ctx.flags?.length ? ctx.flags.join(', ') : 'Emergency SOS Call Initiated'),
          source: ctx.source || 'sos_button',
          latitude: coords?.lat ?? null,
          longitude: coords?.lon ?? null,
          family_contacts: contactsPayload,
        });
        setDispatchResult(res);
      } catch {
        setDispatchResult(null);
      } finally {
        setDispatching(false);
      }
    },
    [user]
  );

  const openEmergencyModal = useCallback(
    (context = {}) => {
      const mergedCtx = {
        source: context.source || 'sos_button',
        reason: context.reason || '',
        flags: Array.isArray(context.flags) ? context.flags : [],
      };
      setSosContext(mergedCtx);
      setDispatchResult(null);
      setShowQuickAdd(false);
      setModalOpen(true);

      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = {
              lat: Number(pos.coords.latitude.toFixed(4)),
              lon: Number(pos.coords.longitude.toFixed(4)),
            };
            setGpsCoords(coords);
            triggerBackendDispatch(mergedCtx, coords);
          },
          () => {
            triggerBackendDispatch(mergedCtx, null);
          },
          { timeout: 3000 }
        );
      } else {
        triggerBackendDispatch(mergedCtx, null);
      }
    },
    [triggerBackendDispatch]
  );

  const handleQuickAddContact = (e) => {
    e.preventDefault();
    const digits = normalizeIndianMobile(quickPhone);
    if (!quickName.trim() || !digits) {
      toast.error(l('कृपया नाम और मान्य 10-अंकीय भारतीय मोबाइल नंबर लिखें।', 'Enter a name and valid 10-digit Indian mobile number.'));
      return;
    }
    saveFamilyMember(
      {
        id: `fam-${Date.now()}`,
        name: quickName.trim(),
        phone: digits,
        relationship: 'family',
      },
      user,
      updateUser
    );
    toast.success(l(`${quickName.trim()} आपातकालीन सूची में जुड़े!`, `Added ${quickName.trim()} to SOS contacts!`));
    setQuickName('');
    setQuickPhone('');
    setShowQuickAdd(false);
  };

  const buildSosText = () => {
    const who = user?.name || 'Sanjeevani User';
    const maps = gpsCoords ? ` GPS: https://maps.google.com/?q=${gpsCoords.lat},${gpsCoords.lon}` : '';
    const detail = sosContext.reason ? ` (${sosContext.reason})` : '';
    return `EMERGENCY SOS - ${who}${detail}. Demo Helpline: +91 ${config.emergency_number}.${maps}`;
  };

  const handleSmsAllContacts = () => {
    const recipients = getEmergencySmsRecipients(user, getFamilyMembers(user), config.block_real_108);
    const body = encodeURIComponent(buildSosText());
    window.location.href = `sms:${recipients}?body=${body}`;
  };

  const activePrimaryTel = config.tel_uri || DEMO_EMERGENCY_TEL;
  const activePrimaryDisplay = config.formatted_number || `+91 ${DEMO_EMERGENCY_PHONE}`;

  return (
    <EmergencyContext.Provider
      value={{
        emergencyConfig: config,
        openEmergencyModal,
        familyContacts,
      }}
    >
      {children}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto space-y-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#B42824] text-white flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-serif text-primary">
                  {l('आपातकालीन निःशुल्क कॉल व परिवार अलर्ट', 'Free Emergency Call & Family SOS')}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {config.block_real_108
                    ? l(
                        `सुरक्षित डेमो मोड: वास्तविक 108 के बजाय आपके नंबर ${activePrimaryDisplay} पर कॉल रूट किया जाएगा।`,
                        `Safe Demo Routing active: routes 108 SOS to ${activePrimaryDisplay} (India) instead of live 108.`
                      )
                    : l('तुरंत आपातकालीन हेल्पलाइन और परिवार संपर्क को कॉल करें।', 'Call emergency helpline and listed family contacts immediately.')}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Primary Configured Emergency Helpline Call Card */}
          <div className="p-4 rounded-2xl bg-tier-red-bg border-2 border-tier-red-border space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-tier-red-text block">
                  {config.block_real_108
                    ? l('प्राथमिक डेमो हेल्पलाइन (108 सुरक्षित रूट)', 'Primary Demo Helpline (Safe 108 Route)')
                    : l('प्राथमिक आपातकालीन नंबर', 'Primary Emergency Line')}
                </span>
                <p className="font-mono text-xl font-extrabold text-primary mt-0.5">{activePrimaryDisplay}</p>
              </div>
              <a
                href={activePrimaryTel}
                className="btn-emergency min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 shrink-0 shadow-sm"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{l('अभी कॉल करें', 'Call Free Now')}</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`https://wa.me/91${config.emergency_number}?text=${encodeURIComponent(buildSosText())}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-xs font-bold text-primary hover:border-forest inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-forest" />
                <span>{l('WhatsApp SOS भेजें', 'Free WhatsApp SOS')}</span>
              </a>
              <button
                type="button"
                onClick={handleSmsAllContacts}
                className="px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-xs font-bold text-primary hover:border-forest inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5 text-terracotta" />
                <span>{l('सभी को SMS GPS भेजें', 'SMS GPS to All')}</span>
              </button>
              {gpsCoords && (
                <span className="text-[11px] font-mono text-secondary inline-flex items-center gap-1 ml-auto">
                  <MapPin className="w-3 h-3" /> {gpsCoords.lat}, {gpsCoords.lon}
                </span>
              )}
            </div>
          </div>

          {/* Family / Emergency Contacts Section */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                <Users className="w-4 h-4 text-forest dark:text-sage" />
                <span>{l('परिवार व आपातकालीन संपर्क', 'Family & Emergency Contacts')}</span>
              </h4>
              <button
                type="button"
                onClick={() => setShowQuickAdd((p) => !p)}
                className="text-xs font-bold text-forest dark:text-sage inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{l('संपर्क जोड़ें', 'Add Contact')}</span>
              </button>
            </div>

            {showQuickAdd && (
              <form onSubmit={handleQuickAddContact} className="p-3 rounded-xl bg-surface-secondary border border-border-subtle space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder={l('नाम (उदा. माताजी)', 'Name (e.g. Father)')}
                    className="px-3 py-2 rounded-lg border border-border-subtle bg-surface text-xs text-primary min-h-[40px]"
                    required
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile"
                    className="px-3 py-2 rounded-lg border border-border-subtle bg-surface text-xs text-primary min-h-[40px]"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowQuickAdd(false)}>
                    {l('रद्द', 'Cancel')}
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    {l('संपर्क सहेजें', 'Save Contact')}
                  </Button>
                </div>
              </form>
            )}

            {familyContacts.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-surface-secondary/60 border border-dashed border-border-subtle text-xs text-secondary">
                {l(
                  'अभी किसी परिवार सदस्य का मोबाइल नंबर दर्ज नहीं है। ऊपर "+ संपर्क जोड़ें" या परिवार प्रोफ़ाइल से जोड़ें।',
                  'No family contact number added yet. Click "+ Add Contact" above or add a phone number to any family member so SOS calls reach them too.'
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {familyContacts.map((fc) => (
                  <div
                    key={fc.phone}
                    className="p-3 rounded-xl bg-surface border border-border-subtle flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-primary truncate">{fc.name}</p>
                      <p className="text-xs font-mono text-muted">+91 {fc.phone} • {fc.relationship}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`https://wa.me/91${fc.phone}?text=${encodeURIComponent(buildSosText())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-2 rounded-lg bg-surface-secondary border border-border-subtle text-xs font-bold text-primary hover:border-forest"
                        title="Free WhatsApp SOS"
                      >
                        WA
                      </a>
                      <a
                        href={fc.telUri}
                        className="px-3 py-2 rounded-lg bg-forest text-white text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{l('कॉल', 'Call')}</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Automated Server Call & Dispatch Status Banner */}
          <div className="p-3.5 rounded-xl bg-surface-secondary/75 border border-border-subtle text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-primary">
                {dispatching ? (
                  <>
                    <Send className="w-3.5 h-3.5 animate-pulse text-forest" />
                    <span>{l('सर्वर से स्वचालित कॉल व अलर्ट भेजा जा रहा है...', 'Server auto-dispatching emergency calls & alerts...')}</span>
                  </>
                ) : dispatchResult?.automated_call?.automated_call_placed ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-forest shrink-0" />
                    <span>
                      {l(
                        `सर्वर से स्वचालित कॉल सक्रिय (${(dispatchResult.automated_call.providers_used || []).join(', ')})`,
                        `Automated server call triggered via ${(dispatchResult.automated_call.providers_used || []).join(', ')}`
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-forest shrink-0" />
                    <span>
                      {l(
                        'आपातकालीन अलर्ट सर्वर DB व निःशुल्क चैनलों पर स्वतः दर्ज',
                        'Emergency alert logged to server DB & free notification channels'
                      )}
                    </span>
                  </>
                )}
              </span>

              <a
                href="tel:104"
                className="text-xs font-bold text-forest dark:text-sage inline-flex items-center gap-1 shrink-0 hover:underline"
              >
                <HeartHandshake className="w-3.5 h-3.5" /> 104 Advice
              </a>
            </div>

            {!dispatching && dispatchResult?.automated_call?.requires_bridge_config && (
              <p className="text-[11px] text-secondary leading-relaxed">
                {l(
                  'सर्वर से बिना फ़ोन उठाए स्वचालित कॉल करने हेतु backend/.env में EMERGENCY_CALL_WEBHOOK_URL (निःशुल्क Android MacroDroid/Tasker), CALLMEBOT_TELEGRAM_USER या PLIVO_AUTH_ID जोड़ें। अभी आप ऊपर से निःशुल्क कॉल कर सकते हैं।',
                  'For unattended server-side phone calling (without your phone), add EMERGENCY_CALL_WEBHOOK_URL (free MacroDroid/n8n bridge), CALLMEBOT_TELEGRAM_USER, or Plivo Voice API in backend/.env. Free 1-tap calls remain ready above.'
                )}
              </p>
            )}

            <p className="text-sm font-semibold">
              {l('अलर्ट भेजने से एम्बुलेंस आने की पुष्टि नहीं होती।','A call or alert does not confirm ambulance dispatch.')}
            </p>
            {dispatchResult?.free_notification_channels?.length > 0 && (
              <p className="text-[11px] font-semibold text-forest dark:text-sage">
                {l('भेजे गए निःशुल्क अलर्ट:', 'Free alerts sent via:')}{' '}
                {dispatchResult.free_notification_channels.join(', ')}
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </EmergencyContext.Provider>
  );
}

export function useEmergency() {
  const ctx = useContext(EmergencyContext);
  if (!ctx) {
    return {
      emergencyConfig: {
        block_real_108: true,
        emergency_number: DEMO_EMERGENCY_PHONE,
        formatted_number: `+91 ${DEMO_EMERGENCY_PHONE}`,
        tel_uri: DEMO_EMERGENCY_TEL,
      },
      openEmergencyModal: () => {
        window.location.href = DEMO_EMERGENCY_TEL;
      },
      familyContacts: [],
    };
  }
  return ctx;
}
