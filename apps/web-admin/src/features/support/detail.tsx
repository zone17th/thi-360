"use client";

import * as api from "@thi360/api-client";
import {useQuery} from "@tanstack/react-query";
import {Button, DetailHeader, Dialog, DialogContent, DialogTitle, DialogDescription, StatusChip} from "@thi360/ui";
import {useSearchParams} from "next/navigation";
import {useRef,useState} from "react";
import {EventTime} from "@/features/audit/event-time";
import {cleanFilter,listHref} from "./filters";
import {denied,Notice,scopeOptions,useDesk,type Desk} from "./shared";

type Messages=Awaited<ReturnType<typeof api.listSupportDeskMessages>>;
type RecordView=Awaited<ReturnType<typeof api.getSupportDeskTicket>>;
type History=NonNullable<Awaited<ReturnType<typeof api.getSupportTicketHistory>>["items"]>;
type Command="claim"|"assign"|"reply"|"note"|"close"|"transfer"|"investigate"|"link"|"unlink"|"newIncident";
const commands:Command[]=["claim","assign","reply","note","investigate","newIncident","link","unlink","transfer","close"];
const actions={ASSIGN:true,TRANSFER:true,LINK:true,UNLINK:true,INVESTIGATE:true,CLOSE:true,CHANNEL_RECEIPT:true,TECHNICAL_RESPONSE:true,REFUND_CLOCK:true} satisfies Record<NonNullable<History[number]["action"]>,true>;
const channels={EMAIL:true,HOTLINE:true};
const realms=["APP","MASTER"] as const;
const rules={TECHNICAL_24_WEEKDAY_V1:true,VALID_EMAIL_3D_V1:true,VERIFIED_PAYMENT_48H_V1:true,REFUND_APPROVED_7D_V1:true};
function label<K extends Parameters<Desk["t"]>[0]>(t:Desk["t"],known:Record<K,boolean>,code:string|undefined,fallback:Parameters<Desk["t"]>[0]){
 return t(code&&Object.hasOwn(known,code)?code as K:fallback);
}
function CalendarList({t,entries}:{t:Desk["t"];entries:[string,{version?:string;source?:string}][]}){
 return <><dt>{t("calendar")}</dt><dd><ul>{entries.map(([year,ref])=><li key={year}><details><summary>{year}</summary>
 <dl><dt>{t("calendarVersion")}</dt><dd>{ref.version||t("unknown")}</dd><dt>{t("calendarSource")}</dt><dd>{ref.source||t("unknown")}</dd></dl>
 </details></li>)}</ul></dd></>;
}

export function Detail({id}:{id:string}){
 const desk=useDesk(),{user,client,t}=desk,filters=useSearchParams().toString();
 const canWrite=!!user?.permissions.includes("SUPPORT.MODIFY");
 const query=useQuery({...scopeOptions,queryKey:["desk-ticket",user?.realm,user?.id,canWrite,id],enabled:!!user,queryFn:async()=>{
  const record=await api.getSupportDeskTicket(client(),id);
  const messages=await api.listSupportDeskMessages(client(),id);
  // Queue-level read and modify scopes can differ even when a user holds both permission codes.
  const history=canWrite?await api.getSupportTicketHistory(client(),id).catch(async e=>{
    if(e instanceof api.DeskHttpError&&(e.status===403||e.status===404)){
      // A view-only operator can read the ticket but not its investigation history.
      // Recheck the ticket to distinguish that case from a transfer during this request.
      await api.getSupportDeskTicket(client(),id);
      return null;
    }
    throw e;
  }):null;
  return {record,messages,history:history?.items??[],editable:history!==null};
 }});
 const [lost,setLost]=useState(false);
 if(!user||query.isError||!query.data||lost) return <Notice desk={desk} error={lost?new api.DeskHttpError(403):query.error} reload={()=>{setLost(false);void query.refetch();}}/>;
 const {record,messages,history,editable}=query.data;
 return <section className="grid w-full min-w-0 gap-5 break-words">
 <DetailHeader back={{href:listHref(filters,id),label:t("back")}} title={t("ticket")}
   chips={<StatusChip tone={record.ticket.state==="RESOLVED"?"success":record.ticket.state==="IN_PROGRESS"?"info":"neutral"}>{t(record.ticket.state)}</StatusChip>}
   description={<><span className="wrap-anywhere">{id}</span> · {t(record.ticket.category)}</>}/>
 <CaseFile key={[user.realm,user.id,id,record.queueId,editable].join(":")} {...{id,desk,record,messages,history,editable}} onLost={()=>setLost(true)} reload={async()=>{await query.refetch({throwOnError:true});}}/></section>;
}

function CaseFile({id,desk,record,messages,history,editable,onLost,reload}:{id:string;desk:Desk;record:RecordView;messages:Messages;history:History;editable:boolean;onLost:()=>void;reload:()=>Promise<void>}){
 const {client,t,user}=desk;
 const search=useSearchParams(), sourceContext=new URLSearchParams({supportTicket:id});
 const queue=cleanFilter(new URLSearchParams(search.toString())).toString();
 if(queue)sourceContext.set("queue",queue);
 const [cmd,setCmd]=useState<Command|null>(null),[version,setVersion]=useState(record.version);
 const [reply,setReply]=useState(""),[note,setNote]=useState(""),[reason,setReason]=useState(""),[target,setTarget]=useState("");
 const [realm,setRealm]=useState<typeof realms[number]>("APP");
 const [pending,setPending]=useState(false),[status,setStatus]=useState<"conflict"|"uncertain"|"recorded"|null>(null);
 const lock=useRef(false), keys=useRef({reply:"",note:""});
 const requiresTarget=cmd==="assign"||cmd==="transfer"||cmd==="link"||cmd==="unlink";
 const requiresReason=(requiresTarget&&cmd!=="assign")||cmd==="close"||cmd==="investigate"||cmd==="newIncident";
 const changed=version!==record.version;
 const readonly=record.ticket.state==="RESOLVED"||!editable;
 const valid=!readonly&&!changed&&(!requiresTarget||/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(target))&&(!requiresReason||!!reason.trim())&&(cmd!=="reply"&&cmd!=="close"||!!reply.trim())&&(cmd!=="note"||!!note.trim());
 async function readAgain(){try{await reload();setStatus(null);setCmd(null);}catch(e){if(denied(e))onLost();else setStatus("uncertain");}}
 async function submit(){if(!user||!cmd||!valid||lock.current)return;
  lock.current=true;setPending(true);
  const v={expectedVersion:version};
  try{
   if(cmd==="claim") await api.assignSupportTicket(client(),id,v);
   else if(cmd==="assign") await api.assignSupportTicket(client(),id,{...v,recipient:{realm,id:target}});
   else if(cmd==="newIncident") {
    if(!record.queueId)return;
    const created=await api.createSupportIncident(client(),{queueId:record.queueId,title:reason});
    if(!created.incidentId)throw Error("No incident receipt");
    setCmd("link");setReason("");setTarget(created.incidentId);return;
   }
   else if(cmd==="transfer") await api.transferSupportTicket(client(),id,{...v,destinationQueueId:target,reason});
   else if(cmd==="link"||cmd==="unlink") await api.linkSupportTicket(client(),id,{...v,incidentId:target,reason,action:cmd==="link"?"LINK":"UNLINK"});
   else if(cmd==="investigate") await api.investigateSupportTicket(client(),id,{...v,basis:reason});
   else if(cmd==="close") await api.closeSupportTicket(client(),id,{...v,publicResponse:reply,conclusion:reason});
   else{
    const messageKey=(keys.current[cmd]||=crypto.randomUUID());
    const r=cmd==="note"?await api.addInternalSupportNote(client(),id,{...v,messageKey,internalText:note}):await api.replyToSupportTicket(client(),id,{...v,messageKey,publicText:reply});
    if(r.result!=="RECORDED")throw Error("Missing receipt");
    keys.current[cmd]="";if(cmd==="note")setNote("");else setReply("");
   }
   setCmd(null);setStatus("recorded");await reload();
  }catch(e){if(denied(e))onLost();else setStatus(e instanceof api.DeskHttpError&&e.status===409?"conflict":"uncertain");}finally{lock.current=false;setPending(false);}
 }
 async function file(fid:string,name:string){try{const blob=await api.getDeskSupportFile(client(),fid);const url=URL.createObjectURL(blob);
   try{const a=document.createElement("a");a.href=url;a.download=name;a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),0);}
 }catch(e){if(denied(e))onLost();else setStatus("uncertain");}}
 const bucket=(rows:Messages["publicMessages"])=><ul>{rows.map(m=><li key={m.messageId} className="border-b border-border py-2"><p className="whitespace-pre-wrap">{m.text}</p>{m.files?.map(f=><Button key={f.id} onClick={()=>void file(f.id,f.name)}>{f.name}</Button>)}</li>)}</ul>;
 return <>
 {record.destination?.kind==="ORDER"&&user?.permissions.includes("ORDER.VIEW")?
  <a className="underline" href={"/orders/"+encodeURIComponent(record.destination.key)+"?"+sourceContext}>{t("order")}</a>:
  record.destination?.kind==="ATTEMPT"&&user?.permissions.includes("ATTEMPT.VIEW")?
  <a className="underline" href={"/attempts/"+encodeURIComponent(record.destination.key)+"?"+sourceContext}>{t("attempt")}</a>:
  record.ticket.category!=="OTHER"&&<p>{t("noSource")}</p>}
 {editable&&record.ticket.category==="ORDER"&&<RefundDeadlines desk={desk} id={id}/>}
 {user?.permissions.includes("ORDER.VIEW")&&record.destination?.kind==="ORDER"&&record.destination.grantClock&&
   <GrantDeadline desk={desk} clock={record.destination.grantClock}/>}
 <div className="grid gap-4 md:grid-cols-2"><section><h2>{t("conversation")}</h2>{messages.publicMessages.length?bucket(messages.publicMessages):t("empty")}</section><section><h2>{t("notes")}</h2>{messages.internalNotes.length?bucket(messages.internalNotes):t("empty")}</section></div>
 {editable&&<section aria-labelledby="ticket-history-title"><h2 id="ticket-history-title">{t("history")}</h2><ul className="divide-y divide-border">{history.map(h=><li key={h.transitionId} className="space-y-1 py-2">
 <div className="flex flex-wrap items-baseline gap-x-3"><span className="font-medium">{label(t,actions,h.action,"otherHistoryAction")}</span>
 {h.occurredAt&&<span className="text-caption text-text-secondary"><EventTime value={h.occurredAt}/></span>}</div>
 {h.reason&&<p className="whitespace-pre-wrap">{t("reason")}: {h.reason}</p>}
 {(h.action==="CHANNEL_RECEIPT"||h.action==="TECHNICAL_RESPONSE")&&<dl className="grid gap-x-4 sm:grid-cols-[max-content_minmax(0,1fr)] [&>dt]:text-text-secondary">
 {h.receiptChannel&&<><dt>{t("channel")}</dt><dd>{label(t,channels,h.receiptChannel,"otherReceiptChannel")}</dd></>}
 <TimeField label={t("technicalReceipt")} value={h.originalReceipt} unknown={t("unknown")}/>
 <TimeField label={t("due")} value={h.technicalDueAt} unknown={t("unknown")}/>
 <TimeField label={t("technicalReply")} value={h.humanResponseAt} unknown={t("unknown")}/>
 {h.ruleVersion&&<><dt>{t("rule")}</dt><dd>{label(t,rules,h.ruleVersion,"otherDeadlineRule")}</dd></>}
 </dl>}
 {h.incidentId&&<a href={"/support/incidents/"+encodeURIComponent(h.incidentId)}>{t("incident")}</a>}</li>)}</ul></section>}
 {user?.permissions.includes("AUDIT.VIEW")&&<a href={"/audit?"+new URLSearchParams({targetType:"TICKET",targetId:id,returnTo:"/support/"+id+(queue?"?"+queue:"")})}>{t("audit")}</a>}
 {status&&<p role="status">{t(status)} {status!=="recorded"&&<Button onClick={()=>void readAgain()}>{t("retry")}</Button>}</p>}
 {!readonly&&<div className="flex flex-wrap gap-2">{commands.map(c=><Button key={c} disabled={pending||status==="conflict"||status==="uncertain"} onClick={()=>{setVersion(record.version);setCmd(c);setReason("");setTarget("");setRealm("APP");}}>{t(c)}</Button>)}</div>}
 <Dialog open={!!cmd} onOpenChange={open=>{if(!open&&!pending)setCmd(null);}}><DialogContent>{cmd&&<><DialogTitle>{t(cmd)}</DialogTitle><DialogDescription>{t("ticket")}: {id} · {t("account")}: {record.ownerId}</DialogDescription>
 {requiresTarget&&<label>{t(cmd==="transfer"?"dest":cmd==="assign"?"assignee":"incidentId")}<input value={target} onChange={e=>setTarget(e.target.value)} required/></label>}
 {cmd==="assign"&&<label>{t("realm")}<select value={realm} onChange={e=>setRealm(e.target.value==="MASTER"?"MASTER":"APP")}>{realms.map(v=><option key={v} value={v}>{t(v)}</option>)}</select></label>}
 {(cmd==="reply"||cmd==="close")&&<label>{t("reply")}<textarea maxLength={8000} required value={reply} onChange={e=>{if(reply!==e.target.value)keys.current.reply="";setReply(e.target.value);}}/></label>}
 {cmd==="note"&&<label>{t("note")}<textarea maxLength={8000} required value={note} onChange={e=>{if(note!==e.target.value)keys.current.note="";setNote(e.target.value);}}/></label>}
 {requiresReason&&<label>{t(cmd==="close"?"conclusion":cmd==="newIncident"?"title":"reason")}<textarea value={reason} required maxLength={cmd==="newIncident"?160:2000} onChange={e=>setReason(e.target.value)}/></label>}
 {changed||status==="conflict"||status==="uncertain"?<p role="alert">{t(status==="uncertain"?"uncertain":"conflict")} <Button onClick={()=>void readAgain()}>{t("retry")}</Button></p>:null}
 <Button disabled={!valid||pending||status==="conflict"||status==="uncertain"} onClick={()=>void submit()}>{t("confirm")}</Button><Button disabled={pending} onClick={()=>setCmd(null)}>{t("cancel")}</Button></>}</DialogContent></Dialog>
 </>;
}

function TimeField({label,value,unknown}:{label:string;value?:string;unknown:string}){
 return <><dt>{label}</dt><dd>{value?<EventTime value={value}/>:unknown}</dd></>;
}

function GrantDeadline({desk,clock}:{desk:Desk;clock:NonNullable<NonNullable<RecordView["destination"]>["grantClock"]>}){
 const {t}=desk,unknown=t("unknown"),calendars=Object.entries(clock.calendars??{});
 return <section><h2>{t("grantClock")}</h2><dl>
 <TimeField label={t("paidReceipt")} value={clock.receivedAt} unknown={unknown}/>
 <TimeField label={t("grantDeadline")} value={clock.dueAt} unknown={unknown}/>
 <TimeField label={t("actualGrant")} value={clock.grantedAt} unknown={unknown}/>
 <dt>{t("state")}</dt><dd>{clock.state&&clock.state!=="UNKNOWN"?t(clock.state):unknown}</dd>
 {clock.ruleVersion&&<><dt>{t("rule")}</dt><dd>{label(t,rules,clock.ruleVersion,"otherDeadlineRule")}</dd></>}
 {calendars.length>0&&<CalendarList t={t} entries={calendars}/>}
 </dl>{clock.missingYear!=null&&<p>{t("missingYear").replace("{year}",String(clock.missingYear))}</p>}</section>;
}

function RefundDeadlines({desk,id}:{desk:Desk;id:string}){
 const {client,t,user}=desk;
 const q=useQuery({...scopeOptions,queryKey:["desk-refund-clock",user?.realm,user?.id,id],queryFn:()=>api.getRefundCorrespondenceClock(client(),id)});
 if(!q.data||q.isError)return <Notice desk={desk} error={q.error} reload={()=>void q.refetch()}/>;
 const clock=q.data, unknown=t("unknown");
 const calendars=Object.entries(clock.calendars??{});
 return <section><h2>{t("correspondence")}</h2><dl>
 <TimeField label={t("incidentTime")} value={clock.incident?.effectiveAt} unknown={unknown}/>
 <TimeField label={t("firstEmail")} value={clock.firstEmail?.effectiveAt} unknown={unknown}/>
 <TimeField label={t("supplement")} value={clock.firstSupplementRequest?.effectiveAt} unknown={unknown}/>
 <TimeField label={t("validEmail")} value={clock.validEmail?.effectiveAt} unknown={unknown}/>
 <TimeField label={t("emailDue")} value={clock.submissionClosesExclusive} unknown={unknown}/>
 <dt>{t("windowState")}</dt><dd>{clock.window&&clock.window!=="UNKNOWN"?t(clock.window):unknown}</dd>
 <TimeField label={t("responseDue")} value={clock.responseDueAt} unknown={unknown}/>
 <TimeField label={t("staffEmail")} value={clock.humanResponse?.effectiveAt} unknown={unknown}/>
 <dt>{t("responseState")}</dt><dd>{clock.response&&clock.response!=="UNKNOWN"?t(clock.response):unknown}</dd>
 <dt>{t("rule")}</dt><dd>{clock.ruleVersion?label(t,rules,clock.ruleVersion,"otherDeadlineRule"):unknown}</dd>
 {calendars.length>0&&<CalendarList t={t} entries={calendars}/>}
 </dl>{clock.missingCalendarYear!=null&&<p>{t("missingYear").replace("{year}",String(clock.missingCalendarYear))}</p>}</section>;
}
