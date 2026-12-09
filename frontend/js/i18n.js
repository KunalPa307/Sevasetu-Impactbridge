(function () {
  const LANG_KEY = 'sevasetu_lang';

  const DICT = {
    en: {
      nav_explore: 'Explore NGOs',
      nav_campaigns: 'Campaigns',
      nav_tracker: 'Impact Tracker',
      nav_volunteer: 'Volunteer',
      nav_help: 'I Need Help',
      nav_reports: 'Reports',
      nav_sos: 'Emergency SOS',
      nav_login: 'Login',
      nav_register: 'Register',
      nav_dashboard: 'Dashboard',
      hero_eyebrow: 'DISCOVER → VERIFY → CONTRIBUTE → TRACK → REVIEW → MEASURE IMPACT',
      hero_title: 'Connecting Contributions with Verified Social Impact',
      hero_sub: 'SevaSetu (ImpactBridge) brings radical donation transparency, admin-reviewed NGO verification, UPI journey tracking, and accessible community support into one trusted civic-tech ecosystem.',
      cta_explore: 'Explore All NGOs',
      cta_track: 'Track a Donation',
      cta_help: 'Request Help / SOS',
      cta_register_ngo: 'Register Your NGO',
      disclaimer_sim: 'Development Notice: UPI payments use a simulated test gateway. Verification badges reflect SevaSetu admin review of submitted records and never constitute a guarantee of offline fund usage.',
      sec_map_title: 'All-India State & District Impact Map',
      sec_how_title: 'How SevaSetu Solves the NGO Trust Deficit',
      sec_campaigns_title: 'Active Transparent Campaigns',
      sec_ngos_title: 'All Connected Organisations',
      sec_roles_title: 'Five Dedicated Role Portals'
    },
    hi: {
      nav_explore: 'एनजीओ खोजें',
      nav_campaigns: 'अभियान',
      nav_tracker: 'इम्पैक्ट ट्रैकर',
      nav_volunteer: 'स्वयंसेवा',
      nav_help: 'मदद चाहिए',
      nav_reports: 'रिपोर्ट',
      nav_sos: 'आपातकालीन SOS',
      nav_login: 'लॉगिन',
      nav_register: 'पंजीकरण',
      nav_dashboard: 'डैशबोर्ड',
      hero_eyebrow: 'खोजें → सत्यापित करें → योगदान दें → ट्रैक करें → समीक्षा करें → प्रभाव मापें',
      hero_title: 'योगदान को सत्यापित सामाजिक प्रभाव से जोड़ें',
      hero_sub: 'सेवासेतु (ImpactBridge) एनजीओ सत्यापन, यूपीआई दान पारदर्शिता ट्रैकर, स्वयंसेवा और त्वरित सहायता सेवाओं को एक पारदर्शी मंच पर जोड़ता है।',
      cta_explore: 'सभी एनजीओ देखें',
      cta_track: 'दान ट्रैक करें',
      cta_help: 'सहायता / SOS अनुरोध',
      cta_register_ngo: 'एनजीओ पंजीकृत करें',
      disclaimer_sim: 'सूचना: वर्तमान में यूपीआई भुगतान परीक्षण (Simulated) मोड में हैं। सत्यापन बैज एडमिन समीक्षा को दर्शाते हैं।',
      sec_map_title: 'अखिल भारतीय राज्य और जिला प्रभाव मानचित्र',
      sec_how_title: 'सेवासेतु एनजीओ विश्वास की कमी को कैसे दूर करता है',
      sec_campaigns_title: 'सक्रिय पारदर्शी अभियान',
      sec_ngos_title: 'सभी जुड़े हुए संगठन',
      sec_roles_title: 'पाँच समर्पित भूमिका पोर्टल'
    },
    mr: {
      nav_explore: 'एनजीओ पहा',
      nav_campaigns: 'मोहिमा',
      nav_tracker: 'इम्पॅक्ट ट्रॅकर',
      nav_volunteer: 'स्वयंसेवा',
      nav_help: 'मदत हवी आहे',
      nav_reports: 'अहवाल',
      nav_sos: 'आपत्कालीन SOS',
      nav_login: 'लॉगिन',
      nav_register: 'नोंदणी',
      nav_dashboard: 'डॅशबोर्ड',
      hero_eyebrow: 'शोधा → पडताळणी → योगदान → ट्रॅक → पुनरावलोकन → प्रभाव मोजा',
      hero_title: 'योगदानाला सत्यापित सामाजिक प्रभावाशी जोडा',
      hero_sub: 'सेवासेतू (ImpactBridge) एनजीओ पडताळणी, यूपीआय देणगी पारदर्शकता ट्रॅकर, स्वयंसेवा आणि मदत विनंती एका विश्वासार्ह मंचावर आणते.',
      cta_explore: 'सर्व एनजीओ पहा',
      cta_track: 'देणगी ट्रॅक करा',
      cta_help: 'मदत / SOS विनंती',
      cta_register_ngo: 'एनजीओ नोंदणी करा',
      disclaimer_sim: 'सूचना: यूपीआय देणग्या सध्या सिम्युलेटेड चाचणी मोडमध्ये आहेत. पडताळणी बॅज प्रशासकीय पुनरावलोकन दर्शवतात.',
      sec_map_title: 'अखिल भारतीय राज्य आणि जिल्हा प्रभाव नकाशा',
      sec_how_title: 'सेवासेतू एनजीओ विश्वासाची दरी कशी भरते',
      sec_campaigns_title: 'सक्रिय पारदर्शक मोहिमा',
      sec_ngos_title: 'सर्व जोडलेल्या संस्था',
      sec_roles_title: 'पाच समर्पित भूमिका पोर्टल'
    }
  };

  function getLang() {
    return localStorage.getItem(LANG_KEY) || 'en';
  }

  function setLang(code) {
    localStorage.setItem(LANG_KEY, code);
    applyTranslations();
    window.dispatchEvent(new CustomEvent('sevasetu:langchange', { detail: { lang: code } }));
  }

  function t(key) {
    const lang = getLang();
    return (DICT[lang] && DICT[lang][key]) || DICT.en[key] || key;
  }

  function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = t(k);
    });
  }

  window.SevaI18n = { getLang, setLang, t, applyTranslations };
})();
