import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type EpioCalcModelId = "580vnx" | "799vn" | "880plus" | "570vn";

function hasRequiredFiles(dirPath: string): boolean {
  const hasCore = fs.existsSync(path.join(dirPath, "core.dat"));
  const hasKeylog = fs.existsSync(path.join(dirPath, "keylog.json"));
  const hasFace =
    fs.existsSync(path.join(dirPath, "face.svg")) ||
    fs.existsSync(path.join(dirPath, "face.png"));
  return hasCore && hasKeylog && hasFace;
}

export async function GET() {
  const dataRoot = path.join(process.cwd(), "public", "calc-emu", "data");
  const facesRoot = path.join(process.cwd(), "public", "calc-faces");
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
    "799vn": null,
    "880plus": null,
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
    } else if (id.startsWith("EY")) {
      if (!map["880plus"]) map["880plus"] = id;
    } else if (id.startsWith("LY") || id.startsWith("GY") || id.startsWith("ES")) {
      if (!map["570vn"]) map["570vn"] = id;
    }
  }

  const has880Face = fs.existsSync(path.join(facesRoot, "880btg-plus.png"));
  const has799Face = fs.existsSync(path.join(facesRoot, "flexio-799vn.png"));

  const faceplates: Record<EpioCalcModelId, "880" | "799" | null> = {
    "580vnx": null,
    "799vn": has799Face ? "799" : null,
    "880plus": has880Face ? "880" : null,
    "570vn": null,
  };

  return NextResponse.json({
    available: availableIds,
    models: map,
    faceplates,
  });
}
