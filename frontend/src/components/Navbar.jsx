import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import AccessibilityBar from './AccessibilityBar';
import {
  MessageSquare, Eye, Users, Info, PhoneCall,
  LogOut, LogIn, Shield, Menu, X, User, Sun, Moon,
  ChevronDown, Sparkles, Stethoscope, Home, Activity
} from 'lucide-react';
import SanjeevaniOrb from './SanjeevaniOrb';

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, isAsha, isPatient, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, l } = useLanguage();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreDropdownOpen, setMoreDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMoreDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setMoreDropdownOpen(false);
  }, [location.pathname]);

  const morePatientLinks = [
    {
      name: l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings'),
      path: '/profile',
      icon: User,
      desc: l('व्यक्तिगत विवरण, आभा आईडी व स्वास्थ्य सेटिंग्स', 'Personal details, ABHA ID & app settings', 'Personal details, ABHA ID aur app settings')
    },
    {
      name: l('नेत्र जांच', 'Eye Screening', 'Aankh Jaanch'),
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

  // Determine mobile bottom nav items based on auth and role
  const getBottomNavItems = () => {
    if (!isAuthenticated) {
      return [
        { label: l('होम', 'Home', 'Home'), path: '/', icon: Home, active: location.pathname === '/' },
        { label: l('परिचय', 'About', 'Parichay'), path: '/about', icon: Info, active: location.pathname === '/about' },
        { label: l('लॉग इन', 'Sign In', 'Log In'), path: '/login', icon: LogIn, active: location.pathname === '/login' },
      ];
    }
    if (isAdmin) {
      return [
        { label: l('नियंत्रण कक्ष', 'Control Center', 'Control Center'), path: '/admin', icon: Shield, active: location.pathname.startsWith('/admin') },
        { label: l('परिचय', 'About', 'Parichay'), path: '/about', icon: Info, active: location.pathname === '/about' },
      ];
    }
    if (isAsha) {
      return [
        { label: l('कार्यक्षेत्र', 'Field Queue', 'Karyakshetra'), path: '/asha', icon: Users, active: location.pathname.startsWith('/asha') },
        { label: l('जांच', 'Screen', 'Jaanch'), path: '/mitra/screen', icon: Eye, active: location.pathname.includes('/screen') },
        { label: l('परिचय', 'About', 'Parichay'), path: '/about', icon: Info, active: location.pathname === '/about' },
      ];
    }
    // Patient (Mitra)
    return [
      { label: l('होम', 'Home', 'Ghar'), path: '/patient', icon: Home, active: location.pathname === '/patient' || location.pathname === '/mitra' },
      { label: l('परामर्श', 'Consult', 'Paramarsh'), path: '/patient/chat', icon: MessageSquare, active: location.pathname.includes('/chat') },
      { label: l('नेत्र जांच', 'Screening', 'Aankh Jaanch'), path: '/patient/screen', icon: Eye, active: location.pathname.includes('/screen') },
      { label: l('आरोग्य योग', 'Wellness', 'Arogya'), path: '/patient/wellness', icon: Sparkles, active: location.pathname.includes('/wellness') },
    ];
  };

  const bottomNavItems = getBottomNavItems();

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-[#0c141f]/80 backdrop-blur-2xl backdrop-saturate-180 border-b border-border-subtle px-4 sm:px-6 lg:px-8 py-2.5 transition-all select-none shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto flex items-center justify-between">

          {/* Brand */}
          <Link to={brandHomePath} className="flex items-center gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage rounded-2xl p-1 transition-transform active:scale-98">
            <div className="flex items-center justify-center shrink-0">
              <SanjeevaniOrb state="idle" size={36} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-primary">
                  Sanjeevani
                </span>
                <span className="text-[10px] bg-sage-light text-sage dark:text-booti-glow px-2 py-0.5 rounded-full font-sans font-bold tracking-wider uppercase border border-sage/20 shadow-2xs">
                  2.0
                </span>
              </div>
              <p className="text-[11px] text-muted font-sans font-medium">Healthcare that listens</p>
            </div>
          </Link>

          {/* Desktop Navigation (Apple Pill Nav) */}
          <nav className="hidden md:flex items-center gap-1 bg-black/[0.04] dark:bg-white/[0.06] backdrop-blur-xl p-1 rounded-full border border-black/[0.04] dark:border-white/[0.08] shadow-xs">
            {!isAuthenticated ? (
              /* PUBLIC NAVBAR */
              <>
                <Link
                  to="/"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t('nav_home')}
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/about'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t('nav_about')}
                </Link>
                <Link
                  to="/login"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/login'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t('login')}
                </Link>
                <Link
                  to="/register"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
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
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/admin'
                      ? 'bg-warm-indigo text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Control Center
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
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
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/asha'
                      ? 'bg-gold-warm text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Field Portal
                </Link>
                <Link
                  to="/mitra/screen"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/mitra/screen' || location.pathname === '/patient/screen'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  Screenings
                </Link>
                <Link
                  to="/about"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/about'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  About
                </Link>
              </>
            ) : (
              /* MITRA / PATIENT NAVBAR */
              <>
                <Link
                  to="/mitra"
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/mitra' || location.pathname === '/patient'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {t('nav_home')}
                </Link>

                <Link
                  to="/mitra/chat"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/mitra/chat' || location.pathname === '/patient/chat'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Stethoscope className="w-3.5 h-3.5 text-gold-warm" />
                  <span>{l('स्वास्थ्य सलाह', 'Consultation', 'Doctor Salah')}</span>
                </Link>

                <Link
                  to="/mitra/wellness"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname.includes('/wellness') || location.pathname.includes('/yoga') || location.pathname.includes('/meditation')
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-gold-warm" />
                  <span>{l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}</span>
                </Link>

                <Link
                  to="/mitra/saathi"
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    location.pathname === '/mitra/saathi' || location.pathname === '/patient/saathi' || location.pathname === '/patient/companion'
                      ? 'bg-sage text-white shadow-xs'
                      : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5 text-gold-warm" />
                  <span>{l('संजीवनी साथी', 'Companion', 'Sanjeevani Saathi')}</span>
                </Link>

                {/* More Dropdown */}
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setMoreDropdownOpen(!moreDropdownOpen)}
                    className={`flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      moreDropdownOpen ? 'bg-black/10 dark:bg-white/15 text-primary' : 'text-primary hover:text-sage hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                    aria-expanded={moreDropdownOpen}
                    aria-haspopup="true"
                  >
                    <span>{l('अधिक', 'More', 'Aur')}</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {moreDropdownOpen && (
                    <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white/85 dark:bg-[#1a2430]/90 backdrop-blur-2xl backdrop-saturate-180 border border-white/60 dark:border-white/10 p-2 z-50 animate-fadeIn space-y-1 shadow-card">
                      {morePatientLinks.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path;
                        return (
                          <Link
                            key={item.path}
                            to={item.path}
                            className={`flex items-start gap-3 p-2.5 rounded-xl transition-all ${
                              isActive ? 'bg-sage-light text-sage dark:text-booti-glow font-bold' : 'hover:bg-surface-secondary text-primary'
                            }`}
                          >
                            <Icon className="w-4 h-4 mt-0.5 text-sage shrink-0" />
                            <div>
                              <p className="text-xs font-semibold leading-tight">{item.name}</p>
                              <p className="text-[11px] text-muted leading-tight mt-1">{item.desc}</p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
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
              className="flex items-center gap-1.5 btn-emergency text-xs font-bold px-3.5 py-2 !rounded-full shadow-xs transition-all active:scale-95 min-h-[40px]"
              title="Call 108 Emergency Ambulance"
            >
              <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
              <span className="font-sans">108 SOS</span>
            </a>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              className="bg-white/75 dark:bg-white/10 backdrop-blur-md border border-border-subtle text-muted hover:text-primary rounded-full transition-all cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white/90 dark:hover:bg-white/20 shadow-2xs"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-warm" /> : <Moon className="w-4 h-4 text-primary" />}
            </button>

            {/* User Profile & Logout */}
            {isAuthenticated ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/profile"
                  className="flex items-center gap-2 bg-white/75 dark:bg-white/10 backdrop-blur-md border border-border-subtle hover:border-border-strong px-3 py-1.5 rounded-full text-xs font-semibold text-primary transition-all shadow-2xs group min-h-[40px]"
                  title="Open Profile & Settings"
                >
                  <User className="w-4 h-4 text-sage group-hover:scale-110 transition-transform" />
                  <span className="max-w-[110px] truncate">{user.name}</span>
                  <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${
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
                  className="bg-white/75 dark:bg-white/10 backdrop-blur-md border border-border-subtle text-muted hover:text-rose-soft rounded-full transition-all cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white/90 dark:hover:bg-white/20 shadow-2xs"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="hidden md:flex items-center gap-1.5 btn-primary text-xs py-2 px-4.5 min-h-[40px]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Login</span>
              </Link>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden text-primary bg-white/75 dark:bg-white/10 backdrop-blur-md border border-border-subtle p-2 rounded-full min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-white/90 dark:hover:bg-white/20"
              aria-label="Open mobile navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer (Apple Liquid Glass) */}
        {mobileOpen && (
          <div className="md:hidden mt-3 p-4 rounded-3xl bg-white/90 dark:bg-[#16202c]/95 backdrop-blur-2xl backdrop-saturate-180 border border-white/60 dark:border-white/10 space-y-3 animate-fadeIn shadow-card">
            {/* Mobile Accessibility & Language Bar */}
            <div className="bg-surface-secondary p-3 rounded-xl flex items-center justify-between gap-2 border border-border-subtle">
              <span className="text-xs font-semibold text-primary">{l('भाषा व फॉन्ट:', 'Language & Font:')}</span>
              <AccessibilityBar />
            </div>

            {!isAuthenticated ? (
              <div className="space-y-1.5">
                <Link to="/" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                  {t('nav_home')}
                </Link>
                <Link to="/about" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                  {t('nav_about')}
                </Link>
                <Link to="/login" className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold btn-primary w-full">
                  <LogIn className="w-4 h-4" /> {t('login')}
                </Link>
                <Link to="/register" className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold btn-secondary w-full">
                  <Sparkles className="w-4 h-4 text-gold-warm" /> {t('register')}
                </Link>
              </div>
            ) : (
              <div className="space-y-1.5">
                {isPatient && (
                  <>
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                      {l('संजीवनी मित्र सेवाएं', 'Sanjeevani Mitra Services', 'Sanjeevani Mitra Seva')}
                    </div>
                    <Link to="/mitra" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Home className="w-4 h-4 text-sage" /> {l('मुख्य सेवाएं', 'Main Services', 'Mukhya Seva')}
                    </Link>
                    <Link to="/mitra/chat" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Stethoscope className="w-4 h-4 text-gold-warm" /> {l('स्वास्थ्य सलाह', 'Health Consultation', 'Doctor Salah')}
                    </Link>
                    <Link to="/mitra/wellness" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Sparkles className="w-4 h-4 text-gold-warm" /> {l('आरोग्य स्टूडियो', 'Wellness Studio', 'Arogya Studio')}
                    </Link>
                    <Link to="/mitra/saathi" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Activity className="w-4 h-4 text-rose-soft" /> {l('संजीवनी साथी', 'Companion', 'Sanjeevani Saathi')}
                    </Link>
                    <Link to="/mitra/screen" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Eye className="w-4 h-4 text-sage" /> {l('नेत्र जांच', 'Eye Screening', 'Aankh Jaanch')}
                    </Link>
                    <Link to="/about" className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Info className="w-4 h-4 text-gold-warm" /> {l('संजीवनी के बारे में', 'About Sanjeevani', 'Sanjeevani ke baare mein')}
                    </Link>
                  </>
                )}

                {isAsha && (
                  <>
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">ASHA Field Portal</div>
                    <Link to="/asha" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-gold-warm text-white">
                      <Users className="w-4 h-4" /> Field Dashboard
                    </Link>
                    <Link to="/mitra/screen" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Eye className="w-4 h-4 text-sage" /> Screenings
                    </Link>
                    <Link to="/about" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Info className="w-4 h-4 text-gold-warm" /> About
                    </Link>
                  </>
                )}

                {isAdmin && (
                  <>
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">Admin Control Center</div>
                    <Link to="/admin" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-warm-indigo text-white">
                      <Shield className="w-4 h-4" /> Control Center
                    </Link>
                    <Link to="/about" className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary">
                      <Info className="w-4 h-4 text-gold-warm" /> About
                    </Link>
                  </>
                )}

                <div className="pt-2 border-t border-border-subtle space-y-2">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary border border-border-subtle">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-sage-light text-sage dark:text-booti-glow flex items-center justify-center font-bold text-xs shrink-0">
                        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-primary block truncate">{user?.name || 'User'}</span>
                        <span className="text-[11px] text-muted block truncate">{user?.village || user?.email || ''}</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sage text-white uppercase tracking-wider shrink-0">
                      {user?.role === 'admin' ? 'Admin' : user?.role === 'asha' ? 'ASHA' : 'Mitra'}
                    </span>
                  </div>

                  <Link
                    to="/profile"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-primary hover:bg-surface-secondary"
                  >
                    <User className="w-4 h-4 text-sage" />
                    <span>{l('प्रोफाइल व सेटिंग्स', 'Profile & Settings', 'Profile aur Settings')}</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2 w-full px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-soft hover:bg-rose-soft/10 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{l('लॉग आउट', 'Sign Out', 'Sign Out')} ({user?.name || ''})</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Apple Liquid Glass Mobile Bottom Navigation Dock (Hidden on Chat to give composer 100% space) */}
      {!location.pathname.includes('/chat') && (
        <nav
          aria-label="Mobile Bottom Navigation Bar"
          className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-white/85 dark:bg-[#141d27]/90 backdrop-blur-2xl backdrop-saturate-180 rounded-full px-2 py-1.5 flex items-center justify-around shadow-card border border-white/60 dark:border-white/10"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          {bottomNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`min-h-[48px] flex-1 flex flex-col items-center justify-center gap-1 rounded-full text-xs font-bold transition-all ${
                  item.active 
                    ? 'bg-sage text-white shadow-xs' 
                    : 'text-muted hover:text-primary'
                }`}
              >
                <Icon className={`w-5 h-5 transition-transform ${item.active ? 'scale-110' : ''}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
          {/* 108 SOS emergency button */}
          <a
            href="tel:108"
            className="min-h-[48px] flex-1 flex flex-col items-center justify-center gap-1 rounded-full text-xs font-bold text-emergency bg-emergency/10 border border-emergency/30 hover:bg-emergency/20 transition-all"
            title={l('108 आपातकालीन एम्बुलेंस को कॉल करें', 'Call 108 Emergency Ambulance')}
          >
            <PhoneCall className="w-5 h-5 animate-pulse" />
            <span>{l('108 आपात', '108 SOS', '108 SOS')}</span>
          </a>
        </nav>
      )}
    </>
  );
}
