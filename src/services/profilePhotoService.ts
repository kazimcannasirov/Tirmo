import {doc,onSnapshot,setDoc,serverTimestamp} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {compressSalonPhoto} from '../utils/salonPhoto';
export const PROFILE_PHOTO_MAX_LENGTH=100000;
export function validProfilePhoto(src:unknown):src is string{return typeof src==='string'&&src.length<=PROFILE_PHOTO_MAX_LENGTH&&(src===''||/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(src));}
const photoDoc=(uid:string)=>doc(db,'users',uid,'privateMedia','avatar');
export function subscribeProfilePhoto(uid:string,onValue:(src:string|null)=>void,onError:()=>void){return onSnapshot(photoDoc(uid),snapshot=>{const src=snapshot.data()?.src;onValue(snapshot.exists()&&validProfilePhoto(src)?src:null);},onError);}
export async function saveProfilePhoto(uid:string,src:string){if(auth.currentUser?.uid!==uid||!validProfilePhoto(src))throw Error('Invalid profile photo');await setDoc(photoDoc(uid),{src,updatedAt:serverTimestamp()});}
/** Re-encode to a small square and remove original metadata before upload. */
export async function prepareProfilePhoto(file:File){const source=await compressSalonPhoto(file);const image=new Image();image.src=source;await image.decode();const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');const side=Math.min(image.width,image.height);ctx.fillStyle='#F6F3EC';ctx.fillRect(0,0,256,256);ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,256,256);let src=canvas.toDataURL('image/webp',.82);if(!src.startsWith('data:image/webp;'))src=canvas.toDataURL('image/jpeg',.82);if(!validProfilePhoto(src))throw Error('Image too large');return src;}
