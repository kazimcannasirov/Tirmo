import {MousePointer2} from 'lucide-react';
import {tx} from '../i18n/core';
export function ClickHeadline(){return <h1 className="sk-click-headline">{tx('clickHeadline.start')} <span className="sk-click-emphasis">{tx('clickHeadline.emphasis')}<span className="sk-click-animation" aria-hidden="true"><i/><MousePointer2 size={30}/></span></span></h1>;}
