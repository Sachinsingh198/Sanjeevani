import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  PhoneCall, ShieldAlert, HeartHandshake, Users, MessageSquare,
  Plus, CheckCircle2, MapPin, Send, ExternalLink
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { fetchEmergencyConfig, fetchAlertStatus, dispatchEmergencySos } from '../api/authClient';
import {
  DEMO_EMERGENCY_PHONE,
  DEMO_EMERGENCY_TEL,
  normalizeIndianMobile,
  collectEmergencyFamilyContacts,
  getEmergencySmsRecipients,
} from '../lib/emergencyConfig';
import { getActiveFamilyMember, getFamilyMembers, saveFamilyMember } from '../lib/familyStore';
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
  const [patient, setPatient] = useState({name:'', village:''});
  const [sosContext, setSosContext] = useState({
    source: 'sos_button',
    reason: '',
    flags: [],
  });
  const attempt = useRef(0);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [alertStatus, setAlertStatus] = useState('');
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
      const id = attempt.current;
      setDispatching(true);
      try {
        const contactsPayload = collectEmergencyFamilyContacts(user, getFamilyMembers(user)).map((c) => ({
          name: c.name,
          phone: c.phone,
          relationship: c.relationship,
        }));
        const res = await dispatchEmergencySos({
          patient_name: patient.name.trim(),
          village: patient.village.trim(),
          reason: ctx.reason || (ctx.flags?.length ? ctx.flags.join(', ') : 'Manual SOS alert'),
          source: ctx.source || 'sos_button',
          latitude: coords?.lat ?? null,
          longitude: coords?.lon ?? null,
          family_contacts: contactsPayload,
        });
        if (id === attempt.current) setDispatchResult(res);
      } catch {
        if (id === attempt.current) setDispatchResult({failed:true});
      } finally {
        setDispatching(false);
      }
    },
    [user, patient]
  );

  const openEmergencyModal = useCallback(
    (context = {}) => {
      const member = getActiveFamilyMember(user);
      setPatient({
        name: member.id === 'self' ? user?.name || '' : member.name || '',
        village: member.village || user?.village || '',
      });
      const mergedCtx = {
        source: context.source || 'sos_button',
        reason: context.reason || '',
        flags: Array.isArray(context.flags) ? context.flags : [],
      };
      setSosContext(mergedCtx);
      setDispatchResult(null);
      setAlertStatus("");
      setShowQuickAdd(false);
      setModalOpen(true);

      attempt.current++;
      setGpsCoords(null);
    }, [user]
  );
  async function checkAlert() {
    const id = attempt.current;
    setAlertStatus('loading');
    try {
      const status = await fetchAlertStatus(dispatchResult.alert_id);
      if (id === attempt.current) setAlertStatus(status || 'unknown');
    } catch {
      if (id === attempt.current) setAlertStatus('unknown');
    }
  }
  const statuses = {
    loading:l('जाँच रहे हैं…','Checking…'),
    pending:l('अभी देखा नहीं गया','Awaiting staff acknowledgement'),
    acknowledged:l('कर्मचारी ने देखा','Seen by staff'),
    unreachable:l('संपर्क नहीं हुआ','Staff could not reach you'),
    contacted:l('संपर्क दर्ज','Staff recorded contact'),
    referred:l('रेफ़रल दर्ज','Staff recorded a referral'),
    closed:l('फ़ॉलोअप पूरा','Staff closed follow-up'),
    unknown:l('स्थिति नहीं मिली','Status unavailable'),
  };
  function toggleLocation(){
    const id=++attempt.current
    if(gpsCoords){setGpsCoords(null);return}
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(id===attempt.current) setGpsCoords({lat:Number(coords.latitude.toFixed(4)),lon:Number(coords.longitude.toFixed(4))})
    },()=>toast.error(l('स्थान उपलब्ध नहीं','Location unavailable')), {timeout:8000})
  }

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
    const who = [patient.name.trim(), patient.village.trim()].filter(Boolean).join(', ') || 'Unidentified patient';
    const maps = gpsCoords ? ` GPS: https://maps.google.com/?q=${gpsCoords.lat},${gpsCoords.lon}` : '';
    const detail = sosContext.reason ? ` (${sosContext.reason})` : '';
    return `EMERGENCY SOS - ${who}${detail}. ${config.block_real_108 ? "Demo contact" : "Contact"} ${config.emergency_number}.${maps}`;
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

          <fieldset disabled={dispatching || dispatchResult?.success} className="grid gap-2 text-sm">
            <legend>{l('अलर्ट और संदेश के लिए पुष्टि करें (वैकल्पिक)','Check alert and message details (optional)')}</legend>
            <label>{l('मरीज़ का नाम','Patient name')}
              <input className="input-field w-full" value={patient.name} maxLength={255}
                onChange={e=>setPatient({...patient,name:e.target.value})}/></label>
            <label>{l('वर्तमान गाँव या वार्ड','Current village or ward')}
              <input className="input-field w-full" value={patient.village} maxLength={120}
                onChange={e=>setPatient({...patient,village:e.target.value})}/></label>
            {user?.phone && <small>{l('वापसी कॉल का नंबर','Callback number')} · {user.phone}</small>}
          </fieldset>
          {navigator.geolocation && <button type="button" disabled={dispatching || dispatchResult?.success} className="btn-secondary" onClick={toggleLocation}><MapPin size={17}/>{gpsCoords ? l('स्थान हटाएँ','Remove location') : l('अलर्ट व संदेश में स्थान जोड़ें','Include my location in alerts and messages')}</button>}
          {user && <details className="rounded-xl border border-border-subtle p-3 text-sm"><summary>{l('खाताधारक का कार्ड','Account holder’s card')} · {l('इस डिवाइस पर','On this device')}</summary>
            <p>{user.name} · {user.blood_group}</p><p>{l('एलर्जी','Allergies')} · {user.allergies || '—'}</p>
            <p>{l('संपर्क','Contact')} · {user.emergency_contact_name} {user.emergency_contact_phone}</p>
            <small>{l('प्रोफाइल की जानकारी','Self-reported profile information')}</small>
          </details>}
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

          <div className="p-3.5 rounded-xl bg-surface-secondary/75 border border-border-subtle text-sm space-y-2">
            <p>{l('नाम, कारण और पारिवारिक संपर्क सर्वर को भेजे जाएँगे। सेवाएँ कॉल या संदेश भेज सकती हैं।','Sends your name, reason and family contacts to the server. Configured services may call or message them.')}</p>
            <button type="button" className="btn-emergency" disabled={dispatching || dispatchResult?.success} onClick={()=>triggerBackendDispatch(sosContext,gpsCoords)}>
              <Send size={16}/>{dispatching ? l('भेज रहे हैं…','Sending…') : config.block_real_108 ? l('डेमो अलर्ट भेजें','Send demo alert') : l('अलर्ट भेजें','Send alert')}
            </button>
            <div role="status">{dispatchResult?.success ? <>
              <p>{l('सर्वर पर दर्ज','Recorded on server')} · #{dispatchResult.alert_id}</p>
              <p>{l('चैनल','Reported channels')} · {dispatchResult.free_notification_channels?.join(', ') || '—'}</p>
              {user?.id && dispatchResult.alert_id && <>
                <button type="button" className="btn-secondary" disabled={alertStatus === 'loading'} onClick={checkAlert}>
                  {l('कर्मचारी की स्थिति देखें','Check staff update')}
                </button>
                <p>{statuses[alertStatus]}</p>
              </>}
              <strong>{l('प्राप्ति या सहायता की पुष्टि नहीं हुई है।','Delivery and emergency response are unconfirmed.')}</strong>
            </> : dispatchResult ? l('स्थिति अज्ञात है। सीधे कॉल करें।','Status unknown. Call directly.') : !dispatching && l('अलर्ट नहीं भेजा गया।','No alert requested.')}</div>
            <a className="underline" href="tel:104">104 Advice</a>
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
