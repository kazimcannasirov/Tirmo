import {useLayoutEffect} from 'react';
import {pausePageScroll} from '../utils/scrollController';
export function useModalScrollLock(open:boolean){useLayoutEffect(()=>{if(open)return pausePageScroll();},[open]);}
