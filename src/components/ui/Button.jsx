import React,{forwardRef,isValidElement,createElement,useRef,useLayoutEffect,useCallback} from 'react';
import {isMotionComponent,unwrapMotionComponent} from 'motion/react';

function icon(value) {
  if(!value)return null;
  return isValidElement(value)?React.cloneElement(value,{'aria-hidden':true,size:18,strokeWidth:2}):createElement(value,{size:18,strokeWidth:2,'aria-hidden':true});
}
/** @param {Record<string, any> & {onClick?: import('react').MouseEventHandler<any>, onDragOver?: import('react').DragEventHandler<any>, onDragLeave?: import('react').DragEventHandler<any>, onDrop?: import('react').DragEventHandler<any>}} props */
function ButtonView(props,ref) {
  const {as:Component='button',variant,size='sm',inverse=false,iconRight,iconLeft,loading=false,disabled=false,fullWidth=false,iconOnly=false,surface=false,flip=false,className='',children,onClick,type,...rest}=props;
  const structural=surface||/sb-card-open|sb-calendar-day|sb-time-option|sb-photo-dropzone|sb-chat-launcher|sb-back-top|sb-language-|sb-footer-link|sb-chat-greeting|sb-search-clear|sb-photo-delete/.test(className);
  const tone=variant??(/bg-\[#(?:D44D3F|B3392D|A63A3A)\]/.test(className)?'danger':/text-\[(?:color:)?var\(--(?:danger|sb-error)\)\]|text-\[#B3392D\]/.test(className)?'danger-ghost':/bg-\[#(?:2D6A4F|2F5D4A)\]|bg-\[var\(--success\)\]/.test(className)?'success':/sb-button-primary|bg-\[var\(--sb-black\)\](?!\/)/.test(className)?'primary':'secondary');
  const wrapped=Object.hasOwn(props,'loading');
  const blocked=disabled||loading||rest['aria-disabled']===true||rest['aria-disabled']==='true';
  const nativeButton=Component==='button'||(isMotionComponent(Component)&&unwrapMotionComponent(Component)==='button');
  const nodeRef=useRef(null),widthRef=useRef(null);
  const attachRef=useCallback(node=>{nodeRef.current=node;if(typeof ref==='function')ref(node);else if(ref)ref.current=node;},[ref]);
  useLayoutEffect(()=>{if(wrapped&&!loading&&nodeRef.current)widthRef.current=nodeRef.current.getBoundingClientRect().width;},[loading,wrapped,children,className]);
  const useFlip=flip&&!iconOnly;
  const label=useFlip?<span className="sb-flip-label">
    <span className="sb-flip-face sb-flip-front">{children}</span>
    <span className="sb-flip-face sb-flip-back" aria-hidden="true">{children}</span>
  </span>:children;
  const stableStyle=loading&&!fullWidth&&!/w-full/.test(className)&&widthRef.current?{...rest.style,width:widthRef.current,flexShrink:0}:rest.style;
  return <Component {...rest} ref={attachRef} style={stableStyle} type={nativeButton?(type??'button'):undefined} className={`sb-ui-button ${className}`} data-variant={tone} data-size={size} data-inverse={inverse||undefined} data-full-width={fullWidth||undefined} data-icon-only={iconOnly||undefined} data-surface={structural||undefined} data-loading={loading||undefined} data-flip={useFlip||undefined} disabled={nativeButton?blocked:undefined} aria-disabled={blocked||undefined} aria-busy={loading||rest['aria-busy']||undefined} href={nativeButton?undefined:blocked?undefined:rest.href} tabIndex={!nativeButton&&blocked?-1:rest.tabIndex} onClick={event=>{if(blocked){event.preventDefault();event.stopPropagation();return;}if(wrapped&&nodeRef.current)widthRef.current=nodeRef.current.getBoundingClientRect().width;onClick?.(event);}}>
    {wrapped?<span className="sb-ui-button-content" style={loading?{opacity:0}:undefined}>{icon(iconLeft)}{label}{icon(iconRight)}</span>:<>{icon(iconLeft)}{label}{icon(iconRight)}</>}
    {loading&&<span className="sb-ui-button-spinner" aria-hidden="true"/>}
  </Component>;
}
export const Button=forwardRef(ButtonView);
Button.displayName='Button';
