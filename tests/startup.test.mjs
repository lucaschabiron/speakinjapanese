import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Execute the actual initialization body with deterministic browser/state doubles.
const page = readFileSync(new URL('../src/app/page.tsx', import.meta.url), 'utf8');
const body = page.split('async function initialize() {')[1].split('\n    initialize().catch')[0];
const initialize = new Function('context', `with (context) { return (async function initialize() {${body})(); }`);

for (const mode of ['jp-to-en', 'en-to-jp']) {
  test(`restore ${mode} while account retrieval is pending and fails`, async () => {
    const state = {};
    let reject;
    const pending = new Promise((_, fail) => { reject = fail; });
    const saved = { level: 75 };
    const context = {
      localStorage: { getItem: key => ({ 'sj-direction': mode, 'sj-kana': 'off' })[key] },
      PLACEMENT_STORAGE_KEY: 'placement', PLACEMENT_ANSWERS_STORAGE_KEY: 'answers',
      readPlacementResult: () => saved, readPlacementAnswers: () => [],
      getStats: () => pending, cancelled: false, touched: { current: false },
      index: { current: 0 }, defaultPlacement: { level: 25 },
      setPlacement: value => { state.placement = value; },
      setDirection: value => { state.direction = value; },
      setKana: value => { state.kana = value; },
      setSentence: value => { state.sentence = value; },
      practiceSentence: (...args) => args,
    };
    const outcome = initialize(context);
    const expected = { placement: saved, direction: mode, kana: false, sentence: [mode, 75, 0] };
    const immediateState = { ...state };
    reject(new Error('offline'));
    await assert.rejects(outcome, /offline/);
    assert.deepEqual(immediateState, expected);
    assert.deepEqual(state, expected);
  });
}
