import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import AccessibilityBar from './AccessibilityBar';
import {
  MessageSquare, Eye, Users, Info, PhoneCall,
  LogOut, LogIn, Shield, Menu, X, User, Sun, Moon,
  ChevronDown, Sparkles, Stethoscope, Home, Activity, Settings
} from 'lucide-react';
import SanjeevaniOrb from './SanjeevaniOrb';

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, isAsha, isPatient, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, l } = useLanguage();

  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const morePatientLinks = [
    {
      name: l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings'),
      path: '/profile',
      icon: User,
      desc: l('व्यक्तिगत विवरण, आभा आईडी व स्वास्थ्य सेटिंग्स', 'Personal details, ABHA ID & app settings', 'Personal details, ABHA ID aur app settings')
    },
    {
      name: l('नेत्र व त्वचा जांच', 'Eye Screening', 'Aankh Jaanch'),
      path: '/mitra/screen',
      icon: Eye,
      desc: l('गैर-आक्रामक एनीमिया व पीलिया प्राथमिक जांच', 'Non-invasive anemia & jaundice screening', 'Non-invasive anemia aur peeliya screening')
    },
    {
      name: l('संजीवनी के बारे में', 'About Sanjeevani', 'Sanjeevani ke baare mein'),
      path: '/about',
      icon: Info,
      desc: l('परियोजना मिशन, टीम व सुरक्षित स्वास्थ्य एआई', 'Project mission, team & ethical health AI', 'Mission, team aur surakshit swasthya AI')
    },
  ];

  const brandHomePath = !isAuthenticated
    ? '/'
    : isAdmin
      ? '/admin'
      : isAsha
        ? '/asha'
        : '/mitra';

  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-md border-b border-border-subtle px-4 sm:px-6 lg:px-8 py-2.5 transition-all select-none shadow-xs">
      <div className="max-w-7xl mx-auto flex items-center justify-between">

        {/* Brand */}
        <Link
          to={brandHomePath}
          className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage rounded-2xl p-1 transition-transform active:scale-98"
        >
          <div className="flex items-center justify-center shrink-0" aria-hidden="true">
            <SanjeevaniOrb state="idle" size={34} />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-primary">
                Sanjeevani AI
              </span>
              <span aria-hidden="true" className="text-xs bg-sage-light text-sage dark:text-booti-glow px-2 py-0.5 rounded-full font-sans font-bold tracking-wider uppercase border border-sage/20">
                AI Care
              </span>
            </div>
            <p aria-hidden="true" className="text-xs text-muted font-sans font-medium">Healthcare that listens</p>
          </div>
        </Link>

        {/* Desktop Navigation (Apple Pill Nav) */}
        <nav
          aria-label="Desktop Primary Navigation"
          className="hidden md:flex items-center gap-1 bg-black/[0.04] dark:bg-white/[0.06] backdrop-blur-xl p-1 rounded-full border border-black/[0.04] dark:border-white/[0.08] shadow-xs"
        >
          {!isAuthenticated ? (
            /* PUBLIC NAVBAR */
            <>
              <Link
                to="/"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/'
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {t('nav_home')}
              </Link>
              <Link
                to="/about"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/about'
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {t('nav_about')}
              </Link>
              <Link
                to="/login"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/login'
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {t('login')}
              </Link>
              <Link
                to="/register"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-gold-warm ${
                  location.pathname === '/register'
                    ? 'bg-gold-warm text-white shadow-xs'
                    : 'text-gold-warm hover:bg-gold-warm/10'
                }`}
              >
                {t('register')}
              </Link>
            </>
          ) : isAdmin ? (
            /* ADMIN NAVBAR */
            <>
              <Link
                to="/admin"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-warm-indigo ${
                  location.pathname === '/admin'
                    ? 'bg-warm-indigo text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                Control Center
              </Link>
              <Link
                to="/about"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/about'
                    ? 'bg-warm-indigo text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                About
              </Link>
            </>
          ) : isAsha ? (
            /* ASHA NAVBAR */
            <>
              <Link
                to="/asha"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-gold-warm ${
                  location.pathname === '/asha'
                    ? 'bg-gold-warm text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                Field Portal
              </Link>
              <Link
                to="/mitra/screen"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname.includes('/screen')
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                Screenings
              </Link>
              <Link
                to="/about"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/about'
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                About
              </Link>
            </>
          ) : (
            /* MITRA / CITIZEN NAVBAR */
            <>
              <Link
                to="/mitra"
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname === '/mitra'
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {t('nav_home')}
              </Link>

              <Link
                to="/mitra/chat"
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname.includes('/chat')
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 text-gold-warm" />
                <span>{l('स्वास्थ्य सलाह', 'Consultation', 'Doctor Salah')}</span>
              </Link>

              <Link
                to="/mitra/wellness"
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname.includes('/wellness')
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-gold-warm" />
                <span>{l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}</span>
              </Link>

              <Link
                to="/mitra/saathi"
                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:ring-sage ${
                  location.pathname.includes('/saathi')
                    ? 'bg-sage text-white shadow-xs'
                    : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-gold-warm" />
                <span>{l('संजीवनी साथी', 'Companion', 'Sanjeevani Saathi')}</span>
              </Link>

              {/* Accessible Radix DropdownMenu for "More" */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-sage"
                  >
                    <span>{l('अधिक', 'More', 'Aur')}</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="w-72 rounded-2xl bg-surface/95 dark:bg-[#1a2430]/95 backdrop-blur-2xl border border-border-subtle p-2 z-50 shadow-card animate-fadeIn space-y-1 focus:outline-none"
                  >
                    {morePatientLinks.map((item) => {
                      const Icon = item.icon;
                      const isActive = location.pathname === item.path;
                      return (
                        <DropdownMenu.Item key={item.path} asChild>
                          <Link
                            to={item.path}
                            className={`flex items-start gap-3 p-2.5 rounded-xl transition-all cursor-pointer focus:outline-none focus:bg-surface-secondary ${
                              isActive ? 'bg-sage-light text-sage dark:text-booti-glow font-bold' : 'hover:bg-surface-secondary text-primary'
                            }`}
                          >
                            <Icon className="w-4 h-4 mt-0.5 text-sage shrink-0" />
                            <div>
                              <p className="text-xs font-semibold leading-tight">{item.name}</p>
                              <p className="text-xs text-muted leading-tight mt-1">{item.desc}</p>
                            </div>
                          </Link>
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </>
          )}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Accessibility scaling & language */}
          <div className="hidden sm:block">
            <AccessibilityBar />
          </div>

          {/* Emergency 108 SOS Pill */}
          <a
            href="tel:108"
            aria-label={l('108 SOS आपातकालीन एम्बुलेंस को कॉल करें', '108 SOS - Call Emergency Ambulance', '108 SOS Ambulance Call')}
            className="flex items-center gap-1.5 btn-emergency text-xs font-bold px-3.5 py-2 !rounded-full shadow-xs transition-all active:scale-95 min-h-[44px] focus-visible:ring-2 focus-visible:ring-emergency"
            title={l('108 आपातकालीन एम्बुलेंस', 'Call 108 Emergency Ambulance', '108 Ambulance')}
          >
            <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
            <span className="font-sans">108 SOS</span>
          </a>

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            className="bg-surface border border-border-subtle text-muted hover:text-primary rounded-full transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-surface-secondary shadow-2xs focus-visible:ring-2 focus-visible:ring-sage"
            aria-label={theme === 'dark' ? l('लाइट मोड सक्षम करें', 'Switch to light mode', 'Light mode lagayein') : l('डार्क मोड सक्षम करें', 'Switch to dark mode', 'Dark mode lagayein')}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-warm" /> : <Moon className="w-4 h-4 text-primary" />}
          </button>

          {/* User Profile & Logout (Desktop) */}
          {isAuthenticated ? (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/profile"
                className="flex items-center gap-2 bg-surface border border-border-subtle hover:border-border-strong px-3 py-1.5 rounded-full text-xs font-semibold text-primary transition-all shadow-2xs group min-h-[44px] focus-visible:ring-2 focus-visible:ring-sage"
                title={l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings')}
              >
                <User className="w-4 h-4 text-sage group-hover:scale-110 transition-transform" />
                <span className="max-w-[110px] truncate">{user.name}</span>
                <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded-full ${
                  isAdmin ? 'bg-warm-indigo text-white' :
                  isAsha ? 'bg-gold-warm text-white' :
                  'bg-sage text-white'
                }`}>
                  {isAdmin ? 'Admin' : isAsha ? 'ASHA' : 'Mitra'}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="bg-surface border border-border-subtle text-muted hover:text-rose-soft rounded-full transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-surface-secondary shadow-2xs focus-visible:ring-2 focus-visible:ring-rose-soft"
                title={l('लॉग आउट', 'Sign Out', 'Sign Out')}
                aria-label={l('लॉग आउट', 'Sign Out', 'Sign Out')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden md:flex items-center gap-1.5 btn-primary text-xs py-2 px-4.5 min-h-[44px] focus-visible:ring-2 focus-visible:ring-sage"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{l('लॉग इन', 'Sign In', 'Log In')}</span>
            </Link>
          )}

          {/* Mobile Quick Settings & Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden text-primary bg-surface border border-border-subtle p-2 rounded-full min-h-[48px] min-w-[48px] flex items-center justify-center hover:bg-surface-secondary focus-visible:ring-2 focus-visible:ring-sage"
            aria-label={mobileOpen ? l('मेनू बंद करें', 'Close menu', 'Menu band karein') : l('क्विक सेटिंग्स मेनू खोलें', 'Open quick settings menu', 'Menu kholein')}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Settings className="w-5 h-5 text-muted" />}
          </button>
        </div>
      </div>

      {/* Streamlined Mobile Settings Drawer */}
      {mobileOpen && (
        <div className="md:hidden mt-3 p-4 rounded-3xl bg-surface/95 backdrop-blur-2xl border border-border-subtle space-y-3 animate-fadeIn shadow-card">
          {/* Mobile Accessibility & Language Bar */}
          <div className="bg-surface-secondary p-3 rounded-2xl flex flex-col gap-2 border border-border-subtle">
            <span className="text-xs font-semibold text-primary">{l('भाषा व फॉन्ट सेटिंग्स:', 'Language & Font Display:', 'Bhasha aur Font:')}</span>
            <AccessibilityBar />
          </div>

          {!isAuthenticated ? (
            <div className="space-y-2 pt-1">
              <Link to="/about" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-primary hover:bg-surface-secondary">
                <Info className="w-4 h-4 text-sage" />
                <span>{l('संजीवनी परिचय व मिशन', 'About Sanjeevani Mission', 'Sanjeevani Parichay')}</span>
              </Link>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link to="/login" className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold btn-primary min-h-[48px]">
                  <LogIn className="w-4 h-4" /> <span>{t('login')}</span>
                </Link>
                <Link to="/register" className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold btn-secondary min-h-[48px]">
                  <Sparkles className="w-4 h-4 text-gold-warm" /> <span>{t('register')}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-surface-secondary border border-border-subtle">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-sage-light text-sage flex items-center justify-center font-bold text-xs shrink-0">
                    {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-primary block truncate">{user?.name || 'User'}</span>
                    <span className="text-xs text-muted block truncate">{user?.village || user?.email || ''}</span>
                  </div>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sage text-white uppercase tracking-wider shrink-0">
                  {user?.role === 'admin' ? 'Admin' : user?.role === 'asha' ? 'ASHA' : 'Mitra'}
                </span>
              </div>

              <Link
                to="/profile"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-primary hover:bg-surface-secondary min-h-[48px]"
              >
                <User className="w-4 h-4 text-sage" />
                <span>{l('प्रोफाइल व सेटिंग्स देखें', 'View Profile & Settings', 'Profile aur Settings')}</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-2.5 w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-soft hover:bg-rose-soft/10 cursor-pointer min-h-[48px]"
              >
                <LogOut className="w-4 h-4" />
                <span>{l('लॉग आउट', 'Sign Out', 'Sign Out')} ({user?.name || ''})</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
