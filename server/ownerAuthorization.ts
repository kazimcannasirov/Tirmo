import type {BookingTransaction} from './firestoreClient';
/** Read current server-controlled role inside the same transaction; no client claims/cache. */
export async function hasOwnerRole(tx:BookingTransaction,uid:string):Promise<boolean>{
 const profile=await tx.get('users',uid);
 return profile.exists&&profile.data?.uid===uid&&profile.data.role==='salon_owner';
}
