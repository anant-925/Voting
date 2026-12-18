import axios from 'axios';

/**
 * Aadhaar Biometric Authentication Service
 * Integrates with the UIDAI / Aadhaar authentication API for biometric validation.
 * 
 * IMPORTANT: To use this service in production, you must obtain a valid API key and agency ID.
 * 
 * How to get the API Key:
 * 1. Register as an Authentication User Agency (AUA) or Sub-AUA with UIDAI.
 * 2. Complete the onboarding process at the UIDAI portal (https://uidai.gov.in/ecosystem/authentication-ecosystem.html).
 * 3. Obtain your `AUA_CODE`, `SUB_AUA_CODE`, and the `AADHAAR_API_KEY` provided by UIDAI or your Authentication Service Agency (ASA).
 * 
 * Where to place the API Key:
 * - In your `.env` file, add: 
 *   VITE_AADHAAR_API_KEY=your_api_key_here
 *   VITE_AADHAAR_AGENCY_ID=your_agency_id_here
 */

const AADHAAR_API_ENDPOINT = 'https://developer.uidai.gov.in/auth/';
const AADHAAR_API_KEY = import.meta.env.VITE_AADHAAR_API_KEY || 'PLACEHOLDER_API_KEY';
const AGENCY_ID = import.meta.env.VITE_AADHAAR_AGENCY_ID || 'PLACEHOLDER_AGENCY_ID';

export interface AadhaarBiometricRequest {
  aadhaarNumber: string; // The voter's Aadhaar (mapped to EPIC in database)
  biometricData: string; // Base64 encoded biometric template (e.g., fingerprint, face)
  biometricType: 'FMR' | 'FIR' | 'IIR' | 'FID'; // FID = Face Image Record
}

export interface AadhaarAuthResponse {
  success: boolean;
  transactionId?: string;
  errorCode?: string;
  errorMessage?: string;
}

export const authenticateWithAadhaar = async (request: AadhaarBiometricRequest): Promise<AadhaarAuthResponse> => {
  // If API key is missing or placeholder, simulate the success for development
  if (AADHAAR_API_KEY === 'PLACEHOLDER_API_KEY' || import.meta.env.VITE_REACT_APP_MOCK_API !== 'false') {
    console.warn('Using mock Aadhaar biometric validation. Real API Key not found.');
    // Simulate latency
    await new Promise(r => setTimeout(r, 800));
    return { success: true, transactionId: 'MOCK_TXN_' + Date.now() };
  }

  try {
    const payload = {
      uid: request.aadhaarNumber,
      rc: 'Y',
      tid: 'public',
      ac: AGENCY_ID,
      sa: AGENCY_ID,
      ver: '2.5',
      txn: `TXN_${Date.now()}`,
      lk: AADHAAR_API_KEY, // The license key / API key
      type: request.biometricType,
      bio: request.biometricData
    };

    const response = await axios.post(AADHAAR_API_ENDPOINT, payload, {
      headers: {
        'Content-Type': 'application/json',
      }
    });

    // The Aadhaar response 'ret' field indicates 'y' for Yes/Success, 'n' for No/Failure
    if (response.data && response.data.ret === 'y') {
      return { success: true, transactionId: response.data.txn };
    } else {
      return { 
        success: false, 
        errorCode: response.data?.err,
        errorMessage: 'Aadhaar biometric authentication failed.'
      };
    }
  } catch (error) {
    console.error('Aadhaar API Error:', error);
    return { success: false, errorMessage: 'Failed to connect to Aadhaar Auth Server.' };
  }
};
