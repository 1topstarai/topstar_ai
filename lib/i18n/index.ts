export const LANGUAGES = ["en", "ta", "hi", "te", "kn", "ml"] as const;
export type Lang = (typeof LANGUAGES)[number];

type Dict = Record<string, string>;

/** Interface labels only. Employer job text is never translated or altered here. */
export const DICTIONARY: Record<Lang, Dict> = {
  en: { headline: "Find your next opportunity.", subheading: "Discover jobs. Build skills. Prove what you can do.", placeholder: "What job do you want?", view_job: "View job", save_job: "Save job", learn_skills: "Learn skills for this job", apply: "Apply", next: "Next", previous: "Previous" },
  ta: { headline: "உங்கள் அடுத்த வாய்ப்பைக் கண்டறியுங்கள்.", subheading: "வேலைகளைக் கண்டறியுங்கள். திறன்களை வளர்த்துக் கொள்ளுங்கள். உங்கள் திறமையை நிரூபியுங்கள்.", placeholder: "நீங்கள் எந்த வேலையை விரும்புகிறீர்கள்?", view_job: "வேலையைப் பார்", save_job: "வேலையைச் சேமி", learn_skills: "இந்த வேலைக்கான திறன்களைக் கற்றுக்கொள்", apply: "விண்ணப்பி", next: "அடுத்து", previous: "முந்தையது" },
  hi: { headline: "अपना अगला अवसर खोजें।", subheading: "नौकरियाँ खोजें। कौशल बढ़ाएँ। अपनी क्षमता साबित करें।", placeholder: "आप कौन सी नौकरी चाहते हैं?", view_job: "नौकरी देखें", save_job: "नौकरी सहेजें", learn_skills: "इस नौकरी के लिए कौशल सीखें", apply: "आवेदन करें", next: "अगला", previous: "पिछला" },
  te: { headline: "మీ తదుపరి అవకాశాన్ని కనుగొనండి.", subheading: "ఉద్యోగాలను కనుగొనండి. నైపుణ్యాలను పెంచుకోండి. మీ సామర్థ్యాన్ని నిరూపించుకోండి.", placeholder: "మీకు ఏ ఉద్యోగం కావాలి?", view_job: "ఉద్యోగం చూడండి", save_job: "ఉద్యోగాన్ని సేవ్ చేయండి", learn_skills: "ఈ ఉద్యోగానికి నైపుణ్యాలు నేర్చుకోండి", apply: "దరఖాస్తు చేయండి", next: "తదుపరి", previous: "మునుపటి" },
  kn: { headline: "ನಿಮ್ಮ ಮುಂದಿನ ಅವಕಾಶವನ್ನು ಹುಡುಕಿ.", subheading: "ಉದ್ಯೋಗಗಳನ್ನು ಹುಡುಕಿ. ಕೌಶಲ್ಯಗಳನ್ನು ಬೆಳೆಸಿಕೊಳ್ಳಿ. ನಿಮ್ಮ ಸಾಮರ್ಥ್ಯವನ್ನು ಸಾಬೀತುಪಡಿಸಿ.", placeholder: "ನಿಮಗೆ ಯಾವ ಉದ್ಯೋಗ ಬೇಕು?", view_job: "ಉದ್ಯೋಗ ನೋಡಿ", save_job: "ಉದ್ಯೋಗ ಉಳಿಸಿ", learn_skills: "ಈ ಉದ್ಯೋಗಕ್ಕಾಗಿ ಕೌಶಲ್ಯ ಕಲಿಯಿರಿ", apply: "ಅರ್ಜಿ ಸಲ್ಲಿಸಿ", next: "ಮುಂದೆ", previous: "ಹಿಂದೆ" },
  ml: { headline: "നിങ്ങളുടെ അടുത്ത അവസരം കണ്ടെത്തുക.", subheading: "ജോലികൾ കണ്ടെത്തുക. കഴിവുകൾ വളർത്തുക. നിങ്ങളുടെ കഴിവ് തെളിയിക്കുക.", placeholder: "നിങ്ങൾക്ക് ഏത് ജോലിയാണ് വേണ്ടത്?", view_job: "ജോലി കാണുക", save_job: "ജോലി സേവ് ചെയ്യുക", learn_skills: "ഈ ജോലിക്കുള്ള കഴിവുകൾ പഠിക്കുക", apply: "അപേക്ഷിക്കുക", next: "അടുത്തത്", previous: "മുമ്പത്തേത്" },
};

export const isLang = (x: unknown): x is Lang => (LANGUAGES as readonly string[]).includes(x as string);
export const labels = (lang: unknown): Dict => ({ ...DICTIONARY.en, ...(isLang(lang) ? DICTIONARY[lang] : {}) });
export const t = (lang: unknown, key: string) => labels(lang)[key] ?? key;
