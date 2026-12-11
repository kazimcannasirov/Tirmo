import {ApiError, SERVER_TIME} from './firebaseRest';
import {type BookingDatabase, type BookingTransaction} from './firestoreClient';
import {hasOwnerRole} from './ownerAuthorization';
import {ratingPenalty, reduceReputation} from '../src/utils/reputation';
import {displayDate} from '../src/utils/displayDate';

const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const validRating = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;

export async function prepareCustomerPenalty(tx: BookingTransaction, customerUid: string, penalty: number) {
  if (!validId(customerUid) || penalty <= 0) return () => {};
  const previous = await tx.get('customerScores', customerUid);
  const score = reduceReputation(previous.data?.score, penalty);
  return () => {
    if (previous.exists) tx.update('customerScores', customerUid, {score});
    else tx.create('customerScores', customerUid, {score});
  };
}

export async function rateCustomer(db: BookingDatabase, uid: string, data: unknown) {
  const d = data as Record<string, unknown> | null;
  if (!d || Object.keys(d).length !== 2 || !validId(d.bookingId) || !validRating(d.rating)) {
    throw new ApiError('invalid-argument','Qiymətləndirmə məlumatı düzgün deyil.');
  }
  const {bookingId, rating} = d;
  return db.runTransaction(async tx => {
    const booking = (await tx.get('bookings', bookingId)).data;
    if (!booking || booking.salonOwnerId !== uid || !await hasOwnerRole(tx,uid)) {
      throw new ApiError('permission-denied','Bu randevunu qiymətləndirmək icazəniz yoxdur.',403);
    }
    if (booking.status !== 'completed' || !validId(booking.customerUid) || booking.customerUid === uid) {
      throw new ApiError('failed-precondition','Yalnız tamamlanmış müştəri randevusunu qiymətləndirmək olar.');
    }
    if (typeof booking.customerRating === 'number') return {rating:booking.customerRating};
    await tx.lockDay(String(booking.salonId),String(booking.appointmentDate));
    const apply = await prepareCustomerPenalty(tx,booking.customerUid,ratingPenalty(rating));
    tx.update('bookings',bookingId,{customerRating:rating,updatedAt:SERVER_TIME});
    apply();
    return {rating};
  });
}

export async function reviewSalon(db: BookingDatabase, uid: string, data: unknown) {
  const d = data as Record<string, unknown> | null;
  if (!d || Object.keys(d).length !== 3 || !validId(d.bookingId) || !validRating(d.rating)
      || typeof d.comment !== 'string' || d.comment.trim().length < 3 || d.comment.trim().length > 600) {
    throw new ApiError('invalid-argument','Rəy məlumatı düzgün deyil.');
  }
  const {bookingId, rating, comment} = d;
  return db.runTransaction(async tx => {
    const booking = (await tx.get('bookings', bookingId)).data;
    if (!booking || booking.customerUid !== uid || booking.salonOwnerId === uid || booking.status !== 'completed' || !validId(booking.salonId)) {
      throw new ApiError('permission-denied','Rəy üçün tamamlanmış randevu lazımdır.',403);
    }
    const salonId = booking.salonId;
    const collection = `salons/${salonId}/reviews`;
    const [salon, existing, customer] = await Promise.all([
      tx.get('salons',salonId), tx.get(collection,bookingId), tx.get('users',uid),
    ]);
    if (salon.data?.approvalStatus !== 'approved') throw new ApiError('failed-precondition','Salon hazırda açıq deyil.');
    if (existing.exists || booking.salonReviewed === true) return {success:true};
    await tx.lockDay(salonId,String(booking.appointmentDate));
    const count = Number(salon.data.reviewCount) || 0;
    const previous = count > 0 ? salon.data.rating : 5;
    const name = String(customer.data?.displayName || booking.customerName || '').trim();
    const service = Array.isArray(booking.serviceNames) ? booking.serviceNames.join(', ').trim() : '';
    tx.create(collection,bookingId,{
      id:bookingId,bookingId,salonId,authorUid:uid,authorName:name.length>=2?name.slice(0,80):'Tirmo',
      serviceName:service.length>=2?service.slice(0,120):'Tirmo',
      dateLabel:displayDate(new Date(),'az',{year:'numeric'}),rating,comment:comment.trim(),createdAt:SERVER_TIME,
    });
    tx.update('salons',salonId,{rating:reduceReputation(previous,ratingPenalty(rating)),reviewCount:count+1,updatedAt:SERVER_TIME});
    tx.update('bookings',bookingId,{salonReviewed:true,updatedAt:SERVER_TIME});
    return {success:true};
  });
}
