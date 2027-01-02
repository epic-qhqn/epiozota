import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type EpioCalcModelId = "580vnx" | "570vn";

function hasRequiredFiles(dirPath: string): boolean {
  const hasCore = fs.existsSync(path.join(dirPath, "core.dat"));
  const hasKeylog = fs.existsSync(path.join(dirPath, "keylog.json"));
  const hasFace =
    fs.existsSync(path.join(dirPath, "face.svg")) ||
    fs.existsSync(path.join(dirPath, "face.png"));
  return hasCore && hasKeylog && hasFace;
}

function resolveDataRoot(): string {
  const candidates = [
    path.join(process.cwd(), "public", "calc-emu", "data"),
    path.join(process.cwd(), "apps", "web", "public", "calc-emu", "data"),
    path.resolve(process.cwd(), "..", "apps", "web", "public", "calc-emu", "data"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

export async function GET() {
  const dataRoot = resolveDataRoot();
  const availableIds: string[] = [];

  try {
    if (fs.existsSync(dataRoot)) {
      const entries = fs.readdirSync(dataRoot, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const full = path.join(dataRoot, entry.name);
        if (hasRequiredFiles(full)) {
          availableIds.push(entry.name);
        }
      }
    }
  } catch {
    // Return empty list if filesystem cannot be read
  }

  const map: Record<EpioCalcModelId, string | null> = {
    "580vnx": null,
    "570vn": null,
  };

  for (const id of availableIds) {
    if (id.startsWith("CY")) {
      const verNum = Number(id.slice(2, 5));
      if (Number.isFinite(verNum) && verNum >= 840) {
        if (!map["570vn"]) map["570vn"] = id;
      } else {
        if (!map["580vnx"]) map["580vnx"] = id;
      }
    } else if (id.startsWith("LY") || id.startsWith("GY") || id.startsWith("ES")) {
      if (!map["570vn"]) map["570vn"] = id;
    }
  }

  return NextResponse.json(
    {
      available: availableIds,
      models: map,
      locked: ["880plus"],
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
