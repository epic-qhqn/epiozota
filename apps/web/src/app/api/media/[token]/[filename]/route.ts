import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/db/sqlite";
import {
  MEDIA_MIME_MAP,
  buildMediaEtag,
  nodeReadStreamToWeb,
  parseHttpByteRange,
} from "@/lib/media/rangeStream";

function resolveMediaFile(token: string, filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+$/.test(token) || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
    return null;
  }
  const filePath = path.join(getUploadsDir(), token, "media", filename);
  const resolvedRoot = path.resolve(getUploadsDir());
  const resolvedFile = path.resolve(filePath);
  if (!resolvedFile.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return resolvedFile;
}

function handleMediaRequest(
  req: Request,
  token: string,
  filename: string,
  isHead: boolean
): NextResponse {
  if (!/^[a-zA-Z0-9_-]+$/.test(token) || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
    return new NextResponse("Invalid path", { status: 400 });
  }
  const resolvedFile = resolveMediaFile(token, filename);
  if (!resolvedFile || !fs.existsSync(resolvedFile)) {
    return new NextResponse("Not found", { status: 404 });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolvedFile);
    if (!stat.isFile()) return new NextResponse("Not found", { status: 404 });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const ext = path.extname(filename).toLowerCase();
  const etag = buildMediaEtag(stat.size, stat.mtimeMs);
  const cacheControl = "public, max-age=31536000, immutable";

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
    "Content-Type": MEDIA_MIME_MAP[ext] || "application/octet-stream",
    "Cache-Control": cacheControl,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
  };
  if (ext === ".svg") {
    baseHeaders["Content-Security-Policy"] = "sandbox";
  }
  if (ext === ".pdf") {
    baseHeaders["Content-Disposition"] = `inline; filename="${filename}"`;
  }

  const rangeHeader = req.headers.get("range");
  const parsedRange = parseHttpByteRange(rangeHeader, stat.size);
  if (parsedRange) {
    if (parsedRange.invalid) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes */${stat.size}`,
        },
      });
    }
    const headers: Record<string, string> = {
      ...baseHeaders,
      "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${stat.size}`,
      "Content-Length": String(parsedRange.chunkSize),
    };
    if (isHead) {
      return new NextResponse(null, { status: 206, headers });
    }
    const stream = fs.createReadStream(resolvedFile, {
      start: parsedRange.start,
      end: parsedRange.end,
    });
    return new NextResponse(nodeReadStreamToWeb(stream), { status: 206, headers });
  }

  const headers: Record<string, string> = {
    ...baseHeaders,
    "Content-Length": String(stat.size),
  };
  if (isHead) {
    return new NextResponse(null, { status: 200, headers });
  }
  const stream = fs.createReadStream(resolvedFile);
  return new NextResponse(nodeReadStreamToWeb(stream), { status: 200, headers });
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  return handleMediaRequest(req, token, filename, false);
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ token: string; filename: string }> }
) {
  const { token, filename } = await context.params;
  return handleMediaRequest(req, token, filename, true);
}
