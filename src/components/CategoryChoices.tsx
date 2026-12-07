import {Scissors,Sparkles,Hand,Eye,Flower2,Brush,Zap,HeartHandshake} from 'lucide-react';
import {SALON_CATEGORY_OPTIONS} from '../utils/salonCategories';
import type {SalonCategory} from '../types/salon';
import {systemText} from '../i18n/core';
const icons={barber:Scissors,'womens-hair':Sparkles,nails:Hand,'brows-lashes':Eye,cosmetology:Flower2,'makeup-bridal':Brush,'hair-removal':Zap,spa:HeartHandshake};
/** The same canonical categories and toggle order as the existing catalog/forms. */
export function CategoryChoices({categories,onChange}:{categories:SalonCategory[];onChange:(categories:SalonCategory[])=>void}){
 return <div className="sb-category-choices">{SALON_CATEGORY_OPTIONS.map(option=>{const Icon=icons[option.value];return <label className="sb-category-choice-card" data-selected={categories.includes(option.value)} key={option.value}><Icon size={23} strokeWidth={1.6} aria-hidden="true"/><span>{systemText(option.label)}</span><input type="checkbox" checked={categories.includes(option.value)} onChange={event=>onChange(event.target.checked?[...categories,option.value]:categories.filter(value=>value!==option.value))}/></label>;})}</div>;
}
