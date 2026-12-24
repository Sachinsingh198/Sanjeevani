import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExternalLink, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { fetchGoogleAuthConfig } from '../api/authClient';

/**
 * Official Continue with Google button powered by Google Identity Services (free OAuth2 ID Token).
 * Loads Google GSI dynamically when GOOGLE_CLIENT_ID is configured; otherwise provides clear setup steps.
 */
export default function GoogleSignInButton({ mode = 'login', careTool = null, authenticator = '' }) {
  const navigate = useNavigate();
  const authCode=useRef(authenticator)
  useEffect(()=>{authCode.current=authenticator},[authenticator])
  const { loginWithGoogle } = useAuth();
  const { l } = useLanguage();

  const [clientId, setClientId] = useState(() => import.meta.env.VITE_GOOGLE_CLIENT_ID || '');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSetupHint, setShowSetupHint] = useState(false);
  const gsiContainerRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchGoogleAuthConfig()
      .then((res) => {
        if (!active) return;
        if (res?.client_id) setClientId(res.client_id);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setConfigLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!configLoaded || !clientId || !gsiContainerRef.current) return;

    const handleCredentialResponse = async (response) => {
      if (!response?.credential) return;
      setSubmitting(true);
      try {
        const user = await loginWithGoogle(response.credential,'',authCode.current);
        toast.success(
          l(`नमस्ते, ${user.name}! Google खाता जुड़ा।`, `Welcome, ${user.name}! Signed in with Google.`)
        );
        if (careTool) navigate(careTool, { replace: true });
        else if (user.role === 'admin') navigate('/admin', { replace: true });
        else if (user.role === 'asha') navigate('/asha', { replace: true });
        else navigate('/mitra', { replace: true });
      } catch (err) {
        toast.error(
          err?.response?.data?.detail ||
            l('Google साइन-इन विफल रहा। कृपया पुनः प्रयास करें।', 'Google Sign-In failed. Please try again.')
        );
      } finally {
        setSubmitting(false);
      }
    };

    const container = gsiContainerRef.current;
    let renderedWidth = 0;
    const renderButton = () => {
      const width = container.clientWidth;
      if (!width || width === renderedWidth) return;
      renderedWidth = width;
      container.replaceChildren();
      window.google.accounts.id.renderButton(container, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        width,
      });
    };

    // The embedded button needs a pixel width, including after a phone rotates.
    const observer = new ResizeObserver(renderButton);
    const initGoogleButton = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleCredentialResponse,
        auto_select: false,
      });
      observer.observe(container);
    };

    if (window.google?.accounts?.id) {
      initGoogleButton();
      return () => observer.disconnect();
    }

    let script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', initGoogleButton);
    return () => {
      script.removeEventListener('load', initGoogleButton);
      observer.disconnect();
    };
  }, [configLoaded, clientId, loginWithGoogle, navigate, l, mode, careTool]);

  return (
    <div className="space-y-2.5">
      {clientId ? (
        <div className="flex flex-col items-center gap-2">
          <div ref={gsiContainerRef} className="w-full max-w-[320px] min-h-[44px] flex items-center justify-center" />
          {submitting && (
            <p className="text-xs font-semibold text-forest dark:text-sage">
              {l('Google खाते से प्रवेश हो रहा है...', 'Signing in with Google...')}
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowSetupHint((p) => !p)}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-border-strong bg-surface hover:bg-surface-secondary text-primary font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer shadow-2xs"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          <span>
            {mode === 'signup'
              ? l('Google खाते से आगे बढ़ें (Continue with Google)', 'Continue with Google')
              : l('Google से लॉगिन करें (Continue with Google)', 'Continue with Google')}
          </span>
        </button>
      )}

      {showSetupHint && !clientId && (
        <div className="p-3 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-secondary space-y-1.5">
          <p className="font-bold text-primary flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-forest dark:text-sage shrink-0" />
            <span>{l('Google Sign-In सक्रिय करने के लिए निःशुल्क सेटअप:', 'Quick Free Setup for Live Google Sign-In:')}</span>
          </p>
          <p>
            1. {l('Google Cloud Console से निःशुल्क Web OAuth Client ID बनाएं', 'Create a free OAuth 2.0 Web Client ID in Google Cloud Console')}{' '}
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
              className="text-forest dark:text-sage font-semibold inline-flex items-center gap-0.5 hover:underline"
            >
              <span>Console</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </p>
          <p>
            2. {l('Authorized origin में अपना URL जोड़ें और backend/.env में लिखें:', 'Add your app URL to Authorized JavaScript origins and set in backend/.env:')}{' '}
            <code className="font-mono px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-primary">GOOGLE_CLIENT_ID=your-id</code>
          </p>
        </div>
      )}
    </div>
  );
}
