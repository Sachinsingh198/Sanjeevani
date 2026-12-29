import React, { useState, useEffect } from 'react';
import { Users, ChevronDown, Check, UserPlus, Pencil, Trash2 } from 'lucide-react';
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
import { Dialog, DialogContent, DialogTitle } from '../design-system/primitives/Dialog';

export default function FamilySelector({ onMemberChange }) {
  const { user, updateUser } = useAuth();
  const { l } = useLanguage();
  const [members, setMembers] = useState(() => getFamilyMembers(user));
  const [activeMember, setActiveMember] = useState(() => getActiveFamilyMember(user));
  const [isOpen, setIsOpen] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [formName, setFormName] = useState('');
  const [formAge, setFormAge] = useState('');
  const [formGender, setFormGender] = useState('female');

  useEffect(() => {
    const list = getFamilyMembers(user);
    const cur = getActiveFamilyMember(user);
    setMembers(list);
    setActiveMember(cur);
  }, [user]);

  useEffect(() => {
    onMemberChange?.(activeMember);
  }, [activeMember, onMemberChange]);

  const handleSelect = (member) => {
    setActiveMember(member);
    setActiveFamilyMember(member.id, user, updateUser);
    setIsOpen(false);
  };

  const openModal = (member = null) => {
    setEditingId(member?.id || null);
    setFormName(member?.name || '');
    setFormAge(member?.age != null ? String(member.age) : '');
    setFormGender(member?.gender || 'female');
    setShowModal(true);
    setIsOpen(false);
  };

  const handleSaveMember = (e) => {
    e.preventDefault();
    if (!formName.trim()) return;

    const ageNum = parseInt(formAge, 10);
    const memPayload = {
      id: editingId || `fam-${Date.now()}`,
      name: formName.trim(),
      age: Number.isFinite(ageNum) && ageNum >= 0 ? ageNum : undefined,
      gender: formGender,
      relationship: editingId === 'self' ? 'self' : ageNum < 12 ? 'child' : ageNum > 60 ? 'elder' : 'other',
    };

    const shouldActivate = !editingId || activeMember?.id === memPayload.id;
    const updated = saveFamilyMember(memPayload, user, updateUser, { setActive: shouldActivate });
    const saved = updated.find((m) => m.id === memPayload.id) || memPayload;
    setMembers(updated);
    if (shouldActivate) {
      setActiveMember(saved);
    }
    setShowModal(false);
  };

  const handleDelete = (memberId, e) => {
    e.stopPropagation();
    const { members: updated, activeMember: nextActive } = deleteFamilyMember(memberId, user, updateUser);
    setMembers(updated);
    setActiveMember(nextActive);
  };

  const displayActive = activeMember || buildSelfProfile(user);

  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sage/10 dark:bg-booti-glow/10 hover:bg-sage/20 border border-sage/20 dark:border-booti-glow/20 text-xs font-bold text-sage dark:text-booti-glow transition-all cursor-pointer shadow-2xs"
        title={l('परिवार का सदस्य चुनें', 'Switch family member', 'Parivar ka sadasya chunein')}
      >
        <span className="text-sm">{displayActive.avatar || '👤'}</span>
        <span className="max-w-[85px] sm:max-w-[120px] truncate">{displayActive.name}</span>
        {displayActive.age != null && (
          <span className="hidden sm:inline-block text-xs px-1 py-0.2 bg-sage/20 rounded-md font-semibold">
            {displayActive.age}y
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white dark:bg-surface border border-sage/20 dark:border-gray-700 shadow-xl z-50 p-2 animate-fadeIn">
            <div className="px-2 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              {l('किसके लिए परामर्श ले रहे हैं?', 'Consulting for which member?')}
            </div>

            <div className="space-y-1 max-h-56 overflow-y-auto">
              {members.map((mem) => {
                const isSelected = mem.id === displayActive.id;
                return (
                  <div
                    key={mem.id}
                    className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-bold transition-all ${
                      isSelected
                        ? 'bg-sage/15 dark:bg-booti-glow/15 text-sage dark:text-booti-glow'
                        : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-primary dark:text-cream'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelect(mem)}
                      className="flex items-center gap-2 truncate flex-1 text-left cursor-pointer"
                    >
                      <span className="text-base">{mem.avatar || '👤'}</span>
                      <div className="truncate">
                        <div className="truncate flex items-center gap-1">
                          <span>{mem.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <div className="text-xs font-medium text-muted dark:text-gray-400">
                          {mem.age != null ? `${mem.age}y` : ''} {mem.isPediatric ? '• ' + l('बाल रोग', 'Pediatric') : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openModal(mem)}
                        aria-label={`Edit ${mem.name}`}
                        className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(mem.id, e)}
                        aria-label={`Delete ${mem.name}`}
                        className="p-1.5 rounded-lg hover:bg-red-100 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 mt-2 border-t border-gray-100 dark:border-gray-800">
              <button
                type="button"
                onClick={() => openModal(null)}
                className="w-full flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-bold text-sage dark:text-booti-glow hover:bg-sage/10 transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{l('+ नया सदस्य जोड़ें', '+ Add Family Member')}</span>
              </button>
            </div>
          </div>
        </>
      )}

      <Dialog open={showModal} onOpenChange={setShowModal}>
        <DialogContent className="max-w-sm p-5 sm:p-6" showClose={true}>
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-5 h-5 text-forest dark:text-sage" />
            <DialogTitle className="font-serif text-base font-bold text-primary">
              {editingId ? l('सदस्य संपादित करें', 'Edit Family Member') : l('परिवार का सदस्य जोड़ें', 'Add Family Member')}
            </DialogTitle>
          </div>

          <form onSubmit={handleSaveMember} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-secondary mb-1">
                {l('नाम', 'Name')}
              </label>
              <input
                type="text"
                required
                placeholder={l('उदा: माताजी, राहुल', 'e.g., Mother, Rahul')}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[44px]"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-secondary mb-1">
                  {l('उम्र (वर्ष)', 'Age (Years)')}
                </label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  placeholder="28"
                  value={formAge}
                  onChange={(e) => setFormAge(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-secondary mb-1">
                  {l('लिंग', 'Gender')}
                </label>
                <select
                  value={formGender}
                  onChange={(e) => setFormGender(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border-subtle bg-surface text-primary focus:outline-none focus:border-forest min-h-[44px]"
                >
                  <option value="male">{l('पुरुष', 'Male')}</option>
                  <option value="female">{l('महिला', 'Female')}</option>
                  <option value="other">{l('अन्य', 'Other')}</option>
                </select>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-border-subtle">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn-secondary px-3.5 py-2 text-xs rounded-xl cursor-pointer"
              >
                {l('रद्द करें', 'Cancel')}
              </button>
              <button
                type="submit"
                className="btn-primary px-4 py-2 text-xs rounded-xl cursor-pointer"
              >
                {editingId ? l('अपडेट करें', 'Save Changes') : l('सहेजें', 'Save')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
