import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && !path.extname(specifier)) {
    const parentPath = context.parentURL ? fileURLToPath(context.parentURL) : process.cwd();
    const baseDir = path.dirname(parentPath);
    const tsPath = path.resolve(baseDir, `${specifier}.ts`);
    if (fs.existsSync(tsPath)) {
      return { url: pathToFileURL(tsPath).href, shortCircuit: true };
    }
    const indexTsPath = path.resolve(baseDir, specifier, "index.ts");
    if (fs.existsSync(indexTsPath)) {
      return { url: pathToFileURL(indexTsPath).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}
