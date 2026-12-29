import React, { useState, useEffect, useRef } from 'react';
import { Users, Plus, Check, Pencil, Trash2, ChevronDown, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getFamilyMembers,
  getActiveFamilyMember,
  setActiveFamilyMember,
  saveFamilyMember,
  deleteFamilyMember,
  buildSelfProfile,
} from '../lib/familyStore';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Drawer, DrawerContent } from '../design-system/primitives/Drawer';
import Button from '../design-system/primitives/Button';

const CONDITION_CHOICES = [
  { id: 'diabetes', hi: 'मधुमेह', en: 'Diabetes' },
  { id: 'hypertension', hi: 'रक्तचाप (BP)', en: 'High BP' },
  { id: 'asthma', hi: 'दमा / सांस', en: 'Asthma' },
  { id: 'thyroid', hi: 'थायराइड', en: 'Thyroid' },
];

export default function FamilyProfileSelector({ onProfileChange, embedded = false }) {
  const { user, updateUser } = useAuth();
  const { l, toEnglishDigits } = useLanguage();

  const [members, setMembers] = useState(() => getFamilyMembers(user));
  const [activeMember, setActiveMember] = useState(() => getActiveFamilyMember(user));

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [formName, setFormName] = useState('');
  const [formRelation, setFormRelation] = useState('parent');
  const [formAge, setFormAge] = useState('');
  const [formGender, setFormGender] = useState('female');
  const [formPhone, setFormPhone] = useState('');
  const [formConditions, setFormConditions] = useState([]);

  const onProfileChangeRef = useRef(onProfileChange);
  onProfileChangeRef.current = onProfileChange;

  // Sync whenever signed-in user or their saved settings_json changes
  useEffect(() => {
    const list = getFamilyMembers(user);
    const cur = getActiveFamilyMember(user);
    setMembers(list);
    setActiveMember(cur);
    onProfileChangeRef.current?.(cur);
  }, [user]);

  const resetForm = () => {
    setEditingMemberId(null);
    setFormName('');
    setFormRelation('parent');
    setFormAge('');
    setFormGender('female');
    setFormPhone('');
    setFormConditions([]);
    setShowForm(false);
  };

  const openAddForm = () => {
    setConfirmDeleteId(null);
    setEditingMemberId(null);
    setFormName('');
    setFormRelation('parent');
    setFormAge('');
    setFormGender('female');
    setFormPhone('');
    setFormConditions([]);
    setShowForm(true);
    setDrawerOpen(true);
  };

  const openEditForm = (member, e) => {
    e?.stopPropagation();
    setConfirmDeleteId(null);
    setEditingMemberId(member.id);
    setFormName(member.name || '');
    setFormRelation(member.relationship || 'other');
    setFormAge(member.age != null ? String(member.age) : '');
    setFormGender(member.gender || 'other');
    setFormPhone(member.phone || '');
    setFormConditions(Array.isArray(member.knownConditions) ? member.knownConditions : []);
    setShowForm(true);
    setDrawerOpen(true);
  };

  const handleToggleCondition = (condId) => {
    setFormConditions((prev) =>
      prev.includes(condId) ? prev.filter((c) => c !== condId) : [...prev, condId]
    );
  };

  const handleSelect = (member) => {
    setActiveMember(member);
    setActiveFamilyMember(member.id, user, updateUser);
    setConfirmDeleteId(null);
    setDrawerOpen(false);
    toast.success(
      l(
        `प्रोफ़ाइल बदली: ${member.name}`,
        `Profile switched to: ${member.name}`,
        `Profile change hua: ${member.name}`
      )
    );
    onProfileChange?.(member);
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const ageNum = parseInt(formAge, 10);
    const cleanPhoneDigits = formPhone.replace(/\D/g, '').slice(-10);
    const payload = {
      id: editingMemberId || `fam-${Date.now()}`,
      name: formName.trim(),
      relationship: formRelation,
      age: Number.isFinite(ageNum) && ageNum >= 0 ? ageNum : undefined,
      gender: formGender,
      phone: /^[6-9]\d{9}$/.test(cleanPhoneDigits) ? cleanPhoneDigits : undefined,
      knownConditions: formConditions,
      isSelf: editingMemberId === 'self' || formRelation === 'self',
    };

    const shouldActivate = !editingMemberId || activeMember?.id === payload.id;
    const updatedList = saveFamilyMember(payload, user, updateUser, { setActive: shouldActivate });
    const savedObj = updatedList.find((m) => m.id === payload.id) || payload;

    setMembers(updatedList);
    if (shouldActivate) {
      setActiveMember(savedObj);
      onProfileChangeRef.current?.(savedObj);
    }

    toast.success(
      editingMemberId
        ? l(`${savedObj.name} का विवरण अपडेट किया गया`, `Updated ${savedObj.name}'s details`)
        : l(`${savedObj.name} को परिवार में जोड़ा गया!`, `${savedObj.name} added to family profiles!`)
    );

    resetForm();
    setDrawerOpen(false);
  };

  const handleDeleteMember = (member) => {
    const { members: updatedList, activeMember: nextActive } = deleteFamilyMember(member.id, user, updateUser);
    setMembers(updatedList);
    setActiveMember(nextActive);
    onProfileChangeRef.current?.(nextActive);
    setConfirmDeleteId(null);
    if (editingMemberId === member.id) {
      resetForm();
    }
    toast.success(l(`${member.name} को सूची से हटा दिया गया`, `Removed ${member.name} from family list`));
  };

  const fallbackSelf = buildSelfProfile(user);
  const effectiveActive = activeMember || fallbackSelf;
  const confirmTargetMember = members.find((m) => m.id === confirmDeleteId);

  return (
    <div className={embedded ? 'p-1' : 'clean-card p-3 sm:p-4 shadow-card border border-border-subtle'}>
      <div className="family-switch flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-forest dark:text-sage" />
          <span className="text-xs font-bold text-primary">
            {l('परिवार के सदस्य', 'Family members', 'Parivar ke sadasya')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmDeleteId(null);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-secondary hover:bg-forest-subtle text-forest dark:text-sage border border-border-subtle text-xs font-bold transition-all cursor-pointer"
        >
          <span>{embedded ? l('सदस्य बदलें','Switch member') : l('प्रबंधित करें', 'Manage', 'Manage')}</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline confirm banner on card if user clicked Delete right from the chip */}
      {confirmTargetMember && !drawerOpen && (
        <div className="mb-2.5 p-2.5 rounded-xl bg-tier-red-bg border border-tier-red-border flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-tier-red-text flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {l(`"${confirmTargetMember.name}" को हटाएं?`, `Delete "${confirmTargetMember.name}"?`)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="px-2.5 py-1 rounded-lg bg-surface border border-border-subtle text-primary font-semibold cursor-pointer"
            >
              {l('नहीं', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={() => handleDeleteMember(confirmTargetMember)}
              className="px-2.5 py-1 rounded-lg bg-[#B42824] text-white font-bold cursor-pointer"
            >
              {l('हटाएं', 'Delete')}
            </button>
          </div>
        </div>
      )}

      {/* Responsive pill row with direct Edit & Delete actions */}
      <div className="family-members flex flex-wrap items-center gap-2 py-0.5">
        {members.length === 0 ? (
          <span className="text-xs text-muted px-2 py-1">
            {l(
              `खाता प्रोफ़ाइल सक्रिय (${user?.name || 'Self'}) • कोई अतिरिक्त सदस्य नहीं`,
              `Using your account profile (${user?.name || 'Self'})`
            )}
          </span>
        ) : (
          members.map((m) => {
            const isSelected = m.id === effectiveActive?.id;
            return (
              <div
                key={m.id}
                className={`shrink-0 flex items-center rounded-xl text-xs font-semibold border transition-all min-h-[40px] overflow-hidden ${
                  isSelected
                    ? 'bg-forest text-white border-forest shadow-xs'
                    : 'bg-surface text-primary border-border-subtle hover:border-forest/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelect(m)}
                  className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 cursor-pointer"
                >
                  <span>{m.avatar || '👤'}</span>
                  <span className="truncate max-w-[130px]">{m.name}</span>
                  {m.age != null ? (
                    <span className="text-xs opacity-80">
                      ({toEnglishDigits(m.age)}y)
                    </span>
                  ) : null}
                  {isSelected && <Check className="w-3 h-3 text-white shrink-0" />}
                </button>

                <div
                  className={`flex items-center border-l ${
                    isSelected ? 'border-white/20' : 'border-border-subtle'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => openEditForm(m, e)}
                    aria-label={l(`${m.name} संपादित करें`, `Edit ${m.name}`)}
                    title={l('विवरण संपादित करें', 'Edit member details')}
                    className={`p-2 min-w-[32px] min-h-[38px] flex items-center justify-center cursor-pointer transition-colors ${
                      isSelected ? 'hover:bg-white/15 text-white/90' : 'hover:bg-surface-secondary text-muted hover:text-primary'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteId((prev) => (prev === m.id ? null : m.id));
                    }}
                    aria-label={l(`${m.name} हटाएं`, `Delete ${m.name}`)}
                    title={l('सदस्य हटाएं', 'Delete member')}
                    className={`p-2 min-w-[32px] min-h-[38px] flex items-center justify-center cursor-pointer transition-colors ${
                      isSelected ? 'hover:bg-white/15 text-white/90' : 'hover:bg-tier-red-bg text-muted hover:text-tier-red-text'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}

        <button
          type="button"
          onClick={openAddForm}
          className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-dashed border-forest/40 dark:border-sage/45 text-forest dark:text-sage hover:bg-forest-subtle transition-all cursor-pointer min-h-[40px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{l('नया जोड़ें', 'Add New', 'Naya jodein')}</span>
        </button>
      </div>

      {/* ── Accessible Bottom Sheet Drawer for Manage / Edit / Delete Family Profiles ── */}
      <Drawer
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) {
            setConfirmDeleteId(null);
            resetForm();
          }
        }}
      >
        <DrawerContent side="bottom" className="max-w-xl mx-auto space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center font-bold">
                <Users className="w-5 h-5 text-forest" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-primary">
                  {l('पारिवारिक सदस्य प्रबंधन', 'Manage Family Profiles', 'Family Member Manage Karein')}
                </h3>
                <p className="text-xs text-muted">
                  {l('सदस्य चुनें, विवरण बदलें या अनावश्यक सदस्य हटाएं', 'Select, edit details, or remove members from your account')}
                </p>
              </div>
            </div>
          </div>

          {/* Members List Grid */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {members.length === 0 ? (
              <div className="p-4 rounded-2xl bg-surface-secondary/60 border border-dashed border-border-subtle text-center text-xs text-secondary">
                {l(
                  'अभी कोई सदस्य सहेजा नहीं गया है। नीचे "+ नया सदस्य जोड़ें" दबाकर जोड़ें।',
                  'No family profiles saved yet. Click "Add New Member" below to add yourself or family members.'
                )}
              </div>
            ) : (
              members.map((m) => {
                const isSelected = m.id === effectiveActive?.id;
                const isConfirming = confirmDeleteId === m.id;
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl border transition-all space-y-2 ${
                      isSelected
                        ? 'bg-forest/10 border-forest text-primary shadow-xs'
                        : 'bg-surface hover:bg-surface-secondary/70 border-border-subtle text-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelect(m)}
                        className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <span className="text-2xl shrink-0">{m.avatar || '👤'}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-primary flex items-center gap-1.5 flex-wrap">
                            <span className="truncate">{m.name}</span>
                            {m.relationship && (
                              <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-muted capitalize">
                                {m.relationship}
                              </span>
                            )}
                            {isSelected && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-forest text-white inline-flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                {l('सक्रिय', 'Active')}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-muted truncate">
                            {m.age != null ? `${toEnglishDigits(m.age)} ${l('वर्ष', 'yrs')}` : l('आयु अनिर्दिष्ट', 'Age not set')} •{' '}
                            {m.gender === 'female' ? l('महिला', 'Female') : m.gender === 'male' ? l('पुरुष', 'Male') : l('अन्य', 'Other')}
                            {Array.isArray(m.knownConditions) && m.knownConditions.length > 0
                              ? ` • ${m.knownConditions.join(', ')}`
                              : ''}
                            {m.phone ? ` • +91 ${m.phone}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => openEditForm(m, e)}
                          aria-label={l(`${m.name} संपादित करें`, `Edit ${m.name}`)}
                          className="p-2 rounded-xl border border-border-subtle bg-surface hover:bg-surface-secondary text-secondary hover:text-primary cursor-pointer"
                          title={l('संपादित करें', 'Edit details')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(isConfirming ? null : m.id)}
                          aria-label={l(`${m.name} हटाएं`, `Delete ${m.name}`)}
                          className="p-2 rounded-xl border border-border-subtle bg-surface hover:bg-tier-red-bg text-secondary hover:text-tier-red-text cursor-pointer"
                          title={l('हटाएं', 'Delete member')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {isConfirming && (
                      <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2 text-xs">
                        <span className="text-tier-red-text font-semibold">
                          {l(`"${m.name}" को स्थायी रूप से हटाएं?`, `Remove "${m.name}" from your profile?`)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-lg border border-border-subtle bg-surface text-primary font-semibold cursor-pointer"
                          >
                            {l('रद्द करें', 'Cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMember(m)}
                            className="px-2.5 py-1 rounded-lg bg-[#B42824] text-white font-bold cursor-pointer"
                          >
                            {l('हटाएं', 'Delete')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Add / Edit Member Toggle or Form */}
          {!showForm ? (
            <Button
              type="button"
              variant="outline"
              onClick={openAddForm}
              className="w-full flex items-center justify-center gap-2 border-dashed min-h-[48px]"
            >
              <Plus className="w-4 h-4 text-forest" />
              <span>{l('नया सदस्य जोड़ें (Add Family Member)', 'Add New Member', 'Naya member jodein')}</span>
            </Button>
          ) : (
            <form onSubmit={handleSaveMember} className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-border-subtle">
                <span className="text-xs font-bold text-forest dark:text-sage">
                  {editingMemberId
                    ? l('सदस्य विवरण संपादित करें', 'Edit Member Details')
                    : l('नए सदस्य का विवरण', 'New Member Details')}
                </span>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-muted hover:text-primary cursor-pointer px-1.5"
                >
                  ✕
                </button>
              </div>

              <div>
                <label htmlFor="family-member-name" className="block text-xs font-bold text-secondary mb-1">
                  {l('नाम (Full Name) *', 'Full Name *', 'Naam *')}
                </label>
                <input
                  id="family-member-name"
                  name="familyName"
                  type="text"
                  autoComplete="name"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder={l('उदा. शांति देवी या राहुल', 'e.g. Shanti Devi or Rahul')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest focus-visible:ring-2 focus-visible:ring-forest min-h-[46px] text-sm"
                  required
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="family-member-relation" className="block text-xs font-bold text-secondary mb-1">
                    {l('रिश्ता', 'Relation')}
                  </label>
                  <select
                    id="family-member-relation"
                    name="familyRelation"
                    value={formRelation}
                    onChange={(e) => setFormRelation(e.target.value)}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[46px] text-xs sm:text-sm"
                  >
                    <option value="self">{l('स्वयं', 'Self')}</option>
                    <option value="parent">{l('माता / पिता', 'Parent')}</option>
                    <option value="elder">{l('दादी / दादा', 'Elder')}</option>
                    <option value="child">{l('बच्चा', 'Child')}</option>
                    <option value="spouse">{l('जीवनसाथी', 'Spouse')}</option>
                    <option value="other">{l('अन्य', 'Other')}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="family-member-age" className="block text-xs font-bold text-secondary mb-1">
                    {l('उम्र (Age)', 'Age')}
                  </label>
                  <input
                    id="family-member-age"
                    name="familyAge"
                    type="number"
                    inputMode="numeric"
                    autoComplete="off"
                    min="0"
                    max="115"
                    value={formAge}
                    onChange={(e) => setFormAge(e.target.value)}
                    placeholder="28"
                    className="w-full px-3 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[46px] text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="family-member-gender" className="block text-xs font-bold text-secondary mb-1">
                    {l('लिंग', 'Gender')}
                  </label>
                  <select
                    id="family-member-gender"
                    name="familyGender"
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value)}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[46px] text-xs sm:text-sm"
                  >
                    <option value="female">{l('महिला', 'Female')}</option>
                    <option value="male">{l('पुरुष', 'Male')}</option>
                    <option value="other">{l('अन्य', 'Other')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="family-member-phone" className="block text-xs font-bold text-secondary mb-1">
                  {l('आपातकालीन मोबाइल नंबर (वैकल्पिक - SOS कॉल हेतु)', 'Mobile Contact for SOS Call (Optional)')}
                </label>
                <input
                  id="family-member-phone"
                  name="familyPhone"
                  type="tel"
                  inputMode="numeric"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[44px] text-sm font-mono"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-secondary mb-1.5">
                  {l('पूर्व स्वास्थ्य स्थिति (वैकल्पिक)', 'Known Conditions (Optional)')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CONDITION_CHOICES.map((cond) => {
                    const selected = formConditions.includes(cond.id);
                    return (
                      <button
                        key={cond.id}
                        type="button"
                        onClick={() => handleToggleCondition(cond.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-forest text-white border-forest'
                            : 'bg-surface text-secondary border-border-subtle hover:border-forest/40'
                        }`}
                      >
                        {l(cond.hi, cond.en)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  className="flex-1"
                >
                  {l('रद्द करें', 'Cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="flex-1"
                >
                  {editingMemberId ? l('बदलाव सहेजें', 'Save Changes') : l('सदस्य जोड़ें', 'Save Member')}
                </Button>
              </div>
            </form>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
