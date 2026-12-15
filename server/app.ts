import {rateCustomer,reviewSalon} from './reputation';
import {updateWaitlist} from './waitlists';
import { createChatHandler } from './chat/route';
import { EpointGateway } from './epoint';
import { createCheckout, checkCheckout, processEpointCallback } from './payments';
import { approveSalon, salonAccessInfo, salonBookingStatus, startSalonTrial } from './subscriptions';
import { BookingDatabase } from './firestoreClient';
import express from 'express';
import { ApiError, BackendIdentity, RestError, type BackendConfig } from './firebaseRest';
import { blockStaffTime, createBooking, updateBookingStatus, rescheduleBooking, rescheduleOptions, createManualBooking, manualBookingOptions, publicNextAvailability } from './bookings';
export function createApi(config: BackendConfig, gateway = new EpointGateway()) {
  const app = express();
  const identity = new BackendIdentity(config);
  const db = new BookingDatabase(identity);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    next();
  });

  app.use('/api', express.json({ limit: '16kb', strict: true }));
  app.post('/api/billing/epoint/callback',express.urlencoded({extended:false,limit:'32kb'}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    try { res.json(await processEpointCallback(db,gateway,req.body)); }
    catch(e){res.status(e instanceof ApiError?e.status:503).json({error:e instanceof ApiError?e.code:'unavailable'});}
  });
  app.get('/api/health', (_req,res) => { res.json({ status: 'ok', bookingConfigured: identity.configured() }); });
  // Public, unauthenticated: only tells the customer whether the salon can take a new booking.
  app.post('/api/booking/salon-status', async (req,res) => {
    res.set('Cache-Control','no-store');
    try {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || !('data' in req.body)) throw new ApiError('invalid-argument','Sorğu formatı etibarlı deyil.');
      res.json({ result: await salonBookingStatus(db, req.body.data) });
    } catch (e) {
      if (e instanceof ApiError) { res.status(e.status).json({ error: { status: e.code, message: e.message } }); return; }
      console.error('Salon status API failed:', e instanceof RestError ? e.code : sdkErrorCode(e));
      res.status(503).json({ error: { status: 'unavailable', message: 'Salon məlumatı hazırda əlçatan deyil.' } });
    }
  });
  app.all('/api/booking/salon-status', (_req,res) => { res.set('Allow','POST').status(405).json({ error: { status:'method-not-allowed',message:'POST tələb olunur.' } }); });
  for (const [route,handler] of [['create',createBooking],['status',updateBookingStatus],['reschedule',rescheduleBooking],['reschedule-options',rescheduleOptions],['manual-create',createManualBooking],['manual-options',manualBookingOptions],['block-time',blockStaffTime],['waitlist',updateWaitlist],['customer-rating',rateCustomer],['salon-review',reviewSalon],['salon-approval',approveSalon],['salon-access',async(db:BookingDatabase,uid:string,d:any)=>{const info=await salonAccessInfo(db,uid,d);return {...info,paymentConfigured:gateway.configured()};}],['salon-trial',startSalonTrial],['payment-create',(db:BookingDatabase,uid:string,d:any)=>createCheckout(db,gateway,uid,d)],['payment-check',(db:BookingDatabase,uid:string,d:any)=>checkCheckout(db,gateway,uid,d)]] as const) {
    app.post(`/api/booking/${route}`, async (req,res) => {
      res.set('Cache-Control','no-store');
      try {
        const uid = await identity.verifyUser(req.get('x-salonbook-authorization') ?? req.get('authorization'));
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length !== 1 || !('data' in req.body)) throw new ApiError('invalid-argument','Sorğu formatı etibarlı deyil.');
        res.json({ result: await handler(db,uid,req.body.data) });
      } catch (e) {
        if (e instanceof ApiError) { res.status(e.status).json({ error: { status: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } }); return; }
        // Raw Firebase responses can contain paths; never return them or credentials.
        console.error('Booking API failed:', e instanceof RestError ? e.code : sdkErrorCode(e));
        res.status(503).json({ error: { status: 'unavailable', message: 'Rezervasiya xidməti hazırda əlçatan deyil. Kod: ' + (e instanceof RestError ? e.code : sdkErrorCode(e)) } });
      }
    });
    app.all(`/api/booking/${route}`, (_req,res) => { res.set('Allow','POST').status(405).json({ error: { status:'method-not-allowed',message:'POST tələb olunur.' } }); });
  }
  app.post('/api/catalog/availability',async(req,res)=>{
    res.set('Cache-Control','no-store');
    try { res.json(await publicNextAvailability(db,req.body)); }
    catch(error) {
      const invalid=error instanceof ApiError&&error.code==='invalid-argument';
      res.status(invalid?400:503).json({error:invalid?'invalid-argument':'unavailable'});
    }
  });
  app.post('/api/chat', createChatHandler());
  app.all('/api/chat', (_req,res) => { res.set('Allow','POST').status(405).json({error:{message:'POST tələb olunur.'}}); });
  app.use('/api', (_req,res) => { res.status(404).json({ error: { status:'not-found',message:'API tapılmadı.' } }); });
  const errors: express.ErrorRequestHandler = (error,_req,res,_next) => {
    const tooLarge = error.type === 'entity.too.large';
    res.status(tooLarge ? 413 : 400).json({ error: { status: 'invalid-argument', message: tooLarge ? 'Sorğu çox böyükdür.' : 'Sorğu formatı etibarlı deyil.' } });
  };
  app.use(errors);
  return app;
}

function sdkErrorCode(error: unknown) {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    const allowed = [
      'permission-denied','unauthenticated','aborted','failed-precondition','unavailable','resource-exhausted','deadline-exceeded','invalid-argument',
      'auth/invalid-credential',
      'auth/invalid-login-credentials',
      'auth/invalid-email',
      'auth/user-disabled',
      'auth/user-not-found',
      'auth/wrong-password',
      'auth/operation-not-allowed',
      'auth/network-request-failed',
      'auth/too-many-requests',
      'auth/invalid-api-key',
      'auth/app-not-authorized',
      'auth/invalid-user-token',
      'auth/user-token-expired'
    ];
    if (allowed.includes(error.code)) return error.code;
  }
  return 'UNEXPECTED_ERROR';
}
