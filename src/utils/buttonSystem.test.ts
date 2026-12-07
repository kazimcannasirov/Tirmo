import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ArrowRight} from 'lucide-react';
import {Button} from '../components/ui/Button.jsx';
import {parseHashToAppView,appViewToHash} from './customerProfile';

test('shared Button preserves labels, native submit semantics, icons and inaccessible disabled link targets',()=>{
 const submit=renderToStaticMarkup(createElement(Button,{type:'submit',variant:'success',size:'lg',iconRight:ArrowRight},'Approve'));
 assert.match(submit,/type="submit"/);assert.match(submit,/data-variant="success"/);assert.match(submit,/data-size="lg"/);assert.match(submit,/Approve/);assert.match(submit,/aria-hidden="true"/);
 const loading=renderToStaticMarkup(createElement(Button,{variant:'primary',loading:true},'Save'));
 assert.match(loading,/disabled=""/);assert.match(loading,/aria-busy="true"/);assert.match(loading,/Save/);assert.match(loading,/opacity:0/);assert.match(loading,/sb-ui-button-spinner/);
 const disabled=renderToStaticMarkup(createElement(Button,{as:'a',href:'#salonlar',disabled:true},'Open'));
 assert.doesNotMatch(disabled,/href=/);assert.match(disabled,/aria-disabled="true"/);assert.match(disabled,/tabindex="-1"/);
 const link=renderToStaticMarkup(createElement(Button,{as:'a',href:'#salonlar',variant:'secondary'},'Open'));
 assert.match(link,/href="#salonlar"/);assert.doesNotMatch(link,/disabled=""/);
});
test('the unlisted style-guide hash round-trips without changing the existing application routes',()=>{
 assert.deepEqual(parseHashToAppView('#ui-kit'),{name:'uiKit'});assert.equal(appViewToHash({name:'uiKit'}),'#ui-kit');
 for(const hash of ['#ana-sehife','#salonlar','#profilim','#salonlarim','#salon-qeydiyyati','#admin','#haqqimizda'])assert.equal(appViewToHash(parseHashToAppView(hash)),hash);
});
