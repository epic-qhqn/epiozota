import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db/sqlite";
import {
  buildMediaEtag,
  nodeReadStreamToWeb,
  parseHttpByteRange,
} from "@/lib/media/rangeStream";

const MIME_MAP: Record<string, { mime: string; inline: boolean }> = {
  ".png": { mime: "image/png", inline: true },
  ".jpg": { mime: "image/jpeg", inline: true },
  ".jpeg": { mime: "image/jpeg", inline: true },
  ".webp": { mime: "image/webp", inline: true },
  ".gif": { mime: "image/gif", inline: true },
  ".pdf": { mime: "application/pdf", inline: true },
  ".mp3": { mime: "audio/mpeg", inline: true },
  ".wav": { mime: "audio/wav", inline: true },
  ".m4a": { mime: "audio/mp4", inline: true },
  ".ogg": { mime: "audio/ogg", inline: true },
  ".mp4": { mime: "video/mp4", inline: true },
  ".txt": { mime: "text/plain; charset=utf-8", inline: true },
  ".doc": { mime: "application/msword", inline: false },
  ".docx": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    inline: false,
  },
  ".xls": { mime: "application/vnd.ms-excel", inline: false },
  ".xlsx": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    inline: false,
  },
};

function handleAssignmentFile(
  req: Request,
  token: string,
  filename: string,
  isHead: boolean
): NextResponse {
  const decodedName = decodeURIComponent(filename);

  if (!/^[a-f0-9-]{8,64}$/i.test(token)) {
    return NextResponse.json({ error: "Token không hợp lệ." }, { status: 400 });
  }
  if (
    !decodedName ||
    decodedName !== path.basename(decodedName) ||
    decodedName.includes("..") ||
    decodedName.includes("/") ||
    decodedName.includes("\\")
  ) {
    return NextResponse.json({ error: "Tên tệp không hợp lệ." }, { status: 400 });
  }

  const assignmentsRoot = path.resolve(getUploadsDir(), "assignments");
  const resolvedFile = path.resolve(assignmentsRoot, token, decodedName);
  if (!resolvedFile.startsWith(assignmentsRoot + path.sep) || !fs.existsSync(resolvedFile)) {
    return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolvedFile);
    if (!stat.isFile()) {
      return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
    }
  } catch {
    return NextResponse.json({ error: "Không tìm thấy tệp." }, { status: 404 });
  }

  const ext = path.extname(decodedName).toLowerCase();
  const info = MIME_MAP[ext] || { mime: "application/octet-stream", inline: false };
  const etag = buildMediaEtag(stat.size, stat.mtimeMs);
  const cacheControl = "public, max-age=3600";

  const ifNoneMatch = req.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch.split(",").map((s) => s.trim()).includes(etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": cacheControl,
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const baseHeaders: Record<string, string> = {
    "Content-Type": info.mime,
    "Content-Disposition": `${info.inline ? "inline" : "attachment"}; filename="${decodedName.replace(/"/g, "")}"`,
    "Cache-Control": cacheControl,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  };

  const parsedRange = parseHttpByteRange(req.headers.get("range"), stat.size);
  if (parsedRange) {
    if (parsedRange.invalid) {
      return new NextResponse(null, {
        status: 416,
        headers: { ...baseHeaders, "Content-Range": `bytes */${stat.size}` },
      });
    }
    const headers = {
      ...baseHeaders,
      "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${stat.size}`,
      "Content-Length": String(parsedRange.chunkSize),
    };
    if (isHead) return new NextResponse(null, { status: 206, headers });
    const stream = fs.createReadStream(resolvedFile, {
      start: parsedRange.start,
      end: parsedRange.end,
    });
    return new NextResponse(nodeReadStreamToWeb(stream), { status: 206, headers });
  }

  const headers = { ...baseHeaders, "Content-Length": String(stat.size) };
  if (isHead) return new NextResponse(null, { status: 200, headers });
  const stream = fs.createReadStream(resolvedFile);
  return new NextResponse(nodeReadStreamToWeb(stream), { status: 200, headers });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  return handleAssignmentFile(req, token, filename, false);
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  return handleAssignmentFile(req, token, filename, true);
}
