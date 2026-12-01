import {
  CustomerPrivateCipher,
  EnvelopeEncryptionService,
  createGcpKmsDataKeyProvider,
} from "@holler/providers";

let envelopes: EnvelopeEncryptionService | undefined;
let cipher: CustomerPrivateCipher | undefined;

/**
 * Envelope encryption under the Cloud KMS key PII_KMS_KEY_ID names, or
 * undefined in development without KMS. Production refuses to run without it.
 */
export function getPiiEnvelopeService(): EnvelopeEncryptionService | undefined {
  if (envelopes) return envelopes;
  const keyId = process.env.PII_KMS_KEY_ID;
  if (!keyId) {
    if (process.env.NODE_ENV === "production")
      throw new Error("PII_KMS_KEY_ID is required in production");
    return undefined;
  }
  envelopes = new EnvelopeEncryptionService(
    createGcpKmsDataKeyProvider(),
    keyId,
  );
  return envelopes;
}

/**
 * The customer-private cipher when PII_KMS_KEY_ID names a Cloud KMS key, or
 * undefined in development without KMS (contact details are then dropped at
 * ingestion). Production refuses to run without it.
 */
export function getCustomerPrivateCipher(): CustomerPrivateCipher | undefined {
  if (cipher) return cipher;
  const service = getPiiEnvelopeService();
  if (!service) return undefined;
  cipher = new CustomerPrivateCipher(service);
  return cipher;
}
