"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function StatBox({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="studio-subcard rounded-xl border p-3 text-center">
      <p className="studio-subtle text-[11px]">{label}</p>
      <p className={`mt-1 text-lg font-extrabold ${accent ? "text-emerald-500" : "studio-text"}`}>
        {value}
      </p>
    </div>
  );
}

const fmtINR = (n: number) =>
  Number.isFinite(n) ? `₹${Math.round(n).toLocaleString("en-IN")}` : "—";

const fmtNum = (n: number, d = 2) =>
  Number.isFinite(n) ? n.toLocaleString("en-IN", { maximumFractionDigits: d }) : "—";

export default function FinanceCalculators({
  subType = "emi",
  title,
}: {
  subType?: string;
  title: string;
}) {
  switch (subType) {
    case "basic":
      return <ScientificCalc title={title} />;
    case "percentage":
      return <PercentageCalc title={title} />;
    case "age_date":
      return <AgeDateCalc title={title} />;
    case "health":
      return <HealthCalc title={title} />;
    case "interest":
      return <InterestCalc title={title} />;
    case "sip":
      return <SipLumpsumCalc title={title} />;
    case "tax_gst":
      return <TaxGstCalc title={title} />;
    case "retirement":
      return <RetirementCalc title={title} />;
    case "fd_rd":
      return <FdRdCalc title={title} />;
    case "business_math":
      return <BusinessMathCalc title={title} />;
    case "forex":
      return <ForexCalc title={title} />;
    case "creator_earnings":
      return <CreatorEarningsCalc title={title} />;
    case "distance":
      return <DistanceCalc title={title} />;
    case "filesize":
      return <FileSizeCalc title={title} />;
    default:
      return <EmiCalc title={title} />;
  }
}

function ScientificCalc({ title }: { title: string }) {
  const [expr, setExpr] = useState("12 * 8 + 4");
  const [result, setResult] = useState("100");
  function evaluate() {
    try {
      const safe = expr
        .replace(/[^0-9+\-*/().^%\s]/g, "")
        .replace(/\^/g, "**");
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${safe})`)() as number;
      setResult(Number.isFinite(val) ? String(Number(val.toPrecision(10))) : "Error");
    } catch {
      setResult("Invalid expression");
    }
  }
  const keys = ["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "(", ")", "+", "^", "%"];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Calculator className="h-4 w-4 text-emerald-500" />{title}</CardTitle>
        <CardDescription>Supports +, -, *, /, ^ (power), %, and parentheses.</CardDescription>
      </CardHeader>
      <CardContent className="max-w-md space-y-3">
        <div className="studio-subcard rounded-xl border p-4 text-right">
          <p className="studio-muted truncate font-mono text-xs">{expr || "0"}</p>
          <p className="studio-text mt-1 font-mono text-2xl font-extrabold">{result}</p>
        </div>
        <Input value={expr} onChange={(e) => setExpr(e.target.value)} onKeyDown={(e) => e.key === "Enter" && evaluate()} className="font-mono" />
        <div className="grid grid-cols-5 gap-2">
          {keys.map((k) => (
            <button key={k} type="button" onClick={() => setExpr((v) => v + k)} className="studio-subcard studio-text h-10 rounded-lg border font-mono text-sm font-bold hover:border-emerald-500/50">
              {k}
            </button>
          ))}
          <button type="button" onClick={() => { setExpr(""); setResult("0"); }} className="rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs font-bold text-rose-500">AC</button>
          <button type="button" onClick={() => setResult(String(Math.sqrt(Number(result) || 0).toFixed(6)))} className="studio-subcard h-10 rounded-lg border text-xs font-bold">√x</button>
          <button type="button" onClick={() => setResult(String(Math.sin(((Number(result) || 0) * Math.PI) / 180).toFixed(6)))} className="studio-subcard h-10 rounded-lg border text-xs font-bold">sin</button>
          <button type="button" onClick={() => setResult(String(Math.cos(((Number(result) || 0) * Math.PI) / 180).toFixed(6)))} className="studio-subcard h-10 rounded-lg border text-xs font-bold">cos</button>
          <Button onClick={evaluate} className="col-span-2 bg-emerald-600 text-white hover:bg-emerald-500">=</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PercentageCalc({ title }: { title: string }) {
  const [a, setA] = useState("15");
  const [b, setB] = useState("2400");
  const p = Number(a) || 0;
  const total = Number(b) || 0;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><Label className="text-xs">Percent / Part (A)</Label><Input type="number" value={a} onChange={(e) => setA(e.target.value)} /></div>
          <div><Label className="text-xs">Total / Whole (B)</Label><Input type="number" value={b} onChange={(e) => setB(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatBox label={`${p}% of ${total}`} value={fmtNum((p / 100) * total)} accent />
          <StatBox label={`${p} is what % of ${total}`} value={`${fmtNum(total ? (p / total) * 100 : 0)}%`} />
          <StatBox label={`Increase ${total} by ${p}%`} value={fmtNum(total * (1 + p / 100))} />
        </div>
      </CardContent>
    </Card>
  );
}

function AgeDateCalc({ title }: { title: string }) {
  const [dob, setDob] = useState("1998-05-15");
  const [target, setTarget] = useState(() => new Date().toISOString().slice(0, 10));
  const d1 = new Date(dob);
  const d2 = new Date(target);
  const diffMs = d2.getTime() - d1.getTime();
  const days = Math.floor(diffMs / 86_400_000);
  let years = d2.getFullYear() - d1.getFullYear();
  let months = d2.getMonth() - d1.getMonth();
  let remDays = d2.getDate() - d1.getDate();
  if (remDays < 0) { months--; remDays += 30; }
  if (months < 0) { years--; months += 12; }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><Label className="text-xs">Start / Birth Date</Label><Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></div>
          <div><Label className="text-xs">End / Target Date</Label><Input type="date" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="Years / Months / Days" value={`${years}y ${months}m ${remDays}d`} accent />
          <StatBox label="Total Days" value={days.toLocaleString()} />
          <StatBox label="Total Weeks" value={Math.floor(days / 7).toLocaleString()} />
          <StatBox label="Total Hours" value={(days * 24).toLocaleString()} />
        </div>
      </CardContent>
    </Card>
  );
}

function HealthCalc({ title }: { title: string }) {
  const [weight, setWeight] = useState("70");
  const [height, setHeight] = useState("172");
  const [age, setAge] = useState("26");
  const [gender, setGender] = useState<"male" | "female">("male");
  const [activity, setActivity] = useState("1.55");
  const w = Number(weight) || 0;
  const h = Number(height) || 1;
  const bmi = w / ((h / 100) * (h / 100));
  const bmiCat = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Healthy" : bmi < 30 ? "Overweight" : "Obese";
  const bmr = 10 * w + 6.25 * h - 5 * (Number(age) || 0) + (gender === "male" ? 5 : -161);
  const tdee = bmr * (Number(activity) || 1.2);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div><Label className="text-xs">Weight (kg)</Label><Input type="number" value={weight} onChange={(e) => setWeight(e.target.value)} /></div>
          <div><Label className="text-xs">Height (cm)</Label><Input type="number" value={height} onChange={(e) => setHeight(e.target.value)} /></div>
          <div><Label className="text-xs">Age</Label><Input type="number" value={age} onChange={(e) => setAge(e.target.value)} /></div>
          <div>
            <Label className="text-xs">Gender</Label>
            <select value={gender} onChange={(e) => setGender(e.target.value as "male" | "female")} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div>
            <Label className="text-xs">Activity</Label>
            <select value={activity} onChange={(e) => setActivity(e.target.value)} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">
              <option value="1.2">Sedentary</option>
              <option value="1.375">Light</option>
              <option value="1.55">Moderate</option>
              <option value="1.725">Active</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label={`BMI (${bmiCat})`} value={fmtNum(bmi, 1)} accent />
          <StatBox label="BMR (kcal/day)" value={fmtNum(bmr, 0)} />
          <StatBox label="Maintenance Calories" value={fmtNum(tdee, 0)} />
          <StatBox label="Fat-loss Target" value={fmtNum(tdee - 450, 0)} />
        </div>
      </CardContent>
    </Card>
  );
}

function EmiCalc({ title }: { title: string }) {
  const [principal, setPrincipal] = useState("1000000");
  const [rate, setRate] = useState("8.5");
  const [years, setYears] = useState("10");
  const P = Number(principal) || 0;
  const r = (Number(rate) || 0) / 1200;
  const n = Math.max(1, (Number(years) || 1) * 12);
  const emi = r > 0 ? (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : P / n;
  const totalPay = emi * n;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div><Label className="text-xs">Loan Amount (₹)</Label><Input type="number" value={principal} onChange={(e) => setPrincipal(e.target.value)} /></div>
          <div><Label className="text-xs">Interest Rate (%/yr)</Label><Input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <div><Label className="text-xs">Tenure (Years)</Label><Input type="number" value={years} onChange={(e) => setYears(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatBox label="Monthly EMI" value={fmtINR(emi)} accent />
          <StatBox label="Total Interest" value={fmtINR(totalPay - P)} />
          <StatBox label="Total Payable" value={fmtINR(totalPay)} />
        </div>
      </CardContent>
    </Card>
  );
}

function InterestCalc({ title }: { title: string }) {
  const [p, setP] = useState("100000");
  const [r, setR] = useState("10");
  const [t, setT] = useState("5");
  const [freq, setFreq] = useState("1");
  const P = Number(p) || 0;
  const R = (Number(r) || 0) / 100;
  const T = Number(t) || 0;
  const N = Number(freq) || 1;
  const simple = P * R * T;
  const compTotal = P * Math.pow(1 + R / N, N * T);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">Principal (₹)</Label><Input type="number" value={p} onChange={(e) => setP(e.target.value)} /></div>
          <div><Label className="text-xs">Rate (%/yr)</Label><Input type="number" step="0.1" value={r} onChange={(e) => setR(e.target.value)} /></div>
          <div><Label className="text-xs">Time (Years)</Label><Input type="number" value={t} onChange={(e) => setT(e.target.value)} /></div>
          <div>
            <Label className="text-xs">Compounding</Label>
            <select value={freq} onChange={(e) => setFreq(e.target.value)} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">
              <option value="1">Yearly</option>
              <option value="4">Quarterly</option>
              <option value="12">Monthly</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatBox label="Compound Maturity" value={fmtINR(compTotal)} accent />
          <StatBox label="Compound Interest" value={fmtINR(compTotal - P)} />
          <StatBox label="Simple Interest" value={fmtINR(simple)} />
        </div>
      </CardContent>
    </Card>
  );
}

function SipLumpsumCalc({ title }: { title: string }) {
  const [monthly, setMonthly] = useState("10000");
  const [lump, setLump] = useState("100000");
  const [rate, setRate] = useState("12");
  const [years, setYears] = useState("15");
  const i = (Number(rate) || 0) / 1200;
  const n = (Number(years) || 1) * 12;
  const sipInvested = (Number(monthly) || 0) * n;
  const sipVal = i > 0 ? (Number(monthly) || 0) * (((Math.pow(1 + i, n) - 1) / i) * (1 + i)) : sipInvested;
  const lumpVal = (Number(lump) || 0) * Math.pow(1 + (Number(rate) || 0) / 100, Number(years) || 1);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">Monthly SIP (₹)</Label><Input type="number" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></div>
          <div><Label className="text-xs">Lumpsum (₹)</Label><Input type="number" value={lump} onChange={(e) => setLump(e.target.value)} /></div>
          <div><Label className="text-xs">Expected Return (%/yr)</Label><Input type="number" step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <div><Label className="text-xs">Horizon (Years)</Label><Input type="number" value={years} onChange={(e) => setYears(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="SIP Invested" value={fmtINR(sipInvested)} />
          <StatBox label="SIP Future Value" value={fmtINR(sipVal)} accent />
          <StatBox label="SIP Wealth Gain" value={fmtINR(sipVal - sipInvested)} />
          <StatBox label="Lumpsum Future Value" value={fmtINR(lumpVal)} />
        </div>
      </CardContent>
    </Card>
  );
}

function TaxGstCalc({ title }: { title: string }) {
  const [amount, setAmount] = useState("10000");
  const [gstRate, setGstRate] = useState("18");
  const [ctc, setCtc] = useState("1200000");
  const amt = Number(amount) || 0;
  const g = (Number(gstRate) || 0) / 100;
  const annual = Number(ctc) || 0;
  // Simple India New Regime FY25-26 approx (std deduction ₹75,000)
  const taxable = Math.max(0, annual - 75000);
  let tax = 0;
  if (taxable > 1200000) {
    if (taxable > 400000) tax += Math.min(taxable - 400000, 400000) * 0.05;
    if (taxable > 800000) tax += Math.min(taxable - 800000, 400000) * 0.1;
    if (taxable > 1200000) tax += Math.min(taxable - 1200000, 400000) * 0.15;
    if (taxable > 1600000) tax += Math.min(taxable - 1600000, 400000) * 0.2;
    if (taxable > 2000000) tax += Math.min(taxable - 2000000, 400000) * 0.25;
    if (taxable > 2400000) tax += (taxable - 2400000) * 0.3;
  }
  const taxWithCess = tax * 1.04;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Quick GST &amp; India New-Regime Income Tax / Take-Home estimator (verify with your CA).</CardDescription></CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">GST Base Amount (₹)</Label><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div><Label className="text-xs">GST Slab (%)</Label><select value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="studio-input h-10 w-full rounded-lg border px-2 text-xs">{[5, 12, 18, 28].map((s) => <option key={s} value={s}>{s}%</option>)}</select></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatBox label="GST Amount" value={fmtINR(amt * g)} />
            <StatBox label="Add GST Total" value={fmtINR(amt * (1 + g))} accent />
            <StatBox label="Remove GST Base" value={fmtINR(amt / (1 + g))} />
          </div>
        </div>
        <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <div className="max-w-xs"><Label className="text-xs">Annual CTC / Income (₹)</Label><Input type="number" value={ctc} onChange={(e) => setCtc(e.target.value)} /></div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatBox label="Est. Annual Tax (incl. 4% cess)" value={fmtINR(taxWithCess)} />
            <StatBox label="Est. Monthly In-Hand (approx)" value={fmtINR((annual - taxWithCess) / 12)} accent />
            <StatBox label="Effective Tax Rate" value={`${fmtNum(annual ? (taxWithCess / annual) * 100 : 0, 1)}%`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RetirementCalc({ title }: { title: string }) {
  const [basic, setBasic] = useState("50000");
  const [years, setYears] = useState("10");
  const [epfRate, setEpfRate] = useState("8.25");
  const b = Number(basic) || 0;
  const y = Number(years) || 1;
  const gratuity = (b * 15 * y) / 26;
  const monthlyContrib = b * 0.24; // 12% emp + 12% employer approx
  const i = (Number(epfRate) || 8.25) / 1200;
  const n = y * 12;
  const epfCorpus = monthlyContrib * (((Math.pow(1 + i, n) - 1) / i) * (1 + i));
  const epsMonthly = Math.min(15000, b) * (Math.min(35, y) / 70);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div><Label className="text-xs">Monthly Basic + DA (₹)</Label><Input type="number" value={basic} onChange={(e) => setBasic(e.target.value)} /></div>
          <div><Label className="text-xs">Service / Years</Label><Input type="number" value={years} onChange={(e) => setYears(e.target.value)} /></div>
          <div><Label className="text-xs">EPF Rate (%)</Label><Input type="number" step="0.05" value={epfRate} onChange={(e) => setEpfRate(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatBox label="Est. EPF Corpus" value={fmtINR(epfCorpus)} accent />
          <StatBox label="Gratuity (15/26 rule)" value={fmtINR(gratuity)} />
          <StatBox label="EPS Pension / month" value={fmtINR(epsMonthly)} />
        </div>
      </CardContent>
    </Card>
  );
}

function FdRdCalc({ title }: { title: string }) {
  const [amount, setAmount] = useState("100000");
  const [monthly, setMonthly] = useState("5000");
  const [rate, setRate] = useState("7.1");
  const [years, setYears] = useState("5");
  const R = (Number(rate) || 0) / 100;
  const T = Number(years) || 1;
  const fd = (Number(amount) || 0) * Math.pow(1 + R / 4, 4 * T);
  const n = T * 12;
  const rd = (Number(monthly) || 0) * n + ((Number(monthly) || 0) * n * (n + 1) * R) / 24;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">FD Principal (₹)</Label><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div><Label className="text-xs">RD Monthly (₹)</Label><Input type="number" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></div>
          <div><Label className="text-xs">Interest (%/yr)</Label><Input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <div><Label className="text-xs">Tenure (Years)</Label><Input type="number" value={years} onChange={(e) => setYears(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatBox label="FD Maturity (quarterly)" value={fmtINR(fd)} accent />
          <StatBox label="RD Maturity (est.)" value={fmtINR(rd)} />
        </div>
      </CardContent>
    </Card>
  );
}

function BusinessMathCalc({ title }: { title: string }) {
  const [cost, setCost] = useState("600");
  const [sell, setSell] = useState("1000");
  const [fixed, setFixed] = useState("50000");
  const [inflation, setInflation] = useState("6");
  const c = Number(cost) || 0;
  const s = Number(sell) || 0;
  const profit = s - c;
  const margin = s ? (profit / s) * 100 : 0;
  const beUnits = profit > 0 ? Math.ceil((Number(fixed) || 0) / profit) : 0;
  const inf10 = s * Math.pow(1 + (Number(inflation) || 0) / 100, 10);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">Cost Price (₹)</Label><Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
          <div><Label className="text-xs">Selling Price (₹)</Label><Input type="number" value={sell} onChange={(e) => setSell(e.target.value)} /></div>
          <div><Label className="text-xs">Fixed Costs (₹)</Label><Input type="number" value={fixed} onChange={(e) => setFixed(e.target.value)} /></div>
          <div><Label className="text-xs">Inflation (%/yr)</Label><Input type="number" value={inflation} onChange={(e) => setInflation(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="Profit / Unit" value={fmtINR(profit)} accent />
          <StatBox label="Profit Margin" value={`${fmtNum(margin, 1)}%`} />
          <StatBox label="Break-Even Units" value={beUnits.toLocaleString()} />
          <StatBox label="10yr Inflated Price" value={fmtINR(inf10)} />
        </div>
      </CardContent>
    </Card>
  );
}

function ForexCalc({ title }: { title: string }) {
  const rates: Record<string, number> = { INR: 84.5, USD: 1, EUR: 0.92, GBP: 0.79, AED: 3.67, JPY: 152, CAD: 1.39, AUD: 1.53 };
  const [amt, setAmt] = useState("100");
  const [from, setFrom] = useState("USD");
  const [to, setTo] = useState("INR");
  const res = ((Number(amt) || 0) / (rates[from] || 1)) * (rates[to] || 1);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Uses indicative reference rates — check live bank/forex rate before transactions.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Input type="number" value={amt} onChange={(e) => setAmt(e.target.value)} />
          <select value={from} onChange={(e) => setFrom(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">{Object.keys(rates).map((k) => <option key={k}>{k}</option>)}</select>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="studio-input h-10 rounded-lg border px-2 text-xs">{Object.keys(rates).map((k) => <option key={k}>{k}</option>)}</select>
        </div>
        <StatBox label="Converted Amount (Indicative)" value={`${fmtNum(res, 2)} ${to}`} accent />
      </CardContent>
    </Card>
  );
}

function CreatorEarningsCalc({ title }: { title: string }) {
  const [views, setViews] = useState("250000");
  const [rpmUsd, setRpmUsd] = useState("1.8");
  const [sponsors, setSponsors] = useState("2");
  const [sponsorRate, setSponsorRate] = useState("15000");
  const adUsd = ((Number(views) || 0) / 1000) * (Number(rpmUsd) || 0);
  const adInr = adUsd * 84.5;
  const sponsorInr = (Number(sponsors) || 0) * (Number(sponsorRate) || 0);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Estimate monthly YouTube AdSense + Sponsorship income.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">Monthly Views</Label><Input type="number" value={views} onChange={(e) => setViews(e.target.value)} /></div>
          <div><Label className="text-xs">Est. RPM (USD)</Label><Input type="number" step="0.1" value={rpmUsd} onChange={(e) => setRpmUsd(e.target.value)} /></div>
          <div><Label className="text-xs">Sponsors / Month</Label><Input type="number" value={sponsors} onChange={(e) => setSponsors(e.target.value)} /></div>
          <div><Label className="text-xs">Avg Deal (₹)</Label><Input type="number" value={sponsorRate} onChange={(e) => setSponsorRate(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatBox label="Ad Revenue (USD)" value={`$${fmtNum(adUsd, 0)}`} />
          <StatBox label="Ad Revenue (INR est.)" value={fmtINR(adInr)} />
          <StatBox label="Total Monthly (INR)" value={fmtINR(adInr + sponsorInr)} accent />
        </div>
      </CardContent>
    </Card>
  );
}

function DistanceCalc({ title }: { title: string }) {
  const [lat1, setLat1] = useState("28.6139");
  const [lon1, setLon1] = useState("77.2090");
  const [lat2, setLat2] = useState("19.0760");
  const [lon2, setLon2] = useState("72.8777");
  const R = 6371;
  const dLat = ((Number(lat2) - Number(lat1)) * Math.PI) / 180;
  const dLon = ((Number(lon2) - Number(lon1)) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((Number(lat1) * Math.PI) / 180) *
      Math.cos((Number(lat2) * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle><CardDescription>Great-circle Haversine distance between two coordinates (default: Delhi → Mumbai).</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div><Label className="text-xs">Lat 1</Label><Input value={lat1} onChange={(e) => setLat1(e.target.value)} /></div>
          <div><Label className="text-xs">Lon 1</Label><Input value={lon1} onChange={(e) => setLon1(e.target.value)} /></div>
          <div><Label className="text-xs">Lat 2</Label><Input value={lat2} onChange={(e) => setLat2(e.target.value)} /></div>
          <div><Label className="text-xs">Lon 2</Label><Input value={lon2} onChange={(e) => setLon2(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatBox label="Distance (km)" value={`${fmtNum(km, 1)} km`} accent />
          <StatBox label="Distance (miles)" value={`${fmtNum(km * 0.621371, 1)} mi`} />
        </div>
      </CardContent>
    </Card>
  );
}

function FileSizeCalc({ title }: { title: string }) {
  const [mbps, setMbps] = useState("4.5");
  const [mins, setMins] = useState("60");
  const mb = ((Number(mbps) || 0) * (Number(mins) || 0) * 60) / 8;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><Label className="text-xs">Bitrate (Mbps)</Label><Input type="number" step="0.5" value={mbps} onChange={(e) => setMbps(e.target.value)} /></div>
          <div><Label className="text-xs">Duration (Minutes)</Label><Input type="number" value={mins} onChange={(e) => setMins(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatBox label="Estimated Size (MB)" value={`${fmtNum(mb, 1)} MB`} accent />
          <StatBox label="Estimated Size (GB)" value={`${fmtNum(mb / 1024, 2)} GB`} />
        </div>
      </CardContent>
    </Card>
  );
}
