import net from "node:net";

function encodeZmtpFrame(data: Buffer | string, more = false): Buffer {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
  if (buf.length < 256) {
    return Buffer.concat([Buffer.from([more ? 0x01 : 0x00, buf.length]), buf]);
  }
  const hdr = Buffer.alloc(9);
  hdr[0] = more ? 0x03 : 0x02;
  hdr.writeBigUInt64BE(BigInt(buf.length), 1);
  return Buffer.concat([hdr, buf]);
}

function encodeZmtpCommand(name: string, props: Record<string, string>): Buffer {
  const nameBuf = Buffer.from(name, "utf8");
  const parts: Buffer[] = [Buffer.from([nameBuf.length]), nameBuf];
  for (const [k, v] of Object.entries(props)) {
    const kb = Buffer.from(k, "utf8");
    const vb = Buffer.from(v, "utf8");
    const vh = Buffer.alloc(4);
    vh.writeUInt32BE(vb.length, 0);
    parts.push(Buffer.from([kb.length]), kb, vh, vb);
  }
  const body = Buffer.concat(parts);
  if (body.length < 256) {
    return Buffer.concat([Buffer.from([0x04, body.length]), body]);
  }
  const hdr = Buffer.alloc(9);
  hdr[0] = 0x06;
  hdr.writeBigUInt64BE(BigInt(body.length), 1);
  return Buffer.concat([hdr, body]);
}

export async function allocateLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close(() => reject(new Error("Could not allocate local control port")));
        return;
      }
      const { port } = addr;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

export function sendZmqCommand(port: number, commandText: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: "127.0.0.1", port });
    const greeting = Buffer.alloc(64);
    Buffer.from([0xff, 0, 0, 0, 0, 0, 0, 0, 1, 0x7f, 3, 0]).copy(greeting, 0);
    Buffer.from("NULL", "ascii").copy(greeting, 12);

    let recv = Buffer.alloc(0);
    let stage: "greeting" | "ready" | "reply" = "greeting";
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error(`Timed out sending live command (${commandText})`));
    }, 4000);

    sock.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    sock.on("connect", () => {
      sock.write(greeting);
    });

    sock.on("data", (chunk: Buffer) => {
      recv = Buffer.concat([recv, chunk]);

      if (stage === "greeting" && recv.length >= 64) {
        recv = recv.subarray(64);
        stage = "ready";
        sock.write(encodeZmtpCommand("READY", { "Socket-Type": "REQ" }));
      }

      if (stage === "ready") {
        while (recv.length >= 2) {
          const flags = recv[0];
          const isLong = (flags & 0x02) !== 0;
          const hdrLen = isLong ? 9 : 2;
          if (recv.length < hdrLen) break;
          const len = isLong ? Number(recv.readBigUInt64BE(1)) : recv[1];
          if (recv.length < hdrLen + len) break;
          const payload = recv.subarray(hdrLen, hdrLen + len);
          recv = recv.subarray(hdrLen + len);
          if ((flags & 0x04) !== 0 && payload.toString("utf8").includes("READY")) {
            stage = "reply";
            sock.write(
              Buffer.concat([
                encodeZmtpFrame(Buffer.alloc(0), true),
                encodeZmtpFrame(commandText, false),
              ])
            );
            break;
          }
        }
      }

      if (stage === "reply") {
        const frames: Array<{ more: boolean; text: string }> = [];
        while (recv.length >= 2) {
          const flags = recv[0];
          const isLong = (flags & 0x02) !== 0;
          const hdrLen = isLong ? 9 : 2;
          if (recv.length < hdrLen) break;
          const len = isLong ? Number(recv.readBigUInt64BE(1)) : recv[1];
          if (recv.length < hdrLen + len) break;
          const payload = recv.subarray(hdrLen, hdrLen + len);
          recv = recv.subarray(hdrLen + len);
          frames.push({ more: (flags & 0x01) !== 0, text: payload.toString("utf8") });
          if ((flags & 0x01) === 0) {
            clearTimeout(timer);
            sock.end();
            resolve(frames.map((f) => f.text).filter(Boolean).join(" ").trim());
            return;
          }
        }
      }
    });
  });
}
