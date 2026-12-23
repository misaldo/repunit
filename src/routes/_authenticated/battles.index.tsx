import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageShell } from "@/components/app-shell";
import { CrewBattles } from "@/components/crew-battles";
import { CrewMatchmaking } from "@/components/crew-matchmaking";
import { LiveBattleCard } from "@/components/live-battle-card";
import { supabase } from "@/integrations/supabase/client";
import { Swords, Trophy, History } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route=createFileRoute("/_authenticated/battles/")({head:()=>({meta:[{title:"Battles — REPUNIT"},{name:"description",content:"Weekly crew battles and rival challenges."}]}),component:Battles});
function Battles(){
 const {user}=Route.useRouteContext();
 const [historyOnly, setHistoryOnly] = useState(false);
 useEffect(() => {
  setHistoryOnly(new URLSearchParams(window.location.search).get("history") === "1");
 }, []);
 const {data:crews=[],isLoading,isError,refetch}=useQuery({queryKey:["battle-crews",user.id],queryFn:async()=>{
  const {data:members,error}=await (supabase as any).from("crew_members").select("crew_id,role").eq("user_id",user.id);
  if(error)throw error;
  const ids=[...new Set((members??[]).map((m:any)=>m.crew_id))];
  if(!ids.length)return [];
  const {data:rows,error:crewError}=await (supabase as any).from("crews").select("id,name,logo_url").in("id",ids);
  if(crewError)throw crewError;
  const byId=new Map((rows??[]).map((crew:any)=>[crew.id,crew]));
  return (members??[]).map((m:any)=>({...m,crews:byId.get(m.crew_id)??null}));
 }});
 return <PageShell>
  <div className="relative py-3">
   <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-[min(80vw,560px)] -translate-x-1/2 rounded-full bg-primary/[0.08] blur-3xl"/>
   <h1 className="relative text-center font-stat text-6xl font-black uppercase tracking-tight sm:text-8xl">BATTLES</h1>
   <div className="relative mt-7 flex flex-wrap justify-center gap-2.5">
    <Button asChild variant={historyOnly?"hero":"line"}><a href="/battles?history=1"><History className="mr-2 h-4 w-4"/>Battle history</a></Button>
    {historyOnly&&<Button asChild variant="line"><a href="/battles"><Swords className="mr-2 h-4 w-4"/>Active battles</a></Button>}
    <Button asChild variant="hero"><Link to="/people"><Swords className="mr-2 h-4 w-4"/>Challenge a friend</Link></Button>
    <Button asChild variant="line"><Link to="/leaderboards"><Trophy className="mr-2 h-4 w-4"/>View TOP</Link></Button>
    <Button asChild variant="line"><Link to="/crews"><Swords className="mr-2 h-4 w-4"/>Find a crew</Link></Button>
   </div>
  </div>

  {!historyOnly && <div className="mt-6"><LiveBattleCard compact /></div>}

  {isLoading&&!crews.length?<p className="mt-8 text-sm text-muted-foreground">Loading your crews…</p>:isError&&!crews.length?<div className="mt-8"><p>Could not load your crews.</p><Button className="mt-3" variant="line" onClick={()=>refetch()}>Try again</Button></div>:crews.length===0?<div className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center"><Swords className="mx-auto h-8 w-8 text-primary"/><h2 className="mt-3 font-bold">Join the competition</h2><Button asChild variant="hero" className="mt-4"><Link to="/crews">Explore crews</Link></Button></div>:<div className="mt-8 space-y-10">{crews.map((m:any)=>m.crews&&<section key={m.crew_id} className="battle-enter"><div className="mb-3 flex items-center justify-between"><Link to="/crews/$id" params={{id:m.crew_id}} className="flex min-w-0 items-center gap-3 font-stat text-2xl uppercase transition hover:text-primary"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-elevated">{m.crews.logo_url ? <img src={m.crews.logo_url} alt={`${m.crews.name} profile`} className="h-full w-full object-cover"/> : <Swords className="h-5 w-5 text-primary"/>}</span><span className="truncate">{m.crews.name}</span></Link><Link to="/crews/$id" params={{id:m.crew_id}} className="text-xs font-bold text-primary hover:underline">Crew page →</Link></div>{!historyOnly && <CrewMatchmaking crewId={m.crew_id} isAdmin={m.role==="admin"}/>}
<CrewBattles crewId={m.crew_id} userId={user.id} isAdmin={m.role==="admin"} historyOnly={historyOnly}/></section>)}</div>}
 </PageShell>;
}
