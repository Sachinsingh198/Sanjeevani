import * as Dialog from '@radix-ui/react-dialog';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Clock, Trash2, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import SkeletonLoader from './SkeletonLoader';
import ConfirmModal from './ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { listSessions, fetchServerSessions, clearSessionHistory, deleteSession } from '../lib/sessionStore';
import { setStoredConversationId } from '../api/client';

/**
 * SessionHistoryDrawer — Accessible consultation history drawer.
 * Supports swipe-to-delete with undo toast, staggered entrance, and layout animations.
 */
export default function SessionHistoryDrawer({ open, onClose, onSelectSession, memberId }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { reducedMotion } = useTheme();
  const { l, toEnglishDigits, lang } = useLanguage();
  const [sessions, setSessions] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [deleteModalConfig, setDeleteModalConfig] = React.useState({
    isOpen: false,
    type: 'single',
    targetId: null,
    title: '',
    message: '',
  });

  React.useEffect(() => {
    if (open) {
      setLoading(true);
      const local = listSessions(user?.id);
      setSessions(local.filter(s => !memberId || s.memberId === memberId));
      if (local && local.length > 0) setLoading(false);

      fetchServerSessions(user?.id)
        .then((remoteSessions) => {
          if (remoteSessions && remoteSessions.length > 0) {
            setSessions(remoteSessions.filter(s => !memberId || s.memberId === memberId));
          }
          setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [open, user?.id, memberId]);

  const opener = React.useRef(null);

  // Swipe-to-delete with undo toast pattern
  const handleDeleteWithUndo = (sessionToDelete) => {
    const previous = [...sessions];
    setSessions((prev) => prev.filter((s) => s.conversationId !== sessionToDelete.conversationId));

    let undone = false;
    toast(
      (t) => (
        <div className="flex items-center gap-3 text-xs font-medium">
          <span>{l('परामर्श सूची से हटाया गया', 'Consultation removed')}</span>
          <button
            type="button"
            onClick={() => {
              undone = true;
              toast.dismiss(t.id);
              setSessions(previous);
              toast.success(l('परामर्श पुनः बहाल किया गया', 'Consultation restored'));
            }}
            className="flex items-center gap-1 font-bold text-sage underline cursor-pointer hover:opacity-80"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{l('पूर्ववत करें (Undo)', 'Undo')}</span>
          </button>
        </div>
      ),
      { duration: 4000 }
    );

    setTimeout(async () => {
      if (!undone) {
        await deleteSession(sessionToDelete.conversationId, user?.id);
      }
    }, 4200);
  };

  const handleClearAll = () => {
    setDeleteModalConfig({
      isOpen: true,
      type: 'all',
      targetId: null,
      title: l('संपूर्ण इतिहास साफ करें', 'Clear All Consultation History'),
      message: l('क्या आप सभी परामर्श इतिहास हटाना चाहते हैं? यह वापस नहीं लाया जा सकता।', 'Are you sure you want to delete all consultation history? This cannot be undone.'),
    });
  };

  const handleConfirmDelete = async () => {
    if (deleteModalConfig.type === 'all') {
      await clearSessionHistory(user?.id);
      setSessions([]);
    }
  };

  if (!open) return null;

  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
      <Dialog.Content aria-describedby={undefined}
        onOpenAutoFocus={() => { opener.current = document.activeElement; }}
        onCloseAutoFocus={event => { event.preventDefault(); opener.current?.focus(); }}
        className="fixed inset-y-0 right-0 z-50 w-full max-w-sm h-full bg-surface border-l border-border-subtle text-primary shadow-card flex flex-col animate-slideInRight">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle">
          <Dialog.Title className="font-serif font-bold text-lg flex items-center gap-2">
            <Clock className="w-4 h-4 text-forest dark:text-sage" /> {l('पिछला परामर्श इतिहास', 'Previous Consultations')}
          </Dialog.Title>
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 min-w-12 grid place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/5 text-muted cursor-pointer"
            aria-label={l('बंद करें', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading && sessions.length === 0 ? (
            <SkeletonLoader variant="list-item" count={3} />
          ) : sessions.length === 0 ? (
            <p className="text-sm text-muted text-center py-10">
              {l('अभी तक कोई परामर्श रिकॉर्ड नहीं है।', 'No consultation records found yet.')}
            </p>
          ) : (
            <AnimatePresence>
              {sessions.map((s, index) => (
                <motion.div
                  key={s.conversationId}
                  layout={!reducedMotion}
                  initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -80, transition: { duration: 0.2 } }}
                  transition={{
                    duration: 0.26,
                    delay: reducedMotion ? 0 : Math.min(index * 0.04, 0.32),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  drag={reducedMotion ? false : 'x'}
                  dragConstraints={{ left: -75, right: 0 }}
                  dragElastic={0.15}
                  onDragEnd={(e, info) => {
                    if (info.offset.x < -60) {
                      handleDeleteWithUndo(s);
                    }
                  }}
                  className="clean-card p-3.5 hover:border-border-strong group relative select-none"
                >
                  <button type="button" className="absolute inset-0 rounded-2xl cursor-pointer"
                    aria-label={l('परामर्श खोलें', 'Open consultation') + ' ' + (s.summary || index+1)}
                    onClick={() => {
                    setStoredConversationId(s.conversationId);
                    if (onSelectSession) {
                      onSelectSession(s);
                    } else {
                      navigate(`/mitra/chat?conv=${encodeURIComponent(s.conversationId)}`);
                    }
                    onClose();
                  }}
                  />
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                        s.tier === 'Red'
                          ? 'bg-tier-red-bg text-tier-red-text border-tier-red-border'
                          : s.tier === 'Yellow'
                          ? 'bg-tier-yellow-bg text-tier-yellow-text border-tier-yellow-border'
                          : 'bg-tier-green-bg text-tier-green-text border-tier-green-border'
                      }`}
                    >
                      {s.tier}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted">
                        {s.updatedAt
                          ? toEnglishDigits(
                              new Date(s.updatedAt).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                                day: 'numeric',
                                month: 'short',
                              })
                            )
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteWithUndo(s);
                        }}
                        className="relative min-h-12 min-w-12 grid place-items-center p-1 rounded-md text-muted hover:text-emergency hover:bg-emergency/10 transition-all cursor-pointer"
                        title={l('हटाएं', 'Delete')}
                        aria-label={l('परामर्श हटाएं', 'Delete consultation')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-primary leading-snug line-clamp-2">{s.summary}</p>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {!memberId && sessions.length > 0 && (
          <div className="p-4 border-t border-border-subtle">
            <button
              type="button"
              onClick={handleClearAll}
              className="btn-secondary w-full flex items-center justify-center gap-1.5 text-xs text-emergency hover:text-emergency py-2.5 rounded-xl transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {l('इतिहास साफ करें', 'Clear History')}
            </button>
          </div>
        )}
      </Dialog.Content>
      </Dialog.Portal>

      <ConfirmModal
        isOpen={deleteModalConfig.isOpen}
        onClose={() => setDeleteModalConfig((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmDelete}
        title={deleteModalConfig.title}
        message={deleteModalConfig.message}
        confirmText={l('हटाएं', 'Delete')}
        cancelText={l('रद्द करें', 'Cancel')}
        isDestructive={true}
      />
    </Dialog.Root>
  );
}
