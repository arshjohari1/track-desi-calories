import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "../..");
const require = createRequire(import.meta.url);

// Use real application modules against isolated clients without starting Next.
export function sourceLoader(overrides) {
  const modules = new Map();
  function load(filename) {
    let absolute = path.resolve(root, filename);
    if (!existsSync(absolute)) {
      absolute += existsSync(`${absolute}.ts`) ? ".ts" : ".tsx";
    }
    if (modules.has(absolute)) return modules.get(absolute).exports;
    const module = { exports: {} };
    modules.set(absolute, module);
    const source = ts.transpileModule(readFileSync(absolute, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    vm.runInNewContext(
      source,
      {
        module,
        exports: module.exports,
        console,
        URL,
        Request,
        Response,
        FormData,
        Buffer,
        AbortSignal,
        setTimeout,
        clearTimeout,
        require(id) {
          if (Object.hasOwn(overrides, id)) return overrides[id];
          if (id === "server-only") return {};
          if (id.startsWith("~/")) return load(path.join("src", id.slice(2)));
          if (id.startsWith("."))
            return load(path.resolve(path.dirname(absolute), id));
          return require(id);
        },
      },
      { filename: absolute },
    );
    return module.exports;
  }
  return load;
}
