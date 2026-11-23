import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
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

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs radix-dialog-overlay" />
        <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[100] w-[90vw] max-w-sm clean-card p-5 sm:p-6 shadow-2xl border border-border-subtle radix-dialog-content rounded-2xl overflow-hidden focus:outline-none">
          {/* Close Icon Button */}
          <Dialog.Close asChild>
            <button
              type="button"
              className="absolute top-4 right-4 p-1.5 rounded-full text-secondary hover:text-primary hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              aria-label={l('बंद करें', 'Close', 'Band karein')}
            >
              <X className="w-4 h-4" />
            </button>
          </Dialog.Close>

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
              <Dialog.Title className="font-serif text-base font-bold text-primary leading-snug">
                {title || (isDestructive ? l('हटाने की पुष्टि करें', 'Confirm Deletion', 'Delete Confirm') : l('पुष्टि करें', 'Confirm', 'Confirm'))}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-secondary mt-0.5">
                {isDestructive ? l('यह क्रिया वापस नहीं ली जा सकती।', 'This action cannot be undone.', 'Yeh wapas nahi liya ja sakta.') : ''}
              </Dialog.Description>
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
            <Dialog.Close asChild>
              <button
                type="button"
                className="btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer min-h-[40px]"
              >
                {cancelText || l('रद्द करें', 'Cancel', 'Radd')}
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={() => {
                onConfirm?.();
                onClose?.();
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-1.5 cursor-pointer min-h-[40px] focus-visible:ring-2 ${
                isDestructive ? 'btn-emergency focus-visible:ring-emergency' : 'btn-primary focus-visible:ring-sage'
              }`}
            >
              {isDestructive && <Trash2 className="w-3.5 h-3.5" />}
              <span>{confirmText || (isDestructive ? l('हटाएं', 'Delete', 'Delete') : l('ठीक है', 'OK', 'Theek hai'))}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
