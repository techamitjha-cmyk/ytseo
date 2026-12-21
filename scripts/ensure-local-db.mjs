// Starts the isolated local PostgreSQL cluster (.pgdata, port 5433) if it is not
// already running. Runs automatically before `npm run dev` in web/ and worker/.
// The cluster is not a Windows service, so it stops on every reboot/shutdown.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, ".pgdata");
const logFile = join(root, "postgres.log");
const pgCtl = process.env.PG_CTL || "C:\\Program Files\\PostgreSQL\\18\\bin\\pg_ctl.exe";

if (process.platform !== "win32" || !existsSync(dataDir)) process.exit(0);

if (!existsSync(pgCtl)) {
  console.warn(`[local-db] pg_ctl not found at ${pgCtl} (set PG_CTL to override). Skipping auto-start.`);
  process.exit(0);
}

const pgIsReady = join(dirname(pgCtl), "pg_isready.exe");
// Accepting connections, not just "process exists".
const isRunning = () =>
  spawnSync(pgIsReady, ["-q", "-h", "localhost", "-p", "5433"], { stdio: "ignore" }).status === 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (isRunning()) {
  console.log("[local-db] PostgreSQL on port 5433 is already running.");
  process.exit(0);
}

console.log("[local-db] Starting PostgreSQL on port 5433...");

// Launch through WMI (Win32_Process.Create) instead of as a child of this terminal.
// A postgres started from a terminal stays attached to its console, so Ctrl+C or
// closing that terminal kills the server (exit 0xC000013A) and every connection with it.
// A WMI-created process has no console or parent job in common with the terminal.
const cmdLine = `"${pgCtl}" -D "${dataDir}" -l "${logFile}" start`;
// ShowWindow = 0 (SW_HIDE): otherwise the server's console pops up as a window, and
// closing that window kills PostgreSQL.
const ps = [
  `$si = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }`,
  `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${cmdLine.replace(/'/g, "''")}'; ProcessStartupInformation = $si }`,
  `exit $r.ReturnValue`,
].join("; ");
const launch = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], { stdio: "inherit" });
if (launch.status !== 0) console.warn(`[local-db] WMI launch returned ${launch.status}; waiting anyway.`);

// web/ and worker/ may start it at the same moment; the loser's pg_ctl fails harmlessly
// and both just wait for the server to answer.
for (let i = 0; i < 60; i++) {
  if (isRunning()) {
    console.log("[local-db] PostgreSQL is ready.");
    process.exit(0);
  }
  await sleep(1000);
}
console.error(`[local-db] Could not start PostgreSQL. See ${logFile}`);
process.exit(1);
