import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import type { UserStats } from "../src/components/ProfileModal";
import type { Result } from "../src/components/Review";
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
  stats?: UserStats;
  onClose?: () => void;
  onKeyDown?: (event: Partial<KeyboardEvent> & {
    nativeEvent: { isComposing: boolean };
  }) => void;
  result?: Result | null;
  previous?: number;
  note?: string;
  disabled?: boolean;
  readOnly?: boolean;
  value?: string;
  ref?: { current: { focus: () => void } | null };
  onChange?: (event: { target: { value: string; selectionStart: number } }) => void;
  "aria-checked"?: boolean;
  onClick?: (event?: { detail: number }) => void | Promise<void>;
  onSave?: (
    result: placement.PlacementResult,
    answers: placement.PlacementAnswerRecord[],
  ) => Promise<void>;
};

// Run Home's own effects and event handlers in isolation. Record the JSX props
// on each render without mounting child components or requiring a browser.
export function mountPracticePage(
  storage: Map<string, string>,
  request?: (url: string, init: RequestInit) => Promise<Response>,
  confirm?: (message: string) => boolean,
) {
  let respond!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => (respond = resolve));
  const requests: string[] = [];
  const state: unknown[] = [];
  let cursor = 0;
  let mounted = false;
  const effects: (() => void)[] = [];
  let keydown: ((event: { key: string }) => void) | undefined;
  const elements: Props[] = [];
  const buttons = new Map<string, Props>();
  function jsx(type: unknown, props: Props) {
    elements.push(props);
    const text = [props.children].flat().join("").trim();
    if (type === "button") buttons.set(text, props);
    return text;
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
      useEffect: (effect: () => void, deps?: unknown[]) => {
        if (!mounted || !deps) effects.push(effect);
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
    window: {
      confirm,
      addEventListener(name: string, handler: typeof keydown) {
        if (name === "keydown") keydown = handler;
      },
      matchMedia: () => ({ matches: false }),
      scrollTo() {},
    },
    requestAnimationFrame: (callback: () => void) => callback(),
    AbortSignal,
    fetch: (url: string, init: RequestInit) => {
      requests.push(url);
      return request ? request(url, init) : pending;
    },
  });
  function render() {
    cursor = 0;
    elements.length = 0;
    buttons.clear();
    page.default();
    effects.splice(0).forEach((effect) => effect());
  }
  render();
  mounted = true;
  assert.deepEqual(requests, ["/api/user-stats"]);
  return {
    press(key: string) {
      render();
      assert.ok(keydown);
      keydown({ key });
    },
    find(predicate: (props: Props) => boolean) {
      render();
      return elements.find(predicate);
    },
    button(label: string) {
      render();
      return buttons.get(label);
    },
    async click(label: string, detail = 1) {
      const button = this.button(label);
      assert.ok(button?.onClick && !button.disabled, label);
      await button.onClick({ detail });
    },
    input() {
      const field = this.find((props) => !!props.onChange);
      assert.ok(field);
      return field;
    },
    type(value: string) {
      const field = this.input();
      assert.ok(!field.readOnly);
      field.onChange!({ target: { value, selectionStart: value.length } });
    },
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
