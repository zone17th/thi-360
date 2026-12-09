import {afterEach,expect,it,vi} from "vitest";
import {fireEvent,render,screen} from "@testing-library/react";
import {clearReturnSource,useReturnPath} from "@/features/audit/return-link";
import {SourceJournalEntry} from "./journal-entry";
const rights=vi.hoisted(()=>new Set(["AUDIT.VIEW","ORDER.VIEW","ATTEMPT.VIEW"]));
const current=vi.hoisted(()=>({search:""}));
vi.mock("next/navigation",()=>({useSearchParams:()=>new URLSearchParams(current.search)}));
vi.mock("@/features/session/session-provider",()=>({usePermissions:()=>({can:(p:string)=>rights.has(p)})}));
vi.mock("next-intl",()=>({useTranslations:()=>()=>"Journal"}));
afterEach(()=>{
 clearReturnSource();
 history.replaceState(null,"","/");
 sessionStorage.clear();
});
it("preserves the exact permitted source, and drops the anchor on loss of either permission",()=>{
 const {rerender}=render(<SourceJournalEntry source={{kind:"order",code:"DH-42"}}/>);
 const link=()=>new URL(screen.getByRole("link").getAttribute("href")!,location.origin);
 expect(link().searchParams.get("orderCode")).toBe("DH-42");expect(link().searchParams.get("returnTo")).toBe("/orders/DH-42");
 rerender(<SourceJournalEntry source={{kind:"attempt",id:"attempt-71"}}/>);
 expect(link().searchParams.get("targetType")).toBe("ATTEMPT");expect(link().searchParams.get("targetId")).toBe("attempt-71");expect(link().searchParams.get("returnTo")).toBe("/attempts/attempt-71");
 rights.delete("AUDIT.VIEW");rerender(<SourceJournalEntry source={{kind:"attempt",id:"attempt-71"}}/>);expect(screen.queryByRole("link")).toBeNull();
 rights.add("AUDIT.VIEW");rights.delete("ORDER.VIEW");rerender(<SourceJournalEntry source={{kind:"order",code:"DH-42"}}/>);expect(screen.queryByRole("link")).toBeNull();
 rights.add("ORDER.VIEW");
});

it("retains the ticket and queue filters on both business pages only for a support reader",()=>{
 const ticket="a2345678-1234-4567-8901-112233445566";
 const context=new URLSearchParams({supportTicket:ticket,queue:"code="+ticket});
 current.search=context.toString()+"&extra=ignored";
 rights.add("SUPPORT.VIEW");
 try {
  const {rerender}=render(<SourceJournalEntry source={{kind:"order",code:"DH-42"}}/>);
  const back=()=>new URL(screen.getByRole("link").getAttribute("href")!,location.origin).searchParams.get("returnTo");
  expect(back()).toBe("/orders/DH-42?"+context);
  rerender(<SourceJournalEntry source={{kind:"attempt",id:"attempt-71"}}/>);
  expect(back()).toBe("/attempts/attempt-71?"+context);
  rights.delete("SUPPORT.VIEW");
  rerender(<SourceJournalEntry source={{kind:"attempt",id:"attempt-71"}}/>);
  expect(back()).toBe("/attempts/attempt-71");
 } finally {current.search="";rights.delete("SUPPORT.VIEW");}
});

it("records the return path on primary Link click without relying on document.referrer",()=>{
 const ref=vi.spyOn(document,"referrer","get").mockReturnValue("");
 function Probe({path}:{path:string}){
  const verified=useReturnPath(path,"viewer-a");
  return verified?<a href={verified}>Back</a>:null;
 }
 try {
  const entry=render(<SourceJournalEntry source={{kind:"order",code:"DH-42"}}/>);
  const link=screen.getByRole("link");
  // Ctrl+click opens in a new tab and must not arm the current tab's return link.
  fireEvent.click(link,{ctrlKey:true});
  entry.unmount();
  const afterCtrl=render(<Probe path="/orders/DH-42"/>);
  expect(screen.queryByRole("link",{name:"Back"})).toBeNull();
  afterCtrl.unmount();

  const second=render(<SourceJournalEntry source={{kind:"order",code:"DH-42"}}/>);
  fireEvent.click(screen.getByRole("link"));
  second.unmount();
  render(<Probe path="/orders/DH-42"/>);
  expect(screen.getByRole("link",{name:"Back"})).toHaveAttribute("href","/orders/DH-42");
 } finally {ref.mockRestore();}
});
