import axios from 'axios';

// Map of 22 supported Indian languages and their ISO codes
export const SUPPORTED_LANGUAGES = [
  { code: 'hi',  name: 'Hindi',     nativeName: 'हिन्दी' },
  { code: 'bn',  name: 'Bengali',   nativeName: 'বাংলা' },
  { code: 'te',  name: 'Telugu',    nativeName: 'తెలుగు' },
  { code: 'mr',  name: 'Marathi',   nativeName: 'मराठी' },
  { code: 'ta',  name: 'Tamil',     nativeName: 'தமிழ்' },
  { code: 'ur',  name: 'Urdu',      nativeName: 'اردو' },
  { code: 'gu',  name: 'Gujarati',  nativeName: 'ગુજરાતી' },
  { code: 'kn',  name: 'Kannada',   nativeName: 'ಕನ್ನಡ' },
  { code: 'or',  name: 'Odia',      nativeName: 'ଓଡ଼ିଆ' },
  { code: 'ml',  name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'pa',  name: 'Punjabi',   nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'as',  name: 'Assamese',  nativeName: 'অসমীয়া' },
  { code: 'mai', name: 'Maithili',  nativeName: 'मैथिली' },
  { code: 'sat', name: 'Santali',   nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ' },
  { code: 'ks',  name: 'Kashmiri',  nativeName: 'कॉशुर' },
  { code: 'ne',  name: 'Nepali',    nativeName: 'नेपाली' },
  { code: 'sd',  name: 'Sindhi',    nativeName: 'سنڌي' },
  { code: 'doi', name: 'Dogri',     nativeName: 'डोगरी' },
  { code: 'kok', name: 'Konkani',   nativeName: 'कोंकणी' },
  { code: 'mni', name: 'Manipuri',  nativeName: 'ꯃꯤꯇꯩꯂꯣꯟ' },
  { code: 'brx', name: 'Bodo',      nativeName: 'बर\'' },
  { code: 'sa',  name: 'Sanskrit',  nativeName: 'संस्कृतम्' }
];

const GOOGLE_KEY   = import.meta.env.VITE_GOOGLE_TRANSLATE_KEY || ''
const BHASHINI_KEY = import.meta.env.VITE_BHASHINI_API_KEY || ''
const BHASHINI_UID = import.meta.env.VITE_BHASHINI_USER_ID || ''

/**
 * Service to handle dynamic translations for the 22 recognized languages.
 */
export const fetchTranslation = async (text: string, targetLanguage: string): Promise<string> => {
  if (targetLanguage === 'en' || !text.trim()) return text;

  try {
    // 1. Google Cloud Translation (Best quality)
    if (GOOGLE_KEY) {
      const res = await axios.post(
        `https://translation.googleapis.com/language/translate/v2?key=${GOOGLE_KEY}`,
        { q: text, target: targetLanguage, source: 'en', format: 'text' }
      )
      return res.data.data.translations[0].translatedText
    }

    // 2. Bhashini (Indian optimized)
    if (BHASHINI_KEY && BHASHINI_UID) {
      const res = await axios.post(
        'https://dhruva-api.bhashini.gov.in/services/inference/pipeline',
        {
          pipelineTasks: [{ taskType: 'translation', config: { language: { sourceLanguage: 'en', targetLanguage: targetLanguage } } }],
          inputData: { input: [{ source: text }] }
        },
        { headers: { 'Authorization': BHASHINI_KEY, 'userID': BHASHINI_UID, 'ulcaApiKey': BHASHINI_KEY } }
      )
      return res.data.pipelineResponse[0].output[0].target
    }

    // 3. MyMemory (Free Fallback)
    const res = await axios.get('https://api.mymemory.translated.net/get', {
      params: { q: text, langpair: `en|${targetLanguage}`, de: 'kiosk@votingrights.gov.in' },
      timeout: 6000,
    })
    if (res.data.responseStatus === 200) return res.data.responseData.translatedText
    
    return `${text} [${targetLanguage.toUpperCase()}]`;
  } catch (error) {
    console.warn(`[Translation] Fallback triggered for "${text}":`, error);
    return `${text} [${targetLanguage.toUpperCase()}]`;
  }
};

/**
 * Translate an entire dictionary of key→value pairs in one go.
 */
export async function translateNamespace(
  namespace: Record<string, string>,
  targetLanguage: string
): Promise<Record<string, string>> {
  if (targetLanguage === 'en') return namespace

  const result: Record<string, string> = {}
  const entries = Object.entries(namespace)
  
  // Process in small batches to respect free API rate limits
  const BATCH_SIZE = 5
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const batch = entries.slice(i, i + BATCH_SIZE)
    await Promise.all(
      batch.map(async ([key, value]) => {
        result[key] = await fetchTranslation(value, targetLanguage)
      })
    )
    if (i + BATCH_SIZE < entries.length) await new Promise(r => setTimeout(r, 250))
  }
  
  return result
}
