import {applicationDefault, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {backendConfig} from './firebaseRest';

type Confirmation = {
  bookingId: string;
  customerUid: string;
  salonName: string;
  appointmentDate: string;
  appointmentTime: string;
};

async function verifiedCustomerEmail(uid: string): Promise<string | undefined> {
  const projectId = backendConfig().projectId;
  const name = 'booking-email-' + projectId;
  const app = getApps().find(candidate => candidate.name === name)
    ?? initializeApp({projectId, credential: applicationDefault()}, name);
  const user = await getAuth(app).getUser(uid);
  return user.emailVerified && !user.disabled ? user.email : undefined;
}

export async function sendBookingConfirmationEmail(
  confirmation: Confirmation,
  env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch,
  lookup: (uid: string) => Promise<string | undefined> = verifiedCustomerEmail,
) {
  const customerMode = env.BOOKING_EMAIL_ENABLED === 'true';
  if (!customerMode && env.BOOKING_TEST_EMAIL_ENABLED !== 'true') return;

  const apiKey = (customerMode ? env.BOOKING_EMAIL_API_KEY : env.BOOKING_TEST_EMAIL_API_KEY)?.trim();
  const from = (customerMode ? env.BOOKING_EMAIL_FROM : env.BOOKING_TEST_EMAIL_FROM)?.trim();
  if (!apiKey || !from || (!customerMode && !env.BOOKING_TEST_EMAIL_TO?.trim())) {
    console.warn('Booking email configuration is incomplete.');
    return;
  }

  try {
    if (customerMode && !confirmation.customerUid) return;
    const to = customerMode ? await lookup(confirmation.customerUid) : env.BOOKING_TEST_EMAIL_TO?.trim();
    if (!to) return;

    const when = `Tarix: ${confirmation.appointmentDate}\nSaat: ${confirmation.appointmentTime} (Bakı vaxtı)`;
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `tirmo-${customerMode ? 'customer' : 'test'}-confirmation/${confirmation.bookingId}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: customerMode ? 'Tirmo · Randevu təsdiqləndi' : 'Tirmo sınağı · Randevu təsdiqləndi',
        text: customerMode
          ? `Randevunuz təsdiqləndi.\nSalon: ${confirmation.salonName}\n${when}`
          : `Test randevusu təsdiqləndi.\n${when}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.warn('Booking email rejected by provider.', response.status);
  } catch {
    console.warn('Booking confirmation email could not be sent.');
  }
}
