import React, { useState } from 'react';
import {
  Heart, PhoneCall, Mic, Sparkles, Check, AlertTriangle, AlertCircle,
  Info, Stethoscope, Eye, ShieldCheck, ChevronRight, RefreshCw, Send,
  Trash2, Search, ArrowRight, Sun, Moon, EyeOff
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Button,
  IconButton,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
  Drawer,
  DrawerTrigger,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  SimpleTooltip,
  Badge,
  TierBadge,
  Skeleton,
  Input,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  OTPInput,
  Switch,
  Progress,
  EmptyState,
  ErrorState,
  showToast,
  durations,
  easings,
  spacing,
  radius,
  elevation
} from './index';

export default function DesignSystemShowcase() {
  const { theme, toggleTheme, highContrast: isHighContrast, toggleHighContrast } = useTheme();
  const { lang, setLang, l } = useLanguage();

  const [otpValue, setOtpValue] = useState('1234');
  const [switchChecked, setSwitchChecked] = useState(true);
  const [progressVal, setProgressVal] = useState(65);
  const [inputValue, setInputValue] = useState('');
  const [inputError, setInputError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-mist text-primary p-4 sm:p-8 lg:p-12 space-y-12 max-w-7xl mx-auto transition-colors duration-300">
      
      {/* ── Top Header & Controls Strip ── */}
      <div className="clean-card p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-b-2 border-forest/30">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-forest animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-widest text-forest dark:text-sage">
              Sanjeevani 2.0 Design System
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-bold text-primary">
            Himalayan Sanctuary UI Primitives
          </h1>
          <p className="text-xs sm:text-sm text-secondary max-w-xl">
            Single source of truth for Apple/Material-grade accessible components. Certified WCAG 2.2 AA / AAA across 3 themes and 3 languages.
          </p>
        </div>

        {/* Live Theme & Language Switchers */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Language Toggle */}
          <div className="inline-flex rounded-xl bg-surface-secondary p-1 border border-border-subtle">
            {['hi', 'en', 'hinglish'].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setLang(item)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                  lang === item
                    ? 'bg-surface text-primary shadow-xs'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                {item === 'hi' ? 'हिन्दी' : item === 'en' ? 'English' : 'Hinglish'}
              </button>
            ))}
          </div>

          {/* Theme Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-secondary px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer min-h-[44px]"
            title="Toggle Light / Dark"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-warm" /> : <Moon className="w-4 h-4 text-forest" />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          {/* Dhoop High-Contrast Mode Toggle */}
          <button
            type="button"
            onClick={toggleHighContrast}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer min-h-[44px] border ${
              isHighContrast
                ? 'bg-warm-indigo text-white border-white'
                : 'bg-surface text-primary border-border-strong hover:bg-surface-secondary'
            }`}
            title="Toggle High Contrast Dhoop Mode"
          >
            <EyeOff className="w-4 h-4" />
            <span>{isHighContrast ? 'Dhoop Active' : 'Dhoop Mode'}</span>
          </button>
        </div>
      </div>

      {/* ── Section 1: Buttons & Interactive Tap Targets ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">1. Buttons & Touch Targets (≥ 48px)</h2>
          <p className="text-xs sm:text-sm text-secondary">
            Primary, voice-hero, emergency 108, secondary, gold, ghost, and outline variants with loading and icon states.
          </p>
        </div>

        <div className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="primary" leftIcon={Stethoscope}>
              {l('प्राथमिक परामर्श', 'Start Consult', 'Consult')}
            </Button>

            <Button variant="voice-hero">
              <Mic className="w-5 h-5 mr-1 animate-pulse" />
              <span>{l('बोलकर परामर्श शुरू करें', 'Start Voice Consultation')}</span>
            </Button>

            <Button variant="emergency" leftIcon={PhoneCall}>
              <span>{l('108 आपातकालीन कॉल', 'Call 108 Emergency')}</span>
            </Button>

            <Button variant="secondary" rightIcon={ArrowRight}>
              {l('सेकेंडरी बटन', 'Secondary Action')}
            </Button>

            <Button variant="gold" leftIcon={Sparkles}>
              {l('आयुष उपचार', 'AYUSH Remedy')}
            </Button>

            <Button variant="outline">
              {l('आउटलाइन', 'Outline Button')}
            </Button>

            <Button variant="ghost">
              {l('घोस्ट', 'Ghost Action')}
            </Button>
          </div>

          {/* Loading & Disabled States */}
          <div className="pt-4 border-t border-border-subtle flex flex-wrap items-center gap-4">
            <Button variant="primary" isLoading loadingText="विश्लेषण हो रहा है...">
              Loading
            </Button>

            <Button variant="emergency" isLoading loadingText="Connecting 108...">
              Loading
            </Button>

            <Button variant="primary" disabled>
              Disabled Action
            </Button>

            {/* Icon Buttons */}
            <div className="flex items-center gap-2">
              <IconButton icon={Heart} aria-label="Save to favorites" variant="secondary" />
              <IconButton icon={PhoneCall} aria-label="Emergency call" variant="emergency" />
              <IconButton icon={Trash2} aria-label="Delete item" variant="ghost" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 2: Clinical MTS Tier Badges & Status Badges ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">2. Manchester Triage System (MTS) Tier Badges</h2>
          <p className="text-xs sm:text-sm text-secondary">
            Color-coded clinical indicators. Red tier triggers subtle safe pulsing; all tiers feature icon + label together.
          </p>
        </div>

        <div className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <TierBadge tier="Red" language={lang} size="lg" />
            <TierBadge tier="Yellow" language={lang} size="lg" />
            <TierBadge tier="Green" language={lang} size="lg" />
            <TierBadge tier="Info" language={lang} size="lg" />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border-subtle">
            <Badge variant="sage">{l('सत्यापित आयुष', 'Verified AYUSH')}</Badge>
            <Badge variant="gold">{l('आशा कार्यकर्ता', 'ASHA Worker')}</Badge>
            <Badge variant="emergency">{l('तत्काल', 'Urgent')}</Badge>
            <Badge variant="info">{l('टेली-मानस', 'Tele-MANAS')}</Badge>
            <Badge variant="outline">{l('ऑफ़लाइन सुरक्षित', 'Offline Cached')}</Badge>
          </div>
        </div>
      </section>

      {/* ── Section 3: Accessible Form Inputs & OTP ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">3. Form Primitives & Tactile OTP Input</h2>
          <p className="text-xs sm:text-sm text-secondary">
            Min 48px touch inputs with aria-describedby errors, helper hints, and numeric auto-advancing OTP boxes.
          </p>
        </div>

        <div className="clean-card p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <Input
              label={l('मोबाइल नंबर या यूज़रनेम', 'Mobile Number or Username')}
              placeholder="e.g. 9876543210"
              leftIcon={PhoneCall}
              helperText={l('10 अंकों का पंजीकृत मोबाइल नंबर दर्ज करें', 'Enter 10-digit registered number')}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
            />

            <Input
              label={l('सत्यापन त्रुटि उदाहरण', 'Validation Error Field')}
              placeholder="Invalid entry test"
              error={inputError || l('अमान्य फोन नंबर प्रारूप (10 अंक आवश्यक)', 'Invalid phone format (10 digits required)')}
              value="987"
              onChange={() => {}}
            />
          </div>

          {/* Radix Select Dropdown */}
          <div className="max-w-xs space-y-1.5">
            <label className="block text-xs sm:text-sm font-bold text-primary">
              {l('पसंदीदा भाषा चुनें', 'Select Consultation Language')}
            </label>
            <Select defaultValue="hi">
              <SelectTrigger aria-label="Choose consultation language">
                <SelectValue placeholder="Choose language" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hi">हिन्दी (Hindi)</SelectItem>
                <SelectItem value="garh">गढ़वाली (Garhwali)</SelectItem>
                <SelectItem value="kum">कुमाऊँनी (Kumaoni)</SelectItem>
                <SelectItem value="en">English (UK/India)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tactile 6-Digit OTP */}
          <div className="space-y-2 pt-4 border-t border-border-subtle">
            <label className="block text-xs sm:text-sm font-bold text-primary text-center">
              {l('6-अंकों का सत्यापन कोड (OTP)', '6-Digit Verification Code (OTP)')}
            </label>
            <OTPInput value={otpValue} onChange={setOtpValue} length={6} />
            <p className="text-xs text-muted text-center">
              Current OTP value: <strong className="font-mono">{otpValue}</strong>
            </p>
          </div>
        </div>
      </section>

      {/* ── Section 4: Modals, Drawers & Tabs ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">4. Dialog, Drawer & Tabs</h2>
          <p className="text-xs sm:text-sm text-secondary">
            Consolidated accessible Radix Dialog (focus trap, ESC, scroll lock) and mobile-responsive Bottom Sheet Drawer.
          </p>
        </div>

        <div className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Dialog Trigger */}
            <Button variant="primary" onClick={() => setDialogOpen(true)}>
              Open Accessible Dialog
            </Button>

            {/* Drawer Trigger */}
            <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
              Open Bottom Sheet / Drawer
            </Button>

            {/* Toast Triggers */}
            <Button
              variant="outline"
              onClick={() => showToast.success(l('नुस्खा सुरक्षित हो गया! 🌿', 'Remedy saved to profile!'))}
            >
              Trigger Success Toast
            </Button>

            <Button
              variant="outline"
              onClick={() => showToast.error(l('कनेक्शन त्रुटि: 108 डायल करें', 'Offline: Call 108 for emergency'))}
            >
              Trigger Error Toast
            </Button>
          </div>

          {/* Unified Dialog Demo */}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <div className="w-10 h-10 rounded-xl bg-forest/10 text-forest dark:text-sage flex items-center justify-center mb-2">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <DialogTitle>क्लिनिकल रेफरल पुष्टि</DialogTitle>
                <DialogDescription>
                  This accessible dialog features focus trap, portal rendering, body scroll-lock, and Escape dismissal.
                </DialogDescription>
              </DialogHeader>
              <div className="p-4 rounded-xl bg-surface-secondary text-xs space-y-2 border border-border-subtle">
                <p><strong>Patient:</strong> कमला देवी (Gopeshwar CHC)</p>
                <p><strong>Triage Tier:</strong> Yellow Priority 2</p>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="secondary" size="sm">Cancel</Button>
                </DialogClose>
                <Button variant="primary" size="sm" onClick={() => setDialogOpen(false)}>
                  Confirm Referral
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Unified Drawer Demo */}
          <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DrawerContent side="bottom" className="max-w-lg mx-auto">
              <DrawerHeader>
                <DrawerTitle>परामर्श सत्र इतिहास (Consultation History)</DrawerTitle>
                <DrawerDescription>
                  Swipe down or click close to dismiss. Perfect for mobile navigation & session drawers.
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-3 py-2">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-primary">Session #{item} • Chest Discomfort</p>
                      <p className="text-xs text-muted">23 Nov 2026 • MTS Yellow</p>
                    </div>
                    <TierBadge tier="Yellow" size="sm" />
                  </div>
                ))}
              </div>
            </DrawerContent>
          </Drawer>

          {/* Tabs Primitive */}
          <div className="pt-4 border-t border-border-subtle">
            <Tabs defaultValue="overview">
              <TabsList>
                <TabsTrigger value="overview">आरोग्य हब (Hub)</TabsTrigger>
                <TabsTrigger value="remedies">आयुष नुस्खे (Remedies)</TabsTrigger>
                <TabsTrigger value="history">सत्र इतिहास (History)</TabsTrigger>
              </TabsList>
              <TabsContent value="overview">
                <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle text-xs">
                  Hub Tab Content: Bento action cards and daily health checkups.
                </div>
              </TabsContent>
              <TabsContent value="remedies">
                <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle text-xs">
                  Remedies Tab Content: CCRAS herbal formulations & tea preparations.
                </div>
              </TabsContent>
              <TabsContent value="history">
                <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle text-xs">
                  History Tab Content: Past verified encounters and encrypted QR codes.
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </section>

      {/* ── Section 5: Toggle Switch & Progress Bar ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">5. Toggles & Progress Bars</h2>
        </div>

        <div className="clean-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between max-w-sm">
            <span className="text-xs sm:text-sm font-semibold text-primary">
              आवाज़ संकेत सक्षम करें (Voice Guidance Audio)
            </span>
            <Switch
              checked={switchChecked}
              onChange={setSwitchChecked}
              aria-label="Toggle voice guidance audio"
            />
          </div>

          <div className="space-y-2 max-w-md">
            <div className="flex justify-between text-xs font-semibold text-secondary">
              <span>दैनिक प्राणायाम प्रगति (Daily Breathwork)</span>
              <span>{progressVal}%</span>
            </div>
            <Progress
              value={progressVal}
              max={100}
              color="forest"
              aria-label="Daily Breathwork Progress"
            />
          </div>
        </div>
      </section>

      {/* ── Section 6: Empty & Error States ── */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary">6. Empty & Error States</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <EmptyState
            title={l('कोई पिछला परामर्श नहीं', 'No Past Consultations')}
            description={l('जब आप परामर्श लेंगे, आपका डिजिटल पर्चा और इतिहास यहाँ दिखाई देगा।', 'Your clinical consultation history will appear here.')}
            actionLabel={l('नया परामर्श शुरू करें', 'Start First Consultation')}
            onAction={() => showToast.info('Navigating to consultation...')}
          />

          <ErrorState
            title={l('नेटवर्क संपर्क बाधित', 'Network Offline')}
            message={l('3G नेटवर्क कमजोर है। संजीवनी ऑफलाइन इंजन सक्रिय है।', 'Local offline triage engine is active.')}
            onRetry={() => showToast.success('Reconnected!')}
          />
        </div>
      </section>

    </div>
  );
}
