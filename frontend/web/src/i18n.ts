import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { translateNamespace, SUPPORTED_LANGUAGES } from './services/translationApi'

/**
 * Base English strings — the single source of truth.
 * ALL visible UI text lives here. Add new strings here first.
 * Other languages are translated automatically via the Translation API.
 *
 * To add a new string:
 *  1. Add the English key+value here.
 *  2. Use t('your_key') in the component. Done.
 *  — No manual translation work needed!
 */
export const EN_STRINGS: Record<string, string> = {
  // ── App Chrome ──────────────────────────────────────────────────────────────
  app_name:           'VotingRights Kiosk',
  system_active:      'System Active',
  encrypted:          'Encrypted',
  zk_verified:        'ZK Verified',
  end_to_end:         'End-to-end encrypted protocol active',

  // ── Common ───────────────────────────────────────────────────────────────────
  back:               'Back',
  next:               'Next',
  cancel:             'Cancel',
  submit:             'Submit',
  loading:            'Loading...',
  error_generic:      'Something went wrong. Please try again.',
  validated:          'Validated',
  passed:             'Passed',

  // ── Login ────────────────────────────────────────────────────────────────────
  login_title:          'Identity Verification',
  login_gateway:        'Secure Voter Authentication Gateway',
  login_step1_label:    'EPIC',
  login_step2_label:    'Photo',
  login_step3_label:    'Biometric',
  login_step4_label:    'Confirm',
  login_step1_title:    'Enter EPIC Number',
  login_step1_desc:     'Your Electoral Photo ID Card number (minimum 10 characters)',
  login_epic_placeholder: 'e.g. ABC1234567',
  login_step2_title:    'Upload Photo ID',
  login_step2_desc:     'Please upload a clear photo of your ID.',
  login_photo_upload:   'Upload Photo',
  login_photo_done:     'Photo Uploaded',
  login_step3_title:    'Biometric Check',
  login_step3_desc:     'We need to verify you are a real person.',
  login_start_liveness: 'Start Camera Check',
  login_analyzing:      'Analyzing...',
  login_liveness_done:  'Liveness Verified',
  login_confidence:     'Confidence Score',
  login_step4_title:    'Confirm Identity',
  login_epic_label:     'Voter EPIC',
  login_id_match:       'ID Match',
  login_bio_liveness:   'Bio-Liveness',
  login_authenticate:   'Verify & Authenticate',
  login_verifying:      'Verifying Identity...',
  login_verified:       'Verified! Proceeding to ballot...',

  // ── Ballot ───────────────────────────────────────────────────────────────────
  ballot_title:         'Cast Your Vote',
  ballot_subtitle:      'Select your candidate for',
  ballot_instruction:   'Tap a card to select. Use keyboard arrows to navigate.',
  ballot_progress:      'Progress',
  ballot_candidates:    'Candidates',
  ballot_selected:      'Selected',
  ballot_locked:        'Locked',
  ballot_pending:       'Pending',
  ballot_proceed:       'Review & Confirm',
  ballot_back:          'Back to Login',
  ballot_select_hint:   'Select a candidate above to continue',
  ballot_selection_confirmed: 'Selection Confirmed',
  ballot_how_to_vote:   'How to vote',
  ballot_tip_tap:       'Tap a card to select your candidate',
  ballot_tip_keyboard:  'Use arrow keys to navigate',
  ballot_tip_enter:     'Press Space or Enter to confirm',
  ballot_tip_encrypt:   'Your vote is end-to-end encrypted',

  // ── Review ───────────────────────────────────────────────────────────────────
  review_title:         'Confirm Your Vote',
  review_subtitle:      'Final cryptographic sealing required',
  review_locked_target: 'Locked Target',
  review_privacy:       'Zero-Knowledge Privacy Guaranteed',
  review_privacy_desc:  'Your vote is encrypted on-device. ZK-SNARK proofs verify validity without revealing your selection to the backend.',
  review_timeout:       'Timeout',
  review_cast:          'Confirm & Cast Vote',
  review_change:        'Change Selection',
  review_casting:       'Generating ZK Proof & Sealing...',
  review_success:       'Vote cast successfully!',
  review_crypto_pipeline: 'Cryptographic Pipeline',
  review_step_encrypt:  'AES-256-GCM Encryption',
  review_step_encrypt_desc: 'Vote encrypted on-device, never transmitted plaintext',
  review_step_zk:       'ZK-SNARK Proof (Groth16)',
  review_step_zk_desc:  'Proves vote validity without revealing selection',
  review_step_submit:   'Blind Signature Submit',
  review_step_submit_desc: 'Vote submitted anonymously to the ledger',
  review_security_note: 'This vote is protected by end-to-end encryption and zero-knowledge proofs. Your identity is mathematically decoupled from your selection.',

  // ── Receipt ──────────────────────────────────────────────────────────────────
  receipt_title:        'Vote Recorded',
  receipt_subtitle:     'Your vote has been cryptographically sealed',
  receipt_id:           'Receipt ID',
  receipt_timestamp:    'Timestamp',
  receipt_scan:         'Scan to verify',
  receipt_zk_active:    'Zero-Knowledge Proof Active',
  receipt_zk_desc:      'This proof confirms your vote was counted without revealing your identity or selection.',
  receipt_print:        'Print Receipt',
  receipt_download:     'Download as PDF',
  receipt_next_voter:   'Next Voter',
  receipt_logout:       'Secure Logout',
  receipt_auto_logout:  'Auto-logout in',
  receipt_saved:        'Receipt saved to your device',

  // ── Accessibility ─────────────────────────────────────────────────────────────
  accessibility:        'Accessibility Settings',
  high_contrast:        'High Contrast',
  high_contrast_desc:   'Easier on the eyes with stronger colors and borders',
  text_size:            'Text Size',
  text_size_normal:     'Normal',
  text_size_large:      'Large',
  text_size_xlarge:     'Extra Large',
  audio_guidance:       'Audio Guidance',
  audio_guidance_desc:  'Listen to instructions and feedback as you vote',
  high_contrast_on:     'High Contrast Mode Enabled',
  preview:              'Preview',
  preview_desc:         'This is how your voting interface will look with your current settings.',
  done:                 'Done',
  language:             'Language',
  accessibility_settings: 'Open Accessibility Settings',
}

// ── Custom i18next Backend ────────────────────────────────────────────────────
// Translates the English namespace via the Translation API on first load.
// Results are cached in localStorage (see translationApi.ts) so the API is only
// called once per language per 24h, not on every page visit.
const apiBackend = {
  type: 'backend' as const,
  read: async (
    language: string,
    _namespace: string,
    callback: (err: unknown, data: Record<string, string> | null) => void
  ) => {
    if (language === 'en') {
      callback(null, EN_STRINGS)
      return
    }

    try {
      const translated = await translateNamespace(EN_STRINGS, language)
      callback(null, translated)
    } catch (err) {
      console.error(`[i18n] Failed to load translations for "${language}":`, err)
      callback(null, EN_STRINGS) // Graceful fallback to English
    }
  },
}

// ── Init ──────────────────────────────────────────────────────────────────────
i18n
  .use(apiBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    supportedLngs: ['en', ...SUPPORTED_LANGUAGES.map(l => l.code)],
    ns: ['translation'],
    defaultNS: 'translation',
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
    react: {
      useSuspense: false, // Don't block render while fetching translations
    },
    // Preload English immediately so the UI never shows raw keys
    resources: {
      en: { translation: EN_STRINGS },
    },
  })

export default i18n
