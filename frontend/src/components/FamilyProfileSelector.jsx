import React, { useState, useEffect } from 'react';
import { Users, Plus, Check, User, Heart, X, Sparkles, ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getFamilyMembers,
  getActiveFamilyMember,
  setActiveFamilyMember,
  saveFamilyMember,
} from '../lib/familyStore';
import { useLanguage } from '../context/LanguageContext';
import { Drawer, DrawerContent, DrawerTrigger, DrawerClose } from '../design-system/primitives/Drawer';
import Button from '../design-system/primitives/Button';

export default function FamilyProfileSelector({ onProfileChange }) {
  const { l, toEnglishDigits } = useLanguage();
  const [members, setMembers] = useState(getFamilyMembers);
  const [activeMember, setActiveMember] = useState(getActiveFamilyMember);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('parent');
  const [newAge, setNewAge] = useState('');
  const [newGender, setNewGender] = useState('female');

  useEffect(() => {
    const cur = getActiveFamilyMember();
    setActiveMember(cur);
    if (onProfileChange) onProfileChange(cur);
  }, [onProfileChange]);

  const handleSelect = (member) => {
    setActiveMember(member);
    setActiveFamilyMember(member.id);
    setDrawerOpen(false);
    toast.success(
      l(
        `प्रोफ़ाइल बदली: ${member.name}`,
        `Profile switched to: ${member.name}`,
        `Profile change hua: ${member.name}`
      )
    );
    if (onProfileChange) onProfileChange(member);
  };

  const handleAddMember = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const ageNum = parseInt(newAge, 10) || 0;
    let avatar = '👤';
    if (ageNum < 12 || newRelation === 'child') avatar = '👶';
    else if (ageNum > 60 || newRelation === 'elder') avatar = newGender === 'female' ? '👵' : '👴';
    else avatar = newGender === 'female' ? '👩' : '👨';

    const newMember = {
      id: `fam-${Date.now()}`,
      name: newName.trim(),
      relationship: newRelation,
      age: ageNum || undefined,
      gender: newGender,
      avatar,
      isPediatric: ageNum > 0 && ageNum < 12,
      knownConditions: [],
    };

    const updated = saveFamilyMember(newMember);
    setMembers(updated);
    setActiveMember(newMember);
    setActiveFamilyMember(newMember.id);

    setNewName('');
    setNewAge('');
    setShowAddForm(false);
    setDrawerOpen(false);
    toast.success(
      l(
        `${newMember.name} को परिवार में जोड़ा गया! 🌿`,
        `${newMember.name} added to family profiles! 🌿`,
        `${newMember.name} parivar mein add ho gaya! 🌿`
      )
    );
    if (onProfileChange) onProfileChange(newMember);
  };

  return (
    <div className="clean-card p-3 sm:p-4 shadow-card border border-border-subtle">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-forest dark:text-sage" />
          <span className="text-xs font-bold text-primary">
            {l('परिवार के सदस्य (Family Profiles):', 'Family Members (Shared Device):', 'Parivar ke Sadasya (Family Profiles):')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Bottom Sheet Switcher Trigger */}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-secondary hover:bg-forest-subtle text-forest dark:text-sage border border-border-subtle text-xs font-bold transition-all cursor-pointer"
          >
            <span>{l('बदलें / सूची', 'Switch / Sheet', 'Badlein')}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Responsive pill row */}
      <div className="flex flex-wrap items-center gap-2 py-0.5">
        {members.map((m) => {
          const isSelected = m.id === activeMember?.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleSelect(m)}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer min-h-[40px] ${
                isSelected
                  ? 'bg-forest text-white border-forest shadow-xs'
                  : 'bg-surface text-primary border-border-subtle hover:border-forest/40'
              }`}
            >
              <span>{m.avatar || m.icon || '👤'}</span>
              <span className="truncate max-w-[140px]">{m.name}</span>
              {m.age ? (
                <span className="text-xs opacity-80">
                  ({toEnglishDigits(m.age)}y)
                </span>
              ) : null}
              {isSelected && <Check className="w-3 h-3 text-white" />}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setShowAddForm(true);
            setDrawerOpen(true);
          }}
          className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-dashed border-forest/40 dark:border-sage/45 text-forest dark:text-sage hover:bg-forest-subtle transition-all cursor-pointer min-h-[40px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{l('नया जोड़ें', 'Add New', 'Naya jodein')}</span>
        </button>
      </div>

      {/* ── Accessible Bottom Sheet Drawer for Family Member Switcher ── */}
      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DrawerContent side="bottom" className="max-w-xl mx-auto space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-forest-subtle text-forest flex items-center justify-center font-bold">
                <Users className="w-5 h-5 text-forest" />
              </div>
              <div>
                <h3 className="font-serif font-bold text-base text-primary">
                  {l('पारिवारिक सदस्य चुनें', 'Select Family Profile', 'Family Member Chunein')}
                </h3>
                <p className="text-xs text-muted">
                  {l('एक फोन से परिवार के किसी भी सदस्य का परामर्श लें', 'Switch active patient profile for personalized triage', 'Personalized triage ke liye member chunein')}
                </p>
              </div>
            </div>
          </div>

          {/* Members List Grid */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {members.map((m) => {
              const isSelected = m.id === activeMember?.id;
              return (
                <div
                  key={m.id}
                  onClick={() => handleSelect(m)}
                  className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-forest/10 border-forest text-primary font-bold shadow-xs'
                      : 'bg-surface hover:bg-surface-secondary border-border-subtle text-primary'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{m.avatar || '👤'}</span>
                    <div>
                      <p className="text-sm font-bold text-primary flex items-center gap-1.5">
                        <span>{m.name}</span>
                        {m.relationship && (
                          <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-surface-secondary border border-border-subtle text-muted capitalize">
                            {m.relationship}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted">
                        {m.age ? `${toEnglishDigits(m.age)} ${l('वर्ष', 'years', 'saal')}` : l('आयु अनिर्दिष्ट', 'Age unspecified')} • {m.gender === 'female' ? l('महिला', 'Female') : m.gender === 'male' ? l('पुरुष', 'Male') : l('अन्य', 'Other')}
                      </p>
                    </div>
                  </div>

                  {isSelected ? (
                    <span className="px-3 py-1 rounded-full bg-forest text-white text-xs font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>{l('सक्रिय', 'Active')}</span>
                    </span>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => handleSelect(m)}>
                      {l('चुनें', 'Select')}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add Member Toggle / Form */}
          {!showAddForm ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAddForm(true)}
              className="w-full flex items-center justify-center gap-2 border-dashed min-h-[48px]"
            >
              <Plus className="w-4 h-4 text-forest" />
              <span>{l('नया सदस्य जोड़ें (Add Another Family Member)', 'Add Another Member', 'Naya member jodein')}</span>
            </Button>
          ) : (
            <form onSubmit={handleAddMember} className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-3">
              <div className="flex items-center justify-between pb-1 border-b border-border-subtle">
                <span className="text-xs font-bold text-forest">
                  {l('नए सदस्य का विवरण', 'New Member Details', 'New Member Details')}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-xs text-muted hover:text-primary cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div>
                <label htmlFor="family-new-name" className="block text-xs font-bold text-secondary mb-1">
                  {l('नाम (Full Name) *', 'Full Name *', 'Naam *')}
                </label>
                <input
                  id="family-new-name"
                  name="familyName"
                  type="text"
                  autoComplete="name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={l('उदा. शांति देवी या राहुल', 'e.g. Shanti Devi or Rahul', 'e.g. Shanti Devi ya Rahul')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest focus-visible:ring-2 focus-visible:ring-forest min-h-[48px] text-sm"
                  required
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="family-new-relation" className="block text-xs font-bold text-secondary mb-1">
                    {l('रिश्ता (Relationship)', 'Relationship', 'Rishta')}
                  </label>
                  <select
                    id="family-new-relation"
                    name="familyRelation"
                    value={newRelation}
                    onChange={(e) => setNewRelation(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest focus-visible:ring-2 focus-visible:ring-forest min-h-[48px] text-sm"
                  >
                    <option value="parent">{l('माता / पिता', 'Parent')}</option>
                    <option value="elder">{l('दादी / दादा', 'Grandparent')}</option>
                    <option value="child">{l('बच्चा', 'Child')}</option>
                    <option value="spouse">{l('जीवनसाथी', 'Spouse')}</option>
                    <option value="other">{l('अन्य', 'Other')}</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="family-new-age" className="block text-xs font-bold text-secondary mb-1">
                    {l('उम्र (Age)', 'Age (Years)', 'Umar')}
                  </label>
                  <input
                    id="family-new-age"
                    name="familyAge"
                    type="number"
                    inputMode="numeric"
                    autoComplete="off"
                    min="0"
                    max="115"
                    value={newAge}
                    onChange={(e) => setNewAge(e.target.value)}
                    placeholder="65"
                    className="w-full px-3 py-2.5 rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest focus-visible:ring-2 focus-visible:ring-forest min-h-[48px] text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddForm(false)}
                  className="flex-1"
                >
                  {l('रद्द करें', 'Cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="flex-1"
                >
                  {l('सुरक्षित करें', 'Save Member')}
                </Button>
              </div>
            </form>
          )}
        </DrawerContent>
      </Drawer>
    </div>
  );
}
