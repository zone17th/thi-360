import { act, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { supportApi } from "./submission";
import { SupportThread } from "./thread";

it("announces the first public reply after an empty read and does not announce a repeat read", async () => {
  const api = supportApi(null), id = crypto.randomUUID(), at = "2026-12-01T02:00:00Z";
  vi.spyOn(api,"getMySupportTicket").mockResolvedValue({ticketId:id,receivedAt:at,category:"OTHER",state:"NEW",relatedTicketId:null,source:null});
  const messages = vi.spyOn(api,"listMySupportMessages").mockResolvedValue({items:[],nextCursor:null});
  const {client,container} = renderWithProviders(<SupportThread owner="a" id={id} api={api}
    from="/account/support#request-a" verify={async()=>{}} supplement={()=>null}/>);
  await screen.findByText("Chưa có tin nhắn công khai.");
  const live = container.querySelector('[aria-live="polite"]')!;
  expect(live).toBeEmptyDOMElement();
  const received = (text:string) => ({messageId:crypto.randomUUID(),receivedAt:at,author:"STAFF" as const,text,files:[]});
  const one = received("Nội dung chỉ hiện trong trao đổi"), two = received("Phản hồi tiếp theo");
  const refresh = () => act(async()=>{await client.invalidateQueries({queryKey:["support","a","messages",id]});});
  messages.mockResolvedValue({items:[one],nextCursor:null});
  await refresh();
  await waitFor(()=>expect(live).toHaveTextContent("Có tin nhắn mới."));
  const changes:string[]=[];
  const observer=new MutationObserver(()=>changes.push(live.textContent??""));
  observer.observe(live,{childList:true,subtree:true,characterData:true});
  try {
    await refresh();
    expect(changes).toHaveLength(0);
    messages.mockResolvedValue({items:[two,one],nextCursor:null});
    await refresh();
    await waitFor(()=>expect(changes).toContain("Có tin nhắn mới."));
    expect(changes.filter(Boolean)).toEqual(["Có tin nhắn mới."]);
    expect(live).not.toHaveTextContent(one.text);
  } finally {observer.disconnect();}
});
