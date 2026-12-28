import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import React from "react";
import Home from "../src/app/page";
import type { Direction } from "../src/lib/practice";

type Props = {
  children?: React.ReactNode;
  "aria-label"?: string;
  lang?: string;
  disabled?: boolean;
  readOnly?: boolean;
  value?: string;
  onClick?: (event?: { detail: number }) => void | Promise<void>;
  onChange?: (event: {
    target: { value: string; selectionStart: number };
  }) => void;
};

function textContent(node: React.ReactNode): string {
  if (React.isValidElement<Props>(node)) return textContent(node.props.children);
  if (Array.isArray(node)) return node.map(textContent).join("");
  return typeof node === "string" ? node : "";
}

function practicePage(t: TestContext, initial: Direction, writable: boolean) {
  const saved = new Map<string, string>([["sj-direction", initial]]);
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  const writes: string[] = [];
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem(key: string, value: string) {
      if (key === "sj-direction") {
        writes.push(value);
        if (!writable) throw new DOMException("Storage full", "QuotaExceededError");
      }
      saved.set(key, value);
    },
  };
  const browser = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    scrollTo() {},
  };
  const globals = { window: browser, localStorage: storage };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(globalThis, "fetch", async (path: string, options: RequestInit) => {
    if (path === "/api/user-stats") return new Response(null, { status: 401 });
    requests.push({ path, body: JSON.parse(String(options.body)) });
    return path === "/api/correct-translation"
      ? Response.json({ accuracyScore: 1 })
      : new Response(null, { status: 503 });
  });

  // Shallow render Home, retaining state and refs between user actions.
  const slots: unknown[] = [];
  let cursor = 0;
  function state(initial: unknown) {
    const i = cursor++;
    if (!(i in slots))
      slots[i] = typeof initial === "function" ? initial() : initial;
    return [
      slots[i],
      (value: unknown) => {
        slots[i] = value;
      },
    ];
  }
  const effects: React.EffectCallback[] = [];
  t.mock.method(React, "useState", state);
  t.mock.method(React, "useRef", (current: unknown) => state({ current })[0]);
  t.mock.method(React, "useEffect", (effect: React.EffectCallback) => {
    effects.push(effect);
  });

  function render() {
    cursor = 0;
    effects.length = 0;
    const elements = new Map<string, Props>();
    function visit(node: React.ReactNode) {
      if (!React.isValidElement<Props>(node)) return;
      const { type, props } = node;
      if (props["aria-label"]) elements.set(props["aria-label"], props);
      else if (type === "button") elements.set(textContent(node).trim(), props);
      else if (type === "p" && props.lang) elements.set("prompt", props);
      React.Children.forEach(props.children, visit);
    }
    visit(Home());
    return (name: string) => {
      const props = elements.get(name);
      assert.ok(props, `Missing ${name}`);
      return props;
    };
  }
  async function load() {
    slots.length = 0;
    render();
    for (const effect of effects) effect();
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  async function click(name: string) {
    const button = render()(name);
    assert.ok(button.onClick && !button.disabled);
    await button.onClick({ detail: 1 });
  }
  return { load, render, click, requests, saved, writes };
}

const toggle = {
  "en-to-jp": "Switch translation direction (currently English to Japanese)",
  "jp-to-en": "Switch translation direction (currently Japanese to English)",
};
const input = "Your translation";

for (const [initial, next, source, target, answer] of [
  ["en-to-jp", "jp-to-en", "ja", "en", "I study Japanese."],
  ["jp-to-en", "en-to-jp", "en", "ja", "日本語を勉強します。"],
] as const) {
  test(`repeated switches keep both prompts until ${next} is checked`, async (t) => {
    const page = practicePage(t, initial, true);
    await page.load();
    const prompt = () => page.render()("prompt").children;
    const first = prompt();
    await page.click(toggle[initial]);
    const second = prompt();
    for (let i = 0; i < 10; i++) {
      await page.click(toggle[next]);
      assert.equal(prompt(), first);
      await page.click(toggle[initial]);
      assert.equal(prompt(), second);
    }
    assert.deepEqual(page.requests, []);

    page.render()(input).onChange!({
      target: { value: answer, selectionStart: answer.length },
    });
    await page.click("Check answer");
    await page.click(toggle[next]);
    assert.equal(prompt(), first);
    await page.click(toggle[initial]);
    assert.notEqual(prompt(), second);
    assert.equal(page.render()(input).value, "");
    assert.deepEqual(
      page.requests.map(({ path }) => path),
      ["/api/correct-translation"],
    );
  });

  test(`switching to ${next} survives reload`, async (t) => {
    const page = practicePage(t, initial, true);
    await page.load();
    assert.equal(page.render()("prompt").lang, target);
    await page.click(toggle[initial]);
    assert.equal(page.saved.get("sj-direction"), next);
    assert.ok(page.render()(toggle[next]).onClick);
    await page.load();
    assert.equal(page.render()("prompt").lang, source);
    assert.ok(page.render()(toggle[next]).onClick);
    assert.equal(page.render()(input).lang, target);
  });

  test(`switching to ${next} works when saving the direction fails`, async (t) => {
    const page = practicePage(t, initial, false);
    await page.load();
    assert.equal(page.render()("prompt").lang, target);
    await page.click(toggle[initial]);
    assert.deepEqual(page.writes, [next]);
    const screen = page.render();
    const prompt = screen("prompt");
    assert.equal(prompt.lang, source);
    assert.match(
      String(prompt.children),
      source === "ja" ? /[ぁ-ん一-龯]/ : /[a-z]/i,
    );
    assert.equal(screen(input).lang, target);
    assert.equal(screen(input).readOnly, false);
    screen(input).onChange!({
      target: { value: answer, selectionStart: answer.length },
    });
    await page.click("Check answer");
    assert.equal(page.requests.length, 1);
    const { path, body } = page.requests[0];
    assert.equal(path, "/api/correct-translation");
    assert.equal(body.originalText, prompt.children);
    assert.equal(body.originalLanguage, source);
    assert.equal(body.targetLanguage, target);
    assert.equal(body.userTranslation, answer);
    assert.equal(page.render()(input).readOnly, true);

    await page.click("Next sentence");
    assert.equal(page.requests[1].path, "/api/generate-sentence");
    assert.equal(page.requests[1].body.translationDirection, next);
    const following = page.render();
    assert.notEqual(following("prompt").children, prompt.children);
    assert.equal(following("prompt").lang, source);
    assert.equal(following(input).lang, target);
    assert.equal(following(input).value, "");
    assert.equal(page.saved.get("sj-direction"), initial);
    await page.click(toggle[next]);
    assert.equal(page.render()("prompt").lang, target);
  });
}
