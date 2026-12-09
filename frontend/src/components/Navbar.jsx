import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useEmergency } from '../context/EmergencyContext';
import AccessibilityBar from './AccessibilityBar';
import VoiceProviderSwitcher from './VoiceProviderSwitcher';
import { NotificationBell } from './NotificationCenter';
import {
  MessageSquare, Eye, Info, PhoneCall,
  LogOut, LogIn, Shield, Menu, X, User, Sun, Moon,
  ChevronDown, Sparkles, Home, Activity, Heart, Layers, SlidersHorizontal, HelpCircle, ShieldCheck
} from 'lucide-react';

/**
 * Navbar — Unified Himalayan Clinical Sanctuary Navigation.
 * Adapts cleanly across Public, Citizen/Mitra, ASHA Worker, and District Admin roles.
 * Avoids header crowding by grouping Theme / Sunlight / Font-Size inside a Display Menu
 * while keeping primary clinical destinations, Language, and 108 SOS immediately reachable.
 */
export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, isAsha, logout } = useAuth();
  const { theme, toggleTheme, highContrast, toggleHighContrast, easyMode, toggleEasyMode, reducedMotion, toggleReducedMotion } = useTheme();
  const { lang, setLang, l, textScale, setTextScale, toEnglishDigits } = useLanguage();
  const { openEmergencyModal } = useEmergency();

  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const homeRoute = isAdmin ? '/admin' : isAsha ? '/asha' : isAuthenticated ? '/mitra' : '/';

  const navLinks = isAdmin
    ? [
        { to: '/admin', label: l('कमांड सेंटर', 'Command'), icon: Shield },
        { to: '/asha', label: l('आशा फील्ड', 'ASHA Field'), icon: Activity },
        { to: '/mitra/chat', label: l('सलाह', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Check'), icon: Eye },
      ]
    : isAsha
    ? [
        { to: '/asha', label: l('फील्ड पोर्टल', 'Field Registry'), icon: Activity },
        { to: '/mitra/chat', label: l('सलाह', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Check'), icon: Eye },
        { to: '/mitra/wellness', label: l('आरोग्य', 'Wellness'), icon: Sparkles },
      ]
    : isAuthenticated
    ? [
        { to: '/mitra', label: l('मेरा स्वास्थ्य', 'My Health'), icon: Home },
        { to: '/mitra/chat', label: l('सलाह', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Check'), icon: Eye },
        { to: '/mitra/wellness', label: l('आरोग्य', 'Wellness'), icon: Sparkles },
        { to: '/mitra/saathi', label: l('साथी', 'Saathi'), icon: Heart },
      ]
    : [
        { to: '/', label: l('मुख्य पृष्ठ', 'Home'), icon: Home },
        { to: '/mitra/chat', label: l('सलाह', 'Consult'), icon: MessageSquare },
        { to: '/mitra/screen', label: l('जांच', 'Check'), icon: Eye },
        { to: '/mitra/wellness', label: l('आरोग्य', 'Wellness'), icon: Sparkles },
        { to: '/mitra/saathi', label: l('साथी', 'Saathi'), icon: Heart },
      ];

  const isRouteActive = (to) => {
    if (to === '/' || to === '/mitra' || to === '/asha' || to === '/admin') {
      return location.pathname === to;
    }
    return location.pathname.startsWith(to);
  };

  const roleBadgeLabel = isAdmin
    ? 'CMO Admin'
    : isAsha
    ? 'ASHA Didi'
    : isAuthenticated
    ? l('नागरिक', 'Mitra')
    : '';

  const navLang = lang === 'en' ? 'en' : 'hi';
  const isChatPage = location.pathname.includes('/chat');

  return (
    <header className="sticky top-0 z-40 glass-header transition-colors duration-200 shrink-0">
      <div className={`max-w-[1380px] mx-auto px-2.5 sm:px-5 lg:px-6 ${isChatPage ? 'h-12 sm:h-16' : 'h-16'} flex items-center justify-between gap-1.5 sm:gap-2`}>
        {/* ── Brand Wordmark ── */}
        <Link
          to={homeRoute}
          className="flex items-center gap-2 sm:gap-2.5 group shrink-0 rounded-xl py-1 pr-1 sm:pr-2"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-forest text-white flex items-center justify-center shadow-xs group-hover:scale-[1.03] transition-transform shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-5 sm:h-5" fill="none" aria-hidden="true">
              <path
                d="M12 21C12 21 5 16.2 5 9.8C5 6.2 8 3.5 12 6C16 3.5 19 6.2 19 9.8C19 16.2 12 21 12 21Z"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path d="M12 8.5V16M9.5 12.2H14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-serif font-bold text-sm sm:text-lg text-primary tracking-tight">
              संजीवनी <span className="text-terracotta font-sans text-xs font-extrabold align-top">2.0</span>
            </span>
            <span className="text-xs text-muted hidden sm:block font-medium">
              {l('हिमालयी स्वास्थ्य साथी', 'Himalayan Care Sanctuary')}
            </span>
          </div>
        </Link>

        {/* ── Desktop Primary Links ── */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 xl:gap-1 bg-surface-secondary/75 p-1 rounded-2xl border border-border-subtle">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white bg-forest shadow-xs'
                    : 'text-secondary hover:text-primary hover:bg-surface'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* ── Right Action Cluster ── */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Compact Language Cycle Pill on narrow < sm mobile */}
          <button
            type="button"
            onClick={() => setLang(navLang === 'hi' ? 'en' : 'hi')}
            className="sm:hidden min-h-[44px] min-w-[44px] px-3 rounded-xl bg-forest text-white text-xs font-bold cursor-pointer shrink-0"
            aria-label={l('भाषा बदलें (हिंदी / English)', 'Switch language (Hindi / English)')}
            title={l('भाषा बदलें', 'Switch language')}
          >
            {navLang === 'en' ? 'EN' : 'हिं'}
          </button>

          {/* Quick Language Segmented Pill (>= sm) */}
          <div
            className="hidden sm:flex items-center bg-surface border border-border-subtle rounded-xl p-0.5 min-h-[44px]"
            role="group"
            aria-label={l('भाषा चुनें', 'Language switcher')}
          >
            {[
              { id: 'hi', label: 'हिं' },
              { id: 'en', label: 'EN' },
            ].map((item) => {
              const active = navLang === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLang(item.id)}
                  className={`px-3 min-h-[40px] min-w-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    active ? 'bg-forest text-white shadow-2xs' : 'text-secondary hover:text-primary'
                  }`}
                  aria-pressed={active}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Display & Accessibility Popover (Desktop) */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] min-w-[44px] px-3 rounded-xl bg-surface border border-border-subtle hover:border-border-strong text-secondary hover:text-primary text-xs font-semibold cursor-pointer"
                aria-label={l('दिखावट व सुगमता सेटिंग्स', 'Display & accessibility controls')}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="hidden 2xl:inline">{l('सेटिंग्स', 'Settings')}</span>
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                className="z-[70] w-80 rounded-2xl bg-surface border border-border-subtle shadow-elevated p-4 space-y-2.5 animate-fadeIn text-primary"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">
                    {l('सुगमता एवं थीम', 'Display & Accessibility')}
                  </span>
                </div>

                {/* Easy Mode Toggle */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-sage-wash/60 border border-forest/15">
                  <span className="text-xs font-bold flex items-center gap-2 text-primary">
                    <Eye className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                    <span>{l('सरल मोड (Easy Mode)', 'Easy Mode')}</span>
                  </span>
                  <button
                    type="button"
                    onClick={toggleEasyMode}
                    aria-pressed={easyMode}
                    className={`min-h-[40px] min-w-[56px] px-3 rounded-lg text-xs font-bold cursor-pointer border ${
                      easyMode
                        ? 'bg-forest text-white border-forest'
                        : 'bg-surface text-primary border-border-strong'
                    }`}
                  >
                    {easyMode ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Theme Toggle */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary">
                  <span className="text-xs font-semibold flex items-center gap-2">
                    {theme === 'dark' ? <Moon className="w-4 h-4 text-sage" /> : <Sun className="w-4 h-4 text-terracotta" />}
                    {theme === 'dark' ? l('रात्रि मोड (Dark)', 'Night Mode') : l('प्रातः मोड (Light)', 'Daylight Mode')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="min-h-[40px] px-3 rounded-lg bg-forest text-white text-xs font-bold cursor-pointer"
                  >
                    {l('बदलें', 'Switch')}
                  </button>
                </div>

                {/* High Contrast Sunlight Toggle */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary">
                  <span className="text-xs font-semibold flex items-center gap-2">
                    <Sun className="w-4 h-4 text-terracotta dark:text-amber-gold" />
                    {l('धूप मोड (High Contrast)', 'Sunlight Contrast')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleHighContrast}
                    aria-pressed={highContrast}
                    className={`min-h-[40px] min-w-[56px] px-3 rounded-lg text-xs font-bold cursor-pointer border ${
                      highContrast
                        ? 'bg-black text-white border-black'
                        : 'bg-surface text-primary border-border-strong'
                    }`}
                  >
                    {highContrast ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Reduced Motion Toggle */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary">
                  <span className="text-xs font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                    {l('धीमी गति (Reduced Motion)', 'Calm / Reduced Motion')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleReducedMotion}
                    aria-pressed={reducedMotion}
                    className={`min-h-[40px] min-w-[56px] px-3 rounded-lg text-xs font-bold cursor-pointer border ${
                      reducedMotion
                        ? 'bg-forest text-white border-forest'
                        : 'bg-surface text-primary border-border-strong'
                    }`}
                  >
                    {reducedMotion ? 'ON' : 'OFF'}
                  </button>
                </div>

                {/* Font Size */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary">
                  <span className="text-xs font-semibold">{l('अक्षर आकार', 'Text Scale')}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTextScale(Math.max(0.9, +(textScale - 0.1).toFixed(1)))}
                      className="min-w-[40px] min-h-[40px] rounded-lg bg-surface border border-border-subtle font-bold text-sm cursor-pointer"
                      aria-label={l('अक्षर छोटे करें', 'Decrease text size')}
                    >
                      A-
                    </button>
                    <span className="text-xs font-mono font-bold w-10 text-center">
                      {toEnglishDigits(textScale.toFixed(1))}x
                    </span>
                    <button
                      type="button"
                      onClick={() => setTextScale(Math.min(1.4, +(textScale + 0.1).toFixed(1)))}
                      className="min-w-[40px] min-h-[40px] rounded-lg bg-surface border border-border-subtle font-bold text-sm cursor-pointer"
                      aria-label={l('अक्षर बड़े करें', 'Increase text size')}
                    >
                      A+
                    </button>
                  </div>
                </div>

                {/* Help / Intro & Language Modes */}
                <div className="pt-2 border-t border-border-subtle space-y-2">
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('sanjeevani:open-onboarding'))}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-surface-secondary hover:bg-sage-wash text-xs font-bold text-primary flex items-center gap-2 cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4 text-forest dark:text-sage shrink-0" />
                    <span>{l('उपयोग गाइड दोबारा देखें', 'Show Quick Start Guide')}</span>
                  </button>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-secondary">{l('वाणी इंजन', 'Voice Engine')}</span>
                    <Link
                      to="/about"
                      className="text-xs font-bold text-forest dark:text-sage hover:underline"
                    >
                      {l('सुरक्षा व जानकारी →', 'About & Safety →')}
                    </Link>
                  </div>
                  <VoiceProviderSwitcher mode="compact" className="w-full" />
                </div>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* 108 Emergency Quick Access Pill (always independently visible) */}
          <button
            type="button"
            onClick={() => openEmergencyModal({ source: 'navbar_sos', reason: 'Emergency SOS Quick Dial' })}
            className="inline-flex items-center gap-1 min-h-[44px] min-w-[44px] px-3 rounded-xl bg-tier-red-bg text-tier-red-text border border-tier-red-border hover:brightness-95 transition-all text-xs font-bold shrink-0 cursor-pointer"
            aria-label={l('108 आपातकालीन सहायता खोलें', 'Open 108 Emergency Help')}
            title={l('आपातकालीन सहायता व परिवार कॉल खोलें', 'Open Emergency & Family Call Layer')}
          >
            <PhoneCall className="w-4 h-4 shrink-0" />
            <span>{toEnglishDigits('108')}</span>
          </button>

          <NotificationBell />

          {/* Authenticated User Dropdown OR Sign In CTA */}
          {isAuthenticated ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="hidden sm:inline-flex items-center gap-2 min-h-[44px] pl-2 pr-3 rounded-xl bg-surface border border-border-subtle hover:border-border-strong text-xs font-semibold text-primary cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-sage-wash text-forest dark:text-sage flex items-center justify-center font-bold">
                    {(user?.name || 'S')[0].toUpperCase()}
                  </span>
                  <span className="hidden md:inline max-w-[100px] truncate">{user?.name || roleBadgeLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-muted" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-[70] w-56 rounded-2xl bg-surface border border-border-subtle shadow-elevated p-1.5 animate-fadeIn text-primary"
                >
                  <div className="px-3 py-2 border-b border-border-subtle mb-1">
                    <p className="text-xs font-bold text-primary truncate">{user?.name || 'Sanjeevani User'}</p>
                    <p className="text-xs text-muted">{roleBadgeLabel} • {user?.village || 'Uttarakhand'}</p>
                  </div>

                  <DropdownMenu.Item asChild>
                    <Link
                      to="/profile"
                      className="flex items-center gap-2.5 px-3 min-h-[44px] rounded-xl text-xs font-semibold hover:bg-surface-secondary outline-none cursor-pointer"
                    >
                      <User className="w-4 h-4 text-forest dark:text-sage" />
                      <span>{l('मेरी प्रोफ़ाइल व सुरक्षा', 'Profile & Settings')}</span>
                    </Link>
                  </DropdownMenu.Item>

                  <DropdownMenu.Item asChild>
                    <Link
                      to="/about"
                      className="flex items-center gap-2.5 px-3 min-h-[44px] rounded-xl text-xs font-semibold hover:bg-surface-secondary outline-none cursor-pointer"
                    >
                      <Info className="w-4 h-4 text-forest dark:text-sage" />
                      <span>{l('संजीवनी जानकारी', 'About & Safety')}</span>
                    </Link>
                  </DropdownMenu.Item>

                  <DropdownMenu.Item asChild>
                    <Link
                      to="/design-system"
                      className="flex items-center gap-2.5 px-3 min-h-[44px] rounded-xl text-xs font-semibold hover:bg-surface-secondary outline-none cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-forest dark:text-sage" />
                      <span>{l('डिज़ाइन सिस्टम', 'Design System')}</span>
                    </Link>
                  </DropdownMenu.Item>

                  <DropdownMenu.Separator className="my-1 h-px bg-border-subtle" />

                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="flex items-center gap-2.5 px-3 min-h-[44px] rounded-xl text-xs font-bold text-tier-red-text hover:bg-tier-red-bg outline-none cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{l('लॉग आउट', 'Sign Out')}</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <Link
              to="/login"
              className="hidden sm:inline-flex btn-secondary min-h-[44px] px-4 rounded-xl text-xs items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{l('लॉगिन', 'Sign In')}</span>
            </Link>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-surface border border-border-subtle flex items-center justify-center text-primary cursor-pointer"
            aria-label={mobileOpen ? l('मेनू बंद करें', 'Close menu') : l('मेनू खोलें', 'Open navigation menu')}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* ── Mobile Slide-Down Drawer ── */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden border-t border-border-subtle bg-surface overflow-hidden"
          >
            <div className="px-4 py-4 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Mobile Nav List */}
              <div className="grid grid-cols-1 gap-1.5">
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(item.to);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-semibold min-h-[48px] transition-colors ${
                        active ? 'bg-forest text-white' : 'bg-surface-secondary/70 text-primary hover:bg-surface-secondary'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              {/* Mobile Accessibility Bar */}
              <div className="p-3 rounded-2xl bg-surface-secondary/60 border border-border-subtle space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted">
                    {l('सुगमता और रंग थीम', 'Accessibility & Theme')}
                  </span>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-border-subtle text-xs font-bold text-primary cursor-pointer"
                  >
                    {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    <span>{theme === 'dark' ? l('रात्रि', 'Dark') : l('दिन', 'Light')}</span>
                  </button>
                </div>
                <AccessibilityBar />
                <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-secondary">{l('वॉइस मॉडल', 'Voice Model')}</span>
                  <VoiceProviderSwitcher mode="compact" />
                </div>
              </div>

              {/* Auth Actions */}
              {isAuthenticated ? (
                <div className="flex items-center gap-2 pt-2 border-t border-border-subtle">
                  <Link
                    to="/profile"
                    className="btn-secondary flex-1 py-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 min-h-[48px]"
                  >
                    <User className="w-4 h-4" />
                    <span>{l('प्रोफ़ाइल', 'Profile')}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-emergency flex-1 py-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 min-h-[48px] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{l('लॉग आउट', 'Sign Out')}</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 pt-2 border-t border-border-subtle">
                  <Link
                    to="/login"
                    className="btn-secondary flex-1 py-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 min-h-[48px]"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{l('लॉगिन', 'Sign In')}</span>
                  </Link>
                  <Link
                    to="/register"
                    className="btn-primary flex-1 py-3 rounded-xl text-xs inline-flex items-center justify-center gap-1.5 min-h-[48px]"
                  >
                    <span>{l('पंजीकरण', 'Register')}</span>
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
