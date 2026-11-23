import toast from 'react-hot-toast';

/**
 * Himalayan Clinical Sanctuary Toast Style Tokens
 * Certified accessible styling for react-hot-toast.
 */
export const toastOptions = {
  style: {
    borderRadius: '16px',
    background: 'var(--surface)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border-subtle)',
    boxShadow: 'var(--shadow-elevated)',
    fontSize: '0.875rem',
    fontWeight: '600',
    padding: '12px 18px',
    fontFamily: 'var(--font-sans)',
  },
  success: {
    iconTheme: {
      primary: '#164E41',
      secondary: '#FFFFFF',
    },
    duration: 3500,
  },
  error: {
    iconTheme: {
      primary: '#C53B36',
      secondary: '#FFFFFF',
    },
    duration: 4500,
  },
};

export const showToast = {
  success: (msg, opts) => toast.success(msg, { ...toastOptions, ...opts }),
  error: (msg, opts) => toast.error(msg, { ...toastOptions, ...opts }),
  info: (msg, opts) => toast(msg, { ...toastOptions, ...opts }),
};

export default showToast;
