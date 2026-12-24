import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as grammar from "../src/data/grammarPoints";
import * as placement from "../src/lib/placement";
import * as practice from "../src/lib/practice";
import * as progression from "../src/lib/progression";

const { outputText } = ts.transpileModule(
  readFileSync("src/app/page.tsx", "utf8"),
  {
    fileName: "page.tsx",
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
);

type Props = {
  className?: string;
  role?: string;
  children?: unknown;
  "aria-checked"?: boolean;
  onClick?: () => void;
  onSave?: (
    result: placement.PlacementResult,
    answers: placement.PlacementAnswerRecord[],
  ) => Promise<void>;
};

// Run Home's own effects and event handlers in isolation. Record the JSX props
// on each render without mounting child components or requiring a browser.
export function mountPracticePage(storage: Map<string, string>) {
  let respond!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => (respond = resolve));
  const requests: string[] = [];
  const state: unknown[] = [];
  let cursor = 0;
  let mounted = false;
  const effects: (() => void)[] = [];
  const elements: Props[] = [];
  function jsx(_type: unknown, props: Props) {
    elements.push(props);
  }
  function stateSlot(initial: unknown) {
    const slot = cursor++;
    if (!mounted) {
      state[slot] = typeof initial === "function" ? initial() : initial;
    }
    return [
      state[slot],
      (value: unknown) => {
        state[slot] = value;
      },
    ];
  }
  const modules: Record<string, unknown> = {
    react: {
      useState: stateSlot,
      useRef: (current: unknown) => stateSlot({ current })[0],
      useEffect: (effect: () => void) => {
        if (!mounted) effects.push(effect);
      },
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@/data/grammarPoints": grammar,
    "@/lib/placement": placement,
    "@/lib/practice": practice,
    "@/lib/progression": progression,
  };
  const page = {} as { default: () => void };
  runInNewContext(outputText, {
    exports: page,
    require: (id: string) => modules[id] ?? {},
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    window: { addEventListener() {}, matchMedia: () => ({ matches: false }) },
    AbortSignal,
    fetch: (url: string) => {
      requests.push(url);
      return pending;
    },
  });
  function render() {
    cursor = 0;
    elements.length = 0;
    page.default();
  }
  render();
  mounted = true;
  effects.forEach((effect) => effect());
  assert.deepEqual(requests, ["/api/user-stats"]);
  return {
    element(className: string) {
      render();
      const element = elements.find((props) => props.className === className);
      assert.ok(element, className);
      return element;
    },
    async startPracticing(
      result: placement.PlacementResult,
      answers: placement.PlacementAnswerRecord[],
    ) {
      this.element("link").onClick!();
      render();
      const save = elements.find((props) => props.onSave)?.onSave;
      assert.ok(save);
      await save(result, answers);
    },
    async resolveGuest() {
      respond(new Response(null, { status: 401 }));
      await new Promise<void>((resolve) => setImmediate(resolve));
      render();
      assert.ok(!elements.some((props) => props.role === "alert"));
    },
  };
}
