import { randomUUID, createHash } from 'node:crypto';
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, type Auth } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, runTransaction, doc, collection,
  query, where, getDocs, serverTimestamp,
  type Firestore, type Transaction, type DocumentReference,
} from 'firebase/firestore/lite';
import { ApiError, BackendIdentity, SERVER_TIME, type DocData, type Snapshot } from './firebaseRest';

// The client SDK uses BatchGet/Commit with document-version preconditions.
// It does not call the IAM-gated BeginTransaction or Rollback endpoints.
export class BookingDatabase {
  private readonly auth: Auth;
  private readonly app: FirebaseApp;
  readonly db: Firestore;
  private login?: Promise<void>;
  constructor(readonly identity: BackendIdentity) {
    const c = identity.config;
    const app = initializeApp({ projectId: c.projectId, apiKey: c.apiKey }, 'salonbook-server-' + randomUUID());
    this.app = app;
    this.auth = getAuth(app);
    this.db = getFirestore(app, c.databaseId);
    if (c.firestoreOrigin.startsWith('http://')) {
      const f = new URL(c.firestoreOrigin);
      const a = new URL(c.authOrigin);
      connectAuthEmulator(this.auth, a.origin, { disableWarnings: true });
      connectFirestoreEmulator(this.db, f.hostname, Number(f.port));
    }
  }
  async close() { await deleteApp(this.app); }
  private async ready() {
    if (!this.identity.configured()) throw new ApiError('unavailable', 'Backend giriş məlumatları qurulmayıb.', 503);
    if (!this.login) {
      const c = this.identity.config;
      this.login = signInWithEmailAndPassword(this.auth,c.email,c.password).then(result => {
        if (result.user.uid !== c.uid) { void this.auth.signOut(); throw new ApiError('unavailable','Backend UID uyğun deyil.',503); }
      }).catch(e => { this.login = undefined; throw e; });
    }
    await this.login;
    await this.auth.currentUser!.getIdToken();
  }
  async runTransaction<T>(action: (tx: BookingTransaction) => Promise<T>, metadataOnly = false): Promise<T> {
    await this.ready();
    return runTransaction(this.db, async native => {
      const tx = new BookingTransaction(this.db,native,metadataOnly);
      const result = await action(tx);
      tx.finish();
      return result;
    }, { maxAttempts: 5 });
  }
}
export class BookingTransaction {
  private readonly reads = new Map<string, Snapshot>();
  private readonly pending = new Map<string, Promise<Snapshot>>();
  private days = new Map<string, { ref: DocumentReference; salonId: string; appointmentDate: string; cancellations?: Array<{id:string;start:number}> }>();
  private writes = false;
  constructor(private db: Firestore, private native: Transaction, private metadataOnly = false) {}
  async get(collectionName: string, id: string): Promise<Snapshot> {
    if (this.writes) throw Error('Read must precede write');
    const key = collectionName + '/' + id;
    let promise = this.pending.get(key);
    if (!promise) {
      promise = this.native.get(doc(this.db,collectionName,id)).then(s => {
        const result: Snapshot = { exists: s.exists(), ...(s.exists() ? { data: s.data() } : {}) };
        this.reads.set(key,result);return result;
      });
      this.pending.set(key,promise);
    }
    return promise;
  }
  async getBookingDay(salonId:string,appointmentDate:string) {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(salonId) || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) throw new ApiError('failed-precondition','Randevunun salon və tarix məlumatları yoxlanmalıdır.');
    const id=createHash('sha256').update(salonId+':'+appointmentDate).digest('hex');
    return {id,snapshot:await this.get('bookingDays',id)};
  }
  async lockDay(salonId: string, appointmentDate: string) {
    const {id}=await this.getBookingDay(salonId,appointmentDate);
    if (!this.days.has(id))this.days.set(id,{ref:doc(this.db,'bookingDays',id),salonId,appointmentDate});
  }
  async markBookingCancelled(salonId:string,appointmentDate:string,bookingId:string,start:number) {
    const day=[...this.days.values()].find(item=>item.salonId===salonId&&item.appointmentDate===appointmentDate);
    if(!day)throw Error('Day guard must be read before marking a cancellation');
    const {snapshot}=await this.getBookingDay(salonId,appointmentDate);
    const previous=Array.isArray(snapshot.data?.cancellations)?snapshot.data.cancellations:[];
    day.cancellations=[...previous.slice(-11),{id:bookingId,start}];
  }
  async queryBookings(salonId: string, appointmentDate: string): Promise<DocData[]> {
    if (![...this.days.values()].some(day => day.salonId === salonId && day.appointmentDate === appointmentDate) || this.writes) throw Error('Day guard must be read before legacy query');
    // getDocs in the Lite SDK reads the server, not a local cache. Every backend
    // booking mutation also writes the day revision. A concurrent mutation after
    // our guard read makes the SDK's atomic Commit fail and rerun the whole action,
    // including this query. Thus legacy appointments require no data migration.
    const q = query(collection(this.db,'bookings'),where('salonId','==',salonId),where('appointmentDate','==',appointmentDate));
    return (await getDocs(q)).docs.map(d => ({...d.data(),id:d.id}));
  }
  async querySlotLockIds(salonId: string, dateIso: string): Promise<string[]> {
    const q = query(collection(this.db,'slotLocks'),where('salonId','==',salonId),where('dateIso','==',dateIso));
    return (await getDocs(q)).docs.map(snapshot=>snapshot.id);
  }
  private values(data: DocData) {
    return Object.fromEntries(Object.entries(data).map(([k,v]) => [k,v===SERVER_TIME ? serverTimestamp() : v]));
  }
  create(collectionName: string, id: string, data: DocData) {
    const read = this.reads.get(collectionName+'/'+id);
    if (!read || read.exists) throw Error('Create requires an absent document read in this transaction');
    this.writeReady(collectionName);this.native.set(doc(this.db,collectionName,id),this.values(data));
  }
  update(collectionName: string, id: string, data: DocData) {
    if (!this.reads.get(collectionName+'/'+id)?.exists) throw Error('Update requires an existing document read');
    this.writeReady(collectionName);this.native.update(doc(this.db,collectionName,id),this.values(data));
  }
  delete(collectionName: string, id: string) {
    if (!this.reads.get(collectionName+'/'+id)?.exists) throw Error('Delete requires an existing document read');
    this.writeReady(collectionName);this.native.delete(doc(this.db,collectionName,id));
  }
  private writeReady(collectionName: string) {
    if (this.metadataOnly) {
      if (!['salons','salonSubscriptions','trialIdentities','subscriptionPayments','paymentOrders','users','bookingWaitlists'].includes(collectionName)) throw Error('Metadata transaction cannot write bookings');
    } else if (!this.days.size) throw Error('Day guard is required for every booking mutation');
    this.writes=true;
  }
  finish() {
    if (this.writes) for (const day of this.days.values()) this.native.set(day.ref,{ salonId:day.salonId,appointmentDate:day.appointmentDate,updatedAt:serverTimestamp(),...(day.cancellations?{cancellations:day.cancellations}:{}) },{merge:true});
  }
}
