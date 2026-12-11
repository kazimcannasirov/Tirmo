type Confirmation = {
  bookingId: string;
  appointmentDate: string;
  appointmentTime: string;
};

// Send only synthetic content to the operator's designated test inbox.
export async function sendBookingTestEmail(
  confirmation: Confirmation,
  env: NodeJS.ProcessEnv = process.env,
  send: typeof fetch = fetch,
) {
  if (env.BOOKING_TEST_EMAIL_ENABLED !== 'true') return;

  const apiKey = env.BOOKING_TEST_EMAIL_API_KEY?.trim();
  const from = env.BOOKING_TEST_EMAIL_FROM?.trim();
  const to = env.BOOKING_TEST_EMAIL_TO?.trim();
  if (!apiKey || !from || !to) {
    console.warn('Booking test email configuration is incomplete.');
    return;
  }

  try {
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `tirmo-test-confirmation/${confirmation.bookingId}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Tirmo sınağı · Randevu təsdiqləndi',
        text: `Test randevusu təsdiqləndi.\nTarix: ${confirmation.appointmentDate}\nSaat: ${confirmation.appointmentTime} (Bakı vaxtı)`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.warn('Booking test email rejected by provider.', response.status);
  } catch {
    console.warn('Booking test email request failed.');
  }
}
