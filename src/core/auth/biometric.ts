/**
 * Face ID / Touch ID / fingerprint unlock for the PIN lock screen, using the device's own
 * platform authenticator (WebAuthn). Like the PIN, it unlocks this device only; signing in to
 * Rekordo still needs the account password.
 */
const KEY = "bioCredId";

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const biometricEnabled = () => {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
};

export async function biometricAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

/** Ask the device to create a key for Rekordo; the person confirms with Face ID or fingerprint. */
export async function enableBiometric(label: string): Promise<void> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: rand(32),
      rp: { name: "Rekordo" },
      user: { id: rand(16), name: label, displayName: label },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("Cancelled");
  localStorage.setItem(KEY, b64(cred.rawId));
}

export function disableBiometric() {
  localStorage.removeItem(KEY);
}

/** True when the person confirmed with Face ID or fingerprint on this device. */
export async function unlockWithBiometric(): Promise<boolean> {
  const id = localStorage.getItem(KEY);
  if (!id) return false;
  try {
    const res = await navigator.credentials.get({
      publicKey: {
        challenge: rand(32),
        allowCredentials: [{ type: "public-key", id: unb64(id), transports: ["internal"] }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    return !!res;
  } catch {
    return false;
  }
}
