import React from 'react';
import { ShieldAlert, Volume2, PhoneCall, Sparkles, MessageSquare, ArrowLeft } from 'lucide-react';

export default function CompanionSupportTab({
  demoEmergencyPhone,
  getEmergencyTelUri,
  speakCue,
  onEnterChat,
  onBackToHub,
  l,
}) {
  const helplines = [
    {
      icon: '🧠',
      number: '14416',
      name: 'Tele-MANAS',
      sub: l('मानसिक स्वास्थ्य परामर्श • टोल-फ्री • 24/7', 'Mental health counseling • Toll-free • 24/7'),
      speak: l('टेली-मानस हेल्पलाइन 14416। मन की परेशानी के लिए निशुल्क बात करें।', 'Tele MANAS mental health helpline 14416.'),
    },
    {
      icon: '🌸',
      number: '1800-599-0019',
      name: 'Kiran / Vandrevala Helpline',
      sub: l('भावनात्मक संबल व संकट सहायता', '24/7 emotional distress support'),
      speak: l('भावनात्मक संबल हेल्पलाइन 1800-599-0019।', 'Emotional crisis support helpline.'),
    },
    {
      icon: '👵',
      number: '14567',
      name: l('वरिष्ठ नागरिक हेल्पलाइन (Elderline)', 'Elderline Senior Support'),
      sub: l('बुजुर्गों हेतु सम्मानजनक सहायता', 'National helpline for senior citizens'),
      speak: l('वरिष्ठ नागरिक हेल्पलाइन 14567।', 'Elderline senior citizen helpline.'),
    },
    {
      icon: '🚑',
      number: demoEmergencyPhone,
      name: l('108 आपातकालीन डेमो लाइन', '108 Emergency Guidance (Demo Line)'),
      sub: l('ब्राउज़र डेमो कॉल रूट (वास्तविक 108 फोन से मिलाएं)', 'Demo test number — dial 108 directly on your phone in a real emergency'),
      speak: l('आपात स्थिति में अपने फोन से 108 या 112 डायल करें।', 'In a real emergency, dial 108 or 112 on your phone.'),
    },
  ];

  const tips = [
    {
      icon: '🌬️',
      label: l('गहरी सांस लें', 'Take Deep Breaths'),
      sub: l('5 बार नाक से धीमी सांस', '5 slow nasal breaths'),
      action: l('आँखें बंद करें। नाक से 5 बार धीमी गहरी सांस लें।', 'Close your eyes and take 5 slow gentle breaths.'),
    },
    {
      icon: '🚶',
      label: l('थोड़ा टहलें', 'Gentle Walk'),
      sub: l('5 मिनट खुली हवा में', '5 minutes in fresh air'),
      action: l('थोड़ी देर ताजी हवा में धीरे-धीरे टहलें।', 'Walk gently for five minutes in fresh air.'),
    },
    {
      icon: '🍵',
      label: l('गुनगुनी चाय', 'Warm Sip'),
      sub: l('आराम से बैठकर पिएं', 'Sit calmly with warm tea or water'),
      action: l('आराम से बैठकर गुनगुना पानी या चाय पिएं।', 'Sit down peacefully and sip warm water or tea.'),
    },
    {
      icon: '🙏',
      label: l('शांत विश्राम', 'Quiet Prayer / Pause'),
      sub: l('मन को हल्का करें', 'Rest your thoughts quietly'),
      action: l('कुछ पल शांति में बैठकर मन को शांत करें।', 'Sit quietly for a moment to calm your thoughts.'),
    },
    {
      icon: '💤',
      label: l('आराम करें', 'Rest Eyes'),
      sub: l('आंखें बंद कर लेटें', 'Lie down briefly and rest'),
      action: l('थोड़ी देर लेटकर आंखें बंद करें और शरीर ढीला छोड़ें।', 'Rest quietly with your eyes closed.'),
    },
    {
      icon: '🤝',
      label: l('साथी से कहें', 'Talk Openly'),
      sub: l('मन की कोई भी बात', 'Share what is on your mind'),
      action: l('किसी प्रियजन या साथी से मन की बात कहें।', 'Speak with a loved one or open Companion Chat.'),
    },
  ];

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl sm:text-2xl font-bold text-primary flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-emergency" aria-hidden="true" />
            <span>{l('सहायता व सुकून', 'Helpline & Crisis Support')}</span>
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {l(
              'गंभीर तनाव या संकट में तुरंत प्रशिक्षित परामर्शदाताओं से बात करें — 24 घंटे निःशुल्क मदद उपलब्ध',
              'Reach trained counselors 24/7 toll-free if you feel overwhelmed or in emotional crisis'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            speakCue(
              l(
                'संकट के समय 14416 टेली-मानस या 14567 एल्डरलाइन पर निःशुल्क कॉल करें।',
                'You can call 14416 Tele-MANAS or 14567 Elderline toll-free anytime.'
              ),
              'hi-IN'
            )
          }
          className="btn-secondary min-h-[44px] px-4 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer w-fit"
        >
          <Volume2 className="w-4 h-4 text-forest dark:text-sage" />
          <span>{l('सुनें', 'Listen')}</span>
        </button>
      </div>

      {/* SOS Helpline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {helplines.map((h) => (
          <a
            key={h.number}
            href={getEmergencyTelUri(h.number)}
            onClick={() => speakCue(h.speak, 'hi-IN')}
            className="clean-card min-h-[84px] p-4 sm:p-5 flex items-center gap-4 hover:border-emergency/40 transition-all cursor-pointer group"
          >
            <div className="w-12 h-12 rounded-xl bg-tier-red-bg text-emergency flex items-center justify-center text-2xl shrink-0">
              {h.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-serif font-bold text-base text-primary leading-tight">{h.name}</p>
              <p className="text-sm font-bold text-emergency mt-0.5">{h.number}</p>
              <p className="text-xs text-muted mt-0.5">{h.sub}</p>
            </div>
            <PhoneCall className="w-5 h-5 text-emergency shrink-0" aria-hidden="true" />
          </a>
        ))}
      </div>

      {/* Self-Care Rituals */}
      <div className="clean-card p-5 space-y-4">
        <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-forest dark:text-sage" aria-hidden="true" />
          <span>{l('अपना ख्याल रखें • 6 सरल अभ्यास', 'Grounding Self-Care • 6 Simple Steps')}</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {tips.map((tip) => (
            <button
              key={tip.label}
              type="button"
              onClick={() => speakCue(tip.action, 'hi-IN')}
              className="clean-card-interactive flex flex-col items-center gap-1.5 p-3.5 text-center cursor-pointer min-h-[100px]"
            >
              <span className="text-2xl">{tip.icon}</span>
              <span className="text-xs font-bold text-primary">{tip.label}</span>
              <span className="text-xs text-muted">{tip.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Saathi CTA */}
      <button
        type="button"
        onClick={onEnterChat}
        className="btn-primary w-full min-h-[48px] flex items-center justify-center gap-3 p-4 rounded-2xl font-bold text-sm sm:text-base transition-colors shadow-xs cursor-pointer"
      >
        <MessageSquare className="w-5 h-5" />
        <span>{l('साथी से बात करें', 'Speak with Companion')}</span>
      </button>

      {/* Bottom Return */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={onBackToHub}
          className="min-h-[44px] px-4 inline-flex items-center gap-2 text-xs font-bold text-forest dark:text-sage hover:underline cursor-pointer rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{l('साथी मुख्य द्वार पर वापस जाएं', 'Back to Saathi Hub')}</span>
        </button>
      </div>
    </div>
  );
}
