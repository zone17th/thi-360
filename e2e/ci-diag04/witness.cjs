"use strict";
// Serialized into the single synthetic page. Node retains this same object for the whole experiment.
function install(title) {
  const doc=document, trg=doc.querySelector("#trigger"), menu=doc.querySelector("#menu"),
    items=Array.from(menu.querySelectorAll('[role="menuitem"]'));
  if(items.length!==2) throw Error("fixture shape");
  menu.focus(); // one setup focus only; never used to repair either arm
  const life=new AbortController(); let active=null, closed=false, outside=0;
  const where=e=>e===menu?"menu":e===trg?"trigger":e===items[0]?"item0":e===items[1]?"item1":"other";
  function actors(){
    const rect=menu.getBoundingClientRect();
    return !closed && document===doc && location.href==="about:blank" && doc.title===title &&
      doc.visibilityState==="visible" && doc.hasFocus() && doc.activeElement===menu &&
      doc.querySelectorAll("#trigger").length===1 && doc.querySelectorAll("#menu").length===1 &&
      doc.querySelector("#trigger")===trg && doc.querySelector("#menu")===menu &&
      trg.getAttribute("aria-controls")===menu.id && trg.getAttribute("aria-expanded")==="true" &&
      menu.getAttribute("role")==="menu" && menu.isConnected && rect.width>0 && rect.height>0 &&
      getComputedStyle(menu).visibility==="visible" && menu.children.length===2 &&
      items.every((it,i)=>menu.children[i]===it && it.getAttribute("role")==="menuitem" &&
        !it.matches('[disabled],[aria-disabled="true"],[data-disabled]'));
  }
  function slot(){return {count:0,first:null};}
  function validPhase(a){return a.mark===null || performance.now()-a.mark<=900;}
  function event(point,e){
    if(e.key!=="ArrowDown")return;
    const a=active;
    if(!a || !validPhase(a)){if(point==="window")outside=Math.min(2,outside+1);return;}
    const s=a[point]; if(s.count>0)a.duplicate=true;
    if(s.count===2)a.overflow=true;
    s.count=Math.min(2,s.count+1);
    s.first??={target:where(e.target),trusted:e.isTrusted,repeat:e.repeat,
      modified:e.altKey||e.ctrlKey||e.metaKey||e.shiftKey,prevented:e.defaultPrevented};
  }
  const on=(target,type,fn,capture)=>target.addEventListener(type,fn,{capture,passive:true,signal:life.signal});
  on(window,"keydown",e=>event("window",e),true);
  on(menu,"keydown",e=>event("menu",e),true);
  on(doc,"keydown",e=>event("bubble",e),false);
  const invalidate=()=>{if(active)active.valid=false;};
  on(window,"blur",invalidate,false);
  on(window,"pagehide",()=>{closed=true;invalidate();},false);
  on(doc,"visibilitychange",()=>{if(doc.hidden)invalidate();},false);
  on(doc,"focusin",e=>{
    if(!active)return;
    if(active.transitions.length<8)active.transitions.push(where(e.target));else active.overflow=true;
    if(e.target!==menu)invalidate();
  },true);
  function snapshot(k){
    if(active?.key!==k)throw Error("phase");
    const {mark,key,...trace}=active;
    return {...trace,valid:trace.valid&&actors(),outside,focus:where(doc.activeElement),
      postReturnMs:mark===null?null:Math.floor(performance.now()-mark)};
  }
  return {actors, arm(k){
    if(active||outside||!actors())throw Error("cannot arm");
    active={key:k,mark:null,preFocus:where(doc.activeElement),returnedFocus:null,valid:true,window:slot(),menu:slot(),bubble:slot(),duplicate:false,overflow:false,transitions:[]};
  },mark(k){if(active?.key!==k||active.mark!==null)throw Error("phase");active.mark=performance.now();active.returnedFocus=where(doc.activeElement);if(!actors())invalidate();},
  end(k){const trace=snapshot(k);active=null;return trace;},snapshot,interval(){return outside;},
  close(){closed=true;active=null;life.abort();return outside;}};
}
module.exports={install};
