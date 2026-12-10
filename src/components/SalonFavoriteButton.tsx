import {Bookmark} from 'lucide-react';
import {motion,useReducedMotion} from 'motion/react';
import {Button} from './ui/Button.jsx';
import {useSalonFavorites} from '../hooks/useSalonFavorites';
import {tx} from '../i18n/core';

export function SalonFavoriteButton({salonId,salonName}:{salonId:string;salonName:string}){
  const {favoriteIds,toggle}=useSalonFavorites();
  const reduce=useReducedMotion();
  const saved=favoriteIds.includes(salonId);
  return <Button variant="secondary" className="tirmo-favorite-toggle" aria-pressed={saved}
    aria-label={tx('salonBrowse.favorite',{salon:salonName})}
    title={tx(saved?'salonBrowse.remove':'salonBrowse.save')} onClick={()=>toggle(salonId)}>
    <motion.span initial={false} animate={{scale:reduce?1:saved?[1,1.2,1]:[1,.9,1]}}
      transition={{duration:.35,times:[0,.4,1]}}><Bookmark size={19} aria-hidden="true"/></motion.span>
  </Button>;
}
