import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText,
  isDestructive = true,
  icon: Icon = Trash2,
}) {
  const { l } = useLanguage();

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm clean-card p-5 sm:p-6 shadow-card border border-border-subtle animate-fadeIn overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Close Icon Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          aria-label={l('बंद करें', 'Close')}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header & Icon */}
        <div className="flex items-start gap-3.5 mb-3">
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
              isDestructive
                ? 'bg-emergency/10 text-emergency border border-emergency/25'
                : 'bg-forest/10 text-forest dark:text-sage border border-forest/25'
            }`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 pr-6">
            <h3 className="font-serif text-base font-bold text-primary leading-snug">
              {title || (isDestructive ? l('हटाने की पुष्टि करें', 'Confirm Deletion') : l('पुष्टि करें', 'Confirm'))}
            </h3>
            <p className="text-xs text-secondary mt-0.5">
              {isDestructive ? l('यह क्रिया वापस नहीं ली जा सकती।', 'This action cannot be undone.') : ''}
            </p>
          </div>
        </div>

        {/* Message Body */}
        {message && (
          <p className="text-xs sm:text-sm text-secondary leading-relaxed mb-5">
            {message}
          </p>
        )}

        {/* Modal Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border-subtle">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
          >
            {cancelText || l('रद्द करें', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm?.();
              onClose?.();
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer ${
              isDestructive ? 'btn-emergency' : 'btn-primary'
            }`}
          >
            {isDestructive && <Trash2 className="w-3.5 h-3.5" />}
            <span>{confirmText || (isDestructive ? l('हटाएं', 'Delete') : l('ठीक है', 'OK'))}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
