import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import React, { type ReactNode } from "react";
import Home from "../src/app/page";
import { Dialog } from "../src/components/Dialog";
import { ProfileModal, type UserStats } from "../src/components/ProfileModal";
import { Review, type Result } from "../src/components/Review";
import { getGrammarPointById } from "../src/data/grammarPoints";
import type { TranslationCorrectionRequest } from "../src/lib/openai";
import type { Direction } from "../src/lib/practice";

type Props = {
  children?: ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-pressed"?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  open?: boolean;
  tabIndex?: number;
  ref?: { current: unknown };
  value?: string;
  lang?: string;
  onKeyDown?: (event: Event & { key: string }) => void;
  onCancel?: () => void;
  onClick?: () => void | Promise<void>;
  onChange?: (event: { target: { value: string; selectionStart: number } }) => void;
};

interface Screen {
  button: (label: RegExp) => Props;
  click: (label: RegExp) => Promise<Screen>;
  focused?: Props;
  press: (key: "Tab" | "Enter" | "Escape") => Screen;
  type: (value: string) => Screen;
  answer?: string;
  prompt: Props;
  content: string;
}

function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join("");
  if (React.isValidElement<Props>(node)) return text(node.props.children);
  return typeof node === "string" || typeof node === "number" ? String(node) : "";
}

export async function practiceScreen(t: TestContext, direction: Direction) {
  const stats: UserStats = {
    totalAttempts: 2, averageAccuracy: 0.3, totalXP: 10, level: 1,
    rank: "N4", placementLevel: 40, rankReason: "Placement",
    rankProgress: { masteredPoints: 0, totalPoints: 8, progressPercent: 0 },
    levelInfo: { progressPercent: 10, xpToNextLevel: 90 },
    strongGrammarPoints: [], draggingGrammarPoints: [], nextRankPreviewPoints: [],
    weakGrammarPoints: [
      { id: "particle_wa", name: "は (wa) particle", jlptLevel: "N5", masteryLevel: 20 },
      { id: "negative_past", name: "Negative past", jlptLevel: "N5", masteryLevel: 25 },
    ],
  };
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (path: string, init: RequestInit) => {
    if (path === "/api/user-stats") return Response.json(stats);
    const body = JSON.parse(String(init.body));
    requests.push({ path, body });
    if (path === "/api/correct-translation") {
      const { expectedTranslations, grammarPointsUsed }: TranslationCorrectionRequest = body;
      const point = getGrammarPointById(grammarPointsUsed[0]);
      return Response.json({
        accuracyScore: 1, meaningScore: 1, grammarScore: 1, naturalnessScore: 1,
        feedback: "Your translation conveys the full meaning.",
        correctedVersion: expectedTranslations?.[0],
        strengths: ["Natural word order."],
        grammarFeedback: ["Accurate grammar."],
        suggestions: [],
        progressUpdate: {
          xpGain: 28,
          masteryChanges: point ? [{ name: point.name, delta: 4 }] : [],
        },
      } satisfies Result);
    }
    return new Response(null, { status: 503 });
  });
  const cleanups: (() => void)[] = [];
  t.after(() => cleanups.forEach(cleanup => cleanup()));
  for (const [key, value] of Object.entries({
    window: {
      addEventListener() {}, removeEventListener() {}, scrollTo() {},
      matchMedia: () => ({ matches: false }),
    },
    localStorage: {
      getItem: (key: string) => key === "sj-direction" ? direction : null,
      setItem() {},
    },
  })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else Reflect.deleteProperty(globalThis, key);
    });
  }

  // Keep hook values across renders and run the page's mount effects once.
  const slots: unknown[] = [];
  let cursor = 0;
  const effects: React.EffectCallback[] = [];
  t.mock.method(React, "useState", (initial: unknown) => {
    const i = cursor++;
    if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
    return [slots[i], (next: unknown) => {
      slots[i] = typeof next === "function" ? next(slots[i]) : next;
    }];
  });
  t.mock.method(React, "useRef", (current: unknown) => slots[cursor++] ??= { current });
  t.mock.method(React, "useEffect", (effect: React.EffectCallback) => {
    effects.push(effect);
  });

  function render(focusIndex = 0): Screen {
    cursor = 0;
    effects.length = 0;
    const elements: { type: string; props: Props }[] = [];
    const content: string[] = [];
    const tabStops: Props[] = [];
    let dialog: Props | undefined;
    let modalOpen = false;
    let inDialog = false;
    function visit(node: ReactNode): void {
      if (typeof node === "string" || typeof node === "number") {
        content.push(String(node));
        return;
      }
      if (Array.isArray(node)) return node.forEach(visit);
      if (React.isValidElement<React.ComponentProps<typeof Review>>(node)
          && node.type === Review) return visit(Review(node.props));
      if (React.isValidElement<React.ComponentProps<typeof ProfileModal>>(node)
          && node.type === ProfileModal) return visit(ProfileModal(node.props));
      if (React.isValidElement<React.ComponentProps<typeof Dialog>>(node)
          && node.type === Dialog) return visit(Dialog(node.props));
      if (!React.isValidElement<Props>(node) || node.props.hidden) return;
      if (node.type === "dialog") {
        dialog = node.props;
        inDialog = true;
        if (dialog.ref) {
          dialog.ref.current = {
            showModal() { modalOpen = true; },
            close() { modalOpen = false; },
          };
        }
      }
      if (inDialog && node.type === "button" && !node.props.disabled &&
          (node.props.tabIndex ?? 0) >= 0) tabStops.push(node.props);
      if (typeof node.type === "string")
        elements.push({ type: node.type, props: node.props });
      if (node.type === "details" && !node.props.open) {
        visit(React.Children.toArray(node.props.children).find(child =>
          React.isValidElement(child) && child.type === "summary",
        ));
      } else {
        visit(node.props.children);
      }
      if (typeof node.type === "string") content.push(" ");
      if (node.type === "dialog") inDialog = false;
    }
    const page = Home();
    // Only Home persists here. A newly mounted Review must not inherit
    // ProfileModal's state slot as its ref (or vice versa).
    slots.length = cursor;
    const pageEffects = effects.length;
    visit(page);
    for (const effect of effects.splice(pageEffects)) {
      const cleanup = effect();
      if (cleanup) cleanups.push(cleanup);
    }
    const focused = modalOpen ? tabStops[focusIndex] : undefined;
    const buttons = elements.filter(el => el.type === "button");
    function button(label: RegExp) {
      const match = buttons.find(({ props }) =>
        label.test(props["aria-label"] ?? text(props.children)),
      );
      assert.ok(match, `Expected a button matching ${label} in ${text(page)}`);
      return match.props;
    }
    return {
      button,
      focused,
      press(key) {
        // Model the native dialog and button defaults missing in Node.
        assert.ok(dialog && focused, "Expected focus inside a dialog");
        const event = Object.assign(new Event("keydown", { cancelable: true }), { key });
        focused.onKeyDown?.(event);
        dialog.onKeyDown?.(event);
        if (event.defaultPrevented) return render(focusIndex);
        if (key === "Tab") return render((focusIndex + 1) % tabStops.length);
        const target = new EventTarget();
        if (key === "Enter" && focused.onClick)
          target.addEventListener("click", focused.onClick);
        if (key === "Escape" && dialog.onCancel)
          target.addEventListener("cancel", dialog.onCancel);
        target.dispatchEvent(new Event(key === "Enter" ? "click" : "cancel"));
        return render(focusIndex);
      },
      async click(label: RegExp) {
        const props = button(label);
        assert.ok(!props.disabled && props.onClick);
        await props.onClick();
        return render();
      },
      type(value: string) {
        const change = elements.find(el => el.type === "textarea")?.props.onChange;
        assert.ok(change);
        change({ target: { value, selectionStart: value.length } });
        return render();
      },
      answer: elements.find(el => el.type === "textarea")?.props.value,
      prompt: elements.find(el => el.props.className === "prompt")!.props,
      content: content.join("").replace(/\s+/g, " ").trim(),
    };
  }
  render();
  for (const effect of effects) {
    const cleanup = effect();
    if (cleanup) cleanups.push(cleanup);
  }
  await new Promise(resolve => setImmediate(resolve));
  return { screen: render(), requests };
}
