import { useMemo, useState } from "react";
type Period = "WEEK" | "MONTH" | "ALL TIME";
type Category = "LIFTERS" | "CREWS" | "GYMS";
const lifters = [{
  rank: 1,
  name: "ALEXANDER K.",
  sub: "IRON LEGION",
  score: "612.5",
  move: "+2",
  initials: "AK"
}, {
  rank: 2,
  name: "MARCUS V.",
  sub: "NO LIMITS",
  score: "590.0",
  move: "−1",
  initials: "MV"
}, {
  rank: 3,
  name: "DANIEL R.",
  sub: "IRON LEGION",
  score: "575.0",
  move: "+4",
  initials: "DR"
}, {
  rank: 4,
  name: "JAKUB S.",
  sub: "BARBELL CLUB",
  score: "552.5",
  move: "+1",
  initials: "JS"
}, {
  rank: 5,
  name: "LEO M.",
  sub: "NO LIMITS",
  score: "540.0",
  move: "−2",
  initials: "LM"
}];
const crews = [{
  rank: 1,
  name: "IRON LEGION",
  sub: "18 LIFTERS",
  score: "8,420",
  move: "+1"
}, {
  rank: 2,
  name: "NO LIMITS",
  sub: "16 LIFTERS",
  score: "8,105",
  move: "−1"
}, {
  rank: 3,
  name: "BARBELL CLUB",
  sub: "21 LIFTERS",
  score: "7,890",
  move: "+2"
}, {
  rank: 4,
  name: "BEAST MODE",
  sub: "14 LIFTERS",
  score: "7,540",
  move: "—"
}];
const gyms = [{
  rank: 1,
  name: "IRON HOUSE",
  sub: "PRAHA · CZ",
  score: "24,850",
  move: "+1"
}, {
  rank: 2,
  name: "POWER FACTORY",
  sub: "BRNO · CZ",
  score: "23,910",
  move: "−1"
}, {
  rank: 3,
  name: "BARBELL DISTRICT",
  sub: "OSTRAVA · CZ",
  score: "22,760",
  move: "+3"
}, {
  rank: 4,
  name: "STRENGTH LAB",
  sub: "PARDUBICE · CZ",
  score: "21,420",
  move: "—"
}];
function Medal({
  rank
}: {
  rank: number;
}) {
  const cls = rank === 1 ? "bg-[#d6ad55] text-[#17130b] shadow-[0_0_22px_#d6ad5540]" : rank === 2 ? "bg-[#aeb7c2] text-[#15191e]" : rank === 3 ? "bg-[#a96c45] text-[#160e09]" : "bg-white/[0.055] text-white/65 border border-white/[0.07]";
  return <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black tabular-nums ${cls}`}>{rank}</span>;
}
export const REPUNITTOPLeaderboard = () => {
  const [period, setPeriod] = useState<Period>("WEEK");
  const [category, setCategory] = useState<Category>("LIFTERS");
  const [metric, setMetric] = useState("TOTAL");
  const [query, setQuery] = useState("");
  const rows = useMemo(() => (category === "LIFTERS" ? lifters : category === "CREWS" ? crews : gyms).filter(x => x.name.toLowerCase().includes(query.toLowerCase())), [category, query]);
  return <main className="min-h-screen bg-[#090a0b] text-white">
  <div className="mx-auto min-h-screen w-full max-w-[480px] overflow-hidden border-x border-white/[0.045] bg-[#0c0d0f] pb-28">
   <header className="flex items-center justify-between px-5 pb-5 pt-6">
    <div className="flex items-center gap-2.5"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e33b35] text-sm font-black">R</div><span className="text-[13px] font-black tracking-[0.23em]">REPUNIT</span></div>
    <button aria-label="Profile" className="h-9 w-9 rounded-full border border-white/10 bg-white/[0.06] text-xs font-bold">AK</button>
   </header>
   <section className="px-5">
    <div className="flex items-end justify-between"><div><p className="mb-1 text-[10px] font-bold tracking-[0.28em] text-[#e34a43]">GLOBAL RANKINGS</p><h1 className="text-[42px] font-black leading-none tracking-[-0.065em]">TOP</h1></div><div className="pb-1 text-right"><p className="text-[9px] font-bold tracking-[0.2em] text-white/35">YOUR POSITION</p><p className="text-xl font-black tabular-nums">#<span className="text-[#e34a43]">24</span></p></div></div>
    <div className="mt-5 flex rounded-xl border border-white/[0.07] bg-[#141619] p-1">{(["WEEK", "MONTH", "ALL TIME"] as Period[]).map(x => <button key={x} onClick={() => setPeriod(x)} className={`flex-1 rounded-lg py-2.5 text-[10px] font-extrabold tracking-[0.12em] transition-colors ${period === x ? "bg-[#e33b35] text-white shadow-lg shadow-red-950/30" : "text-white/40 hover:text-white"}`}>{x}</button>)}</div>
    <div className="mt-4 grid grid-cols-3 border-b border-white/[0.09]">{(["LIFTERS", "CREWS", "GYMS"] as Category[]).map(x => <button key={x} onClick={() => {
            setCategory(x);
            setQuery("");
          }} className={`relative py-3 text-[11px] font-black tracking-[0.16em] ${category === x ? "text-white" : "text-white/35 hover:text-white/70"}`}>{x}{category === x && <span className="absolute inset-x-5 bottom-0 h-[2px] rounded-full bg-[#e33b35]" />}</button>)}</div>
   </section>
   {category === "LIFTERS" && <section className="px-5 pt-5"><div className="relative overflow-hidden rounded-2xl border border-[#d6ad55]/25 bg-[radial-gradient(ellipse_at_75%_0%,#d6ad5522,transparent_55%),linear-gradient(135deg,#1d1b16,#111214_70%)] p-4"><div className="absolute right-4 top-2 text-[76px] font-black leading-none text-[#d6ad55]/[0.07]">1</div><div className="relative flex items-center justify-between"><div><div className="mb-3 inline-flex rounded-full border border-[#d6ad55]/25 bg-[#d6ad55]/10 px-2.5 py-1 text-[9px] font-black tracking-[0.18em] text-[#e7c77f]">♛ CURRENT LEADER</div><p className="text-[20px] font-black tracking-tight">ALEXANDER K.</p><p className="mt-1 text-[10px] font-semibold tracking-[0.14em] text-white/40">IRON LEGION · VERIFIED</p></div><div className="mr-1 flex h-[68px] w-[68px] items-center justify-center rounded-2xl border border-[#d6ad55]/30 bg-[#d6ad55]/10 text-xl font-black text-[#e7c77f]">AK</div></div><div className="relative mt-5 flex items-end justify-between border-t border-white/[0.08] pt-3"><div><p className="text-[9px] font-bold tracking-[0.2em] text-white/35">TOTAL LIFT</p><p className="mt-0.5 text-[32px] font-black leading-none tabular-nums">612.5 <span className="text-xs font-bold text-white/40">KG</span></p></div><span className="pb-1 text-[10px] font-bold text-emerald-400">↑ 2 PLACES</span></div></div></section>}
   <section className="px-5 pt-5">
    <div className="mb-3 flex items-center justify-between"><div><p className="text-[10px] font-black tracking-[0.2em] text-white/85">TOP {category}</p><p className="mt-1 text-[9px] font-medium tracking-wide text-white/30">RANKED BY VERIFIED STRENGTH</p></div><button onClick={() => setMetric(metric === "TOTAL" ? "BENCH" : "TOTAL")} className="rounded-lg border border-white/10 bg-white/[0.045] px-3 py-2 text-[9px] font-black tracking-[0.12em] text-white/70">{metric}⌄</button></div>
    <label className="mb-3 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141619] px-3 py-2.5"><svg viewBox="0 0 24 24" className="h-4 w-4 text-white/30" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m16 16 4 4" /></svg><input value={query} onChange={e => setQuery(e.target.value)} placeholder={`Search ${category.toLowerCase()}`} className="w-full bg-transparent text-xs text-white outline-none placeholder:text-white/25" /></label>
    <div className="space-y-2">{rows.map(item => <div key={item.rank} className="flex items-center gap-3 rounded-xl border border-white/[0.065] bg-[#141619] px-3 py-3 transition-colors hover:border-white/15"><Medal rank={item.rank} />{category === "LIFTERS" && <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25282c] text-[11px] font-black text-white/65">{(item as typeof lifters[number]).initials}</div>}<div className="min-w-0 flex-1"><p className="truncate text-[11px] font-black tracking-[0.08em]">{item.name}</p><p className="mt-1 truncate text-[9px] font-semibold tracking-[0.1em] text-white/35">{item.sub}</p></div><div className="text-right"><p className="text-[15px] font-black tabular-nums">{item.score}<span className="ml-1 text-[9px] font-bold text-white/35">KG</span></p><p className={`mt-1 text-[9px] font-bold ${item.move.startsWith("+") ? "text-emerald-400" : item.move.startsWith("−") ? "text-[#e06c65]" : "text-white/25"}`}>{item.move} <span className="font-medium text-white/25">RANK</span></p></div></div>)}{rows.length === 0 && <div className="rounded-xl border border-dashed border-white/10 py-8 text-center text-xs text-white/35">No results found</div>}</div>
    <p className="mt-4 text-center text-[9px] font-medium tracking-wide text-white/20">DESIGN PREVIEW · SAMPLE DATA · NOT LIVE RANKINGS</p>
   </section>
   <nav className="fixed bottom-0 left-1/2 z-20 flex w-full max-w-[480px] -translate-x-1/2 items-center justify-around border-t border-white/[0.08] bg-[#0d0e10]/95 px-2 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 backdrop-blur-xl">
    {[{
          label: "TOP",
          active: true,
          d: <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />
        }, {
          label: "BATTLES",
          active: false,
          d: <><path d="M7 3v5M17 3v5M4 8h16M5 8v11h14V8" /><path d="m9 13 2 2 4-4" /></>
        }, {
          label: "ADD",
          active: false,
          d: <path d="M12 5v14M5 12h14" />
        }, {
          label: "CREW",
          active: false,
          d: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>
        }, {
          label: "SPLIT",
          active: false,
          d: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 9h8M8 13h8M8 17h4" /></>
        }].map(x => <button key={x.label} className={`flex min-w-[54px] flex-col items-center gap-1.5 px-2 text-[8px] font-black tracking-[0.12em] ${x.active ? "text-[#ef514a]" : "text-white/35"}`}><svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{x.d}</svg>{x.label}</button>)}
   </nav>
  </div>
 </main>;
};