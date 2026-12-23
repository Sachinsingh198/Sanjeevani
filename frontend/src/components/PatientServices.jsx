import { useNavigate } from 'react-router-dom'
import { enableLiveSpeaker } from '../api/liveSpeaker'
import { useLanguage } from '../context/LanguageContext'
import { useEmergency } from '../context/EmergencyContext'
import ServiceCard from './ServiceCard'

export default function PatientServices({liveVoice=false, onChecklist, checklistSummary, checklistPreview}) {
  const {l} = useLanguage()
  const {openEmergencyModal} = useEmergency()
  const navigate = useNavigate()

  return <>
    <section className="patient-section">
      <h2>{l('आज आपको क्या चाहिए?', 'How can we help today?')}</h2>
      <div className="patient-cards">
        <ServiceCard preview="chat" to="/mitra/chat"
          title={l('लक्षणों की जाँच', 'Symptom check')}
          desc={l('चैट में लक्षण बताएं या फ़ोटो भेजें।', 'Chat about symptoms or share a photo.')}/>
        <ServiceCard preview="voice" to={liveVoice ? '/mitra/chat?live=true' : '/mitra/chat?voice=true'}
          onClick={liveVoice ? () => enableLiveSpeaker() : undefined}
          title={l('आवाज़ से परामर्श', 'Voice consultation')}
          desc={l('अपनी भाषा में बोलें और जवाब सुनें।', 'Speak and listen in your language.')}/>
        <ServiceCard preview="scan" to="/mitra/screen"
          title={l('कैमरे से जाँच', 'Camera screening')}
          desc={l('डॉक्टर के लिए तस्वीर का माप लें।', 'Measure a photo for your clinician.')}/>
        <ServiceCard preview="breathe" to="/mitra/wellness"
          title={l('योग और प्राणायाम', 'Wellness studio')}
          desc={l('योग और सांस के व्यायाम करें।', 'Practice yoga and guided breathing.')}/>
        <ServiceCard preview="story" to="/mitra/saathi"
          title={l('संजीवनी साथी', 'Sanjeevani Saathi')}
          desc={l('मन की बात करें या लोककथा सुनें।', 'Talk things through or hear a folk tale.')}/>
        <ServiceCard preview="emergency"
          title={l('108 आपातकाल', '108 Emergency')}
          desc={l('एसओएस और परिवार को कॉल करने के विकल्प देखें।', 'Open SOS and family call options.')}
          onClick={() => openEmergencyModal({source:'mitra_dashboard', reason:'Dashboard Emergency SOS'})}/>
      </div>
    </section>
    <section className="patient-section">
      <h2>{l('आज की देखभाल', 'Today’s care')}</h2>
      <div className="patient-cards">
        <ServiceCard preview={checklistPreview ? 'bag' : 'visits'}
          title={l('दैनिक देखभाल सूची','Daily Care Checklist')}
          desc={checklistSummary || l('दवाओं और नुस्खों की सूची देखें।', 'Review medicines and remedies.')}
          onClick={onChecklist || (() => navigate('/mitra?tab=remedies'))}>
          {checklistPreview && <span className="service-preview preview-bag daily-shortcut" aria-hidden="true">{checklistPreview}</span>}
        </ServiceCard>
        <ServiceCard preview="plan" to="/ai-care"
          title={l('देखभाल की योजना', 'Plan your care')}
          desc={l('मुलाकात की तैयारी करें और रिमाइंडर लगाएं।', 'Prepare for visits and set reminders.')}/>
      </div>
    </section>
  </>
}
