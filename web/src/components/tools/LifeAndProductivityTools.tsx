"use client";

import { useEffect, useState } from "react";
import { Check, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LifeAndProductivityTools({
  subType = "todo",
  title,
}: {
  subType?: string;
  title: string;
}) {
  switch (subType) {
    case "invoice":
      return <InvoiceGenerator title={title} />;
    case "barcode":
      return <BarcodeGenerator title={title} />;
    case "calendar":
      return <CalendarTool title={title} />;
    case "timer":
      return <TimerStopwatchTool title={title} />;
    case "pomodoro":
      return <PomodoroTool title={title} />;
    case "world_clock":
      return <WorldClockTool title={title} />;
    case "habits":
      return <HabitTrackerTool title={title} />;
    case "random":
      return <RandomDecisionTool title={title} />;
    case "csv_chart":
      return <CsvChartTool title={title} />;
    default:
      return <TodoTool title={title} />;
  }
}

function InvoiceGenerator({ title }: { title: string }) {
  const [company, setCompany] = useState("YT Stream Studio");
  const [client, setClient] = useState("Client Name");
  const [invNo, setInvNo] = useState("INV-2026-001");
  const [gstPct, setGstPct] = useState("18");
  const [items, setItems] = useState([
    { desc: "YouTube Channel SEO Audit", qty: 1, rate: 5000 },
    { desc: "Shorts Editing Pack (5 Videos)", qty: 1, rate: 3500 },
  ]);
  const subtotal = items.reduce((s, it) => s + it.qty * it.rate, 0);
  const gst = (subtotal * (Number(gstPct) || 0)) / 100;
  const total = subtotal + gst;

  function printDoc() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>${invNo}</title><style>
      body{font-family:Segoe UI,sans-serif;max-width:760px;margin:32px auto;color:#111}
      table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #cbd5e1;padding:10px;text-align:left}
      th{background:#f1f5f9}.r{text-align:right}.tot{font-size:18px;font-weight:700}
    </style></head><body>
      <h1>${title}</h1>
      <p><strong>From:</strong> ${company}<br/><strong>To:</strong> ${client}<br/><strong>Doc #:</strong> ${invNo} | <strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
      <table><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Rate (₹)</th><th class="r">Amount (₹)</th></tr></thead><tbody>
      ${items.map((it) => `<tr><td>${it.desc}</td><td class="r">${it.qty}</td><td class="r">${it.rate}</td><td class="r">${it.qty * it.rate}</td></tr>`).join("")}
      </tbody></table>
      <p class="r">Subtotal: ₹${subtotal.toLocaleString("en-IN")}<br/>Tax (${gstPct}%): ₹${gst.toLocaleString("en-IN")}</p>
      <p class="r tot">Total: ₹${total.toLocaleString("en-IN")}</p>
    </body></html>`);
    w.document.close();
    w.print();
  }

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Create clean invoices, quotations, receipts &amp; print directly to PDF.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Your Business" />
          <Input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Client Name" />
          <Input value={invNo} onChange={(e) => setInvNo(e.target.value)} placeholder="Doc Number" />
          <Input type="number" value={gstPct} onChange={(e) => setGstPct(e.target.value)} placeholder="Tax %" />
        </div>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <Input className="col-span-6 text-xs" value={it.desc} onChange={(e) => setItems(items.map((x, idx) => idx === i ? { ...x, desc: e.target.value } : x))} />
              <Input className="col-span-2 text-xs" type="number" value={it.qty} onChange={(e) => setItems(items.map((x, idx) => idx === i ? { ...x, qty: Number(e.target.value) } : x))} />
              <Input className="col-span-3 text-xs" type="number" value={it.rate} onChange={(e) => setItems(items.map((x, idx) => idx === i ? { ...x, rate: Number(e.target.value) } : x))} />
              <Button size="icon" variant="ghost" className="col-span-1 text-rose-500" onClick={() => setItems(items.filter((_, idx) => idx !== i))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => setItems([...items, { desc: "New Item", qty: 1, rate: 1000 }])}>+ Add Line Item</Button>
        </div>
        <div className="studio-subcard flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <div>Subtotal: <strong>₹{subtotal.toLocaleString("en-IN")}</strong> · Tax: <strong>₹{gst.toLocaleString("en-IN")}</strong> · Total: <strong className="text-emerald-500">₹{total.toLocaleString("en-IN")}</strong></div>
          <Button onClick={printDoc} className="bg-red-600 text-white hover:bg-red-500"><Printer className="h-4 w-4" />Print / Save PDF</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function BarcodeGenerator({ title }: { title: string }) {
  const [val, setVal] = useState("YTSTREAM-2026");
  const clean = val.toUpperCase().replace(/[^0-9A-Z\-.\s$/+%]/g, "");
  // Deterministic crisp visual SVG barcode bars from char codes
  const bars: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i);
    for (let b = 0; b < 6; b++) {
      bars.push(((code >> b) & 1) === 1 ? 3 : 1.5);
    }
    bars.push(1);
  }
  let x = 16;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Instant SVG barcode strip preview for labels &amp; demos.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <Input value={val} onChange={(e) => setVal(e.target.value)} placeholder="Enter code..." />
        <div className="overflow-auto rounded-xl border bg-white p-5 text-center">
          <svg width={Math.max(240, bars.reduce((s, w) => s + w + 2, 32))} height={90}>
            {bars.map((w, i) => {
              const cur = x;
              x += w + 2;
              return i % 2 === 0 ? <rect key={i} x={cur} y={8} width={w} height={60} fill="#111" /> : null;
            })}
            <text x="50%" y="84" textAnchor="middle" fontSize="12" fill="#111" fontFamily="monospace">{clean}</text>
          </svg>
        </div>
      </CardContent>
    </Card>
  );
}

function CalendarTool({ title }: { title: string }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = new Date(year, month, 1).toLocaleString("en-US", { month: "long" });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2">
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="studio-input h-9 rounded-lg border px-2 text-xs">
            {Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{new Date(2026, m, 1).toLocaleString("en-US", { month: "long" })}</option>)}
          </select>
          <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 w-28 text-xs" />
        </div>
        <h4 className="studio-text text-sm font-bold">{monthName} {year}</h4>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="studio-subtle py-1 font-bold">{d}</div>)}
          {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => (
            <div key={i} className={`studio-subcard rounded-lg border py-2 font-medium ${i + 1 === now.getDate() && month === now.getMonth() && year === now.getFullYear() ? "border-red-500 bg-red-500/15 text-red-500 font-bold" : ""}`}>{i + 1}</div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TimerStopwatchTool({ title }: { title: string }) {
  const [sec, setSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSec((s) => {
        if (down) {
          if (s <= 1) { setRunning(false); return 0; }
          return s - 1;
        }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, down]);
  const fmt = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-center">
        <div className="studio-subcard rounded-2xl border p-8 font-mono text-4xl font-extrabold">{fmt(sec)}</div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => setRunning((r) => !r)} className="bg-emerald-600 text-white">{running ? "Pause" : "Start"}</Button>
          <Button variant="outline" onClick={() => { setRunning(false); setSec(0); }}>Reset</Button>
          <Button variant="outline" onClick={() => { setDown(true); setSec(60); setRunning(false); }}>1m Countdown</Button>
          <Button variant="outline" onClick={() => { setDown(true); setSec(300); setRunning(false); }}>5m Countdown</Button>
          <Button variant="outline" onClick={() => { setDown(false); setRunning(false); }}>Stopwatch</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PomodoroTool({ title }: { title: string }) {
  const [sec, setSec] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSec((s) => (s <= 1 ? (setRunning(false), 0) : s - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>25 min deep focus · 5 min short break.</CardDescription></CardHeader>
      <CardContent className="space-y-4 text-center">
        <div className="studio-subcard rounded-2xl border p-8 font-mono text-5xl font-extrabold text-red-500">
          {String(Math.floor(sec / 60)).padStart(2, "0")}:{String(sec % 60).padStart(2, "0")}
        </div>
        <div className="flex justify-center gap-2">
          <Button onClick={() => setRunning((r) => !r)} className="bg-red-600 text-white">{running ? "Pause" : "Start Focus"}</Button>
          <Button variant="outline" onClick={() => { setRunning(false); setSec(25 * 60); }}>25m Focus</Button>
          <Button variant="outline" onClick={() => { setRunning(false); setSec(5 * 60); }}>5m Break</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function WorldClockTool({ title }: { title: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);
  const zones = [
    { city: "India (IST)", tz: "Asia/Kolkata" },
    { city: "Dubai (GST)", tz: "Asia/Dubai" },
    { city: "London (GMT/BST)", tz: "Europe/London" },
    { city: "New York (ET)", tz: "America/New_York" },
    { city: "Los Angeles (PT)", tz: "America/Los_Angeles" },
    { city: "Tokyo (JST)", tz: "Asia/Tokyo" },
  ];
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {zones.map((z) => (
          <div key={z.tz} className="studio-subcard rounded-xl border p-4">
            <p className="studio-subtle text-xs font-semibold">{z.city}</p>
            <p className="studio-text mt-1 font-mono text-xl font-extrabold">
              {now.toLocaleTimeString("en-US", { timeZone: z.tz, hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </p>
            <p className="studio-muted text-[11px]">{now.toLocaleDateString("en-US", { timeZone: z.tz, weekday: "short", month: "short", day: "numeric" })}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function HabitTrackerTool({ title }: { title: string }) {
  const [habits, setHabits] = useState<Array<{ id: string; name: string; done: boolean }>>([]);
  const [inp, setInp] = useState("");
  useEffect(() => { try { setHabits(JSON.parse(localStorage.getItem("yt_habits_v1") || "[]")); } catch { /* ignore */ } }, []);
  const save = (n: typeof habits) => { setHabits(n); localStorage.setItem("yt_habits_v1", JSON.stringify(n)); };
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Stored locally in your browser.</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-2"><Input value={inp} onChange={(e) => setInp(e.target.value)} placeholder="Add daily habit..." /><Button onClick={() => { if (!inp.trim()) return; save([...habits, { id: String(Date.now()), name: inp.trim(), done: false }]); setInp(""); }}>Add</Button></div>
        <div className="space-y-2">{habits.map((h) => (
          <div key={h.id} className="studio-subcard flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
            <button type="button" onClick={() => save(habits.map((x) => x.id === h.id ? { ...x, done: !x.done } : x))} className="flex items-center gap-2">
              <Check className={`h-4 w-4 ${h.done ? "text-emerald-500" : "opacity-25"}`} />
              <span className={h.done ? "line-through opacity-60" : ""}>{h.name}</span>
            </button>
            <Button size="icon" variant="ghost" className="text-rose-500" onClick={() => save(habits.filter((x) => x.id !== h.id))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}</div>
      </CardContent>
    </Card>
  );
}

function TodoTool({ title }: { title: string }) {
  return <HabitTrackerTool title={title} />;
}

function RandomDecisionTool({ title }: { title: string }) {
  const [options, setOptions] = useState("Record YouTube Short\nEdit Long Video\nWrite Script\nResearch Keywords");
  const [picked, setPicked] = useState("");
  const [num, setNum] = useState<number | null>(null);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <textarea rows={4} value={options} onChange={(e) => setOptions(e.target.value)} className="studio-input w-full rounded-xl border p-3 text-xs" placeholder="1 item/name per line" />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => {
            const list = options.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
            if (list.length) setPicked(list[Math.floor(Math.random() * list.length)]);
          }} className="bg-emerald-600 text-white">Pick Random Item</Button>
          <Button variant="outline" onClick={() => setNum(Math.floor(Math.random() * 100) + 1)}>Random Number (1–100)</Button>
        </div>
        {(picked || num !== null) && (
          <div className="studio-subcard rounded-xl border p-4 text-center">
            {picked && <p className="text-lg font-extrabold text-emerald-500">{picked}</p>}
            {num !== null && <p className="studio-muted mt-1 text-xs">Number: <strong>{num}</strong></p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CsvChartTool({ title }: { title: string }) {
  const [csv, setCsv] = useState("Month,Views\nJan,12000\nFeb,19500\nMar,28400\nApr,42000\nMay,51200");
  const rows = csv.trim().split(/\r?\n/).slice(1).map((r) => {
    const [label, val] = r.split(",");
    return { label: (label || "").trim(), val: Number(val) || 0 };
  }).filter((r) => r.label);
  const max = Math.max(1, ...rows.map((r) => r.val));
  const sum = rows.reduce((s, r) => s + r.val, 0);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Paste 2-column CSV (Label,Value) to analyze &amp; visualize immediately.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <textarea rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} className="studio-input w-full rounded-xl border p-3 font-mono text-xs" />
        <p className="studio-muted text-xs">Rows: <strong>{rows.length}</strong> · Sum: <strong>{sum.toLocaleString()}</strong> · Avg: <strong>{rows.length ? Math.round(sum / rows.length).toLocaleString() : 0}</strong> · Max: <strong>{max.toLocaleString()}</strong></p>
        <div className="studio-subcard space-y-2 rounded-xl border p-4">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-3 text-xs">
              <span className="w-20 truncate font-medium">{r.label}</span>
              <div className="h-5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div className="h-full rounded-full bg-gradient-to-r from-red-600 to-orange-500" style={{ width: `${(r.val / max) * 100}%` }} />
              </div>
              <span className="w-16 text-right font-mono font-bold">{r.val.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
