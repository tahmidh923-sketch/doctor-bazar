import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createHomeHistoryState,
  createOverlayHistoryState,
  createRootHistoryState,
  createTabHistoryState,
  isAppHistoryState,
  shouldAllowExit,
} from './appHistory';

test('appHistory state builders and validator distinguish scopes and kinds', () => {
  const root = createRootHistoryState('admin');
  const home = createHomeHistoryState('admin', 'overview');
  const tab = createTabHistoryState('admin', 'shops');
  const overlay = createOverlayHistoryState('admin', 'ovl_1', 'shops');

  assert.equal(isAppHistoryState(root, 'admin'), true);
  assert.equal(isAppHistoryState(root, 'tenant'), false);
  assert.equal(isAppHistoryState(home, 'admin'), true);
  assert.equal(isAppHistoryState(tab, 'admin'), true);
  assert.equal(isAppHistoryState(overlay, 'admin'), true);

  assert.equal(isAppHistoryState(null), false);
  assert.equal(isAppHistoryState({}), false);
  assert.equal(isAppHistoryState({ __bharaNav: true, kind: 'unknown', scope: 'admin' }), false);
  assert.equal(isAppHistoryState({ __bharaNav: true, kind: 'tab', scope: '' }), false);
});

test('shouldAllowExit blocks first back press and allows second press within window', () => {
  const first = shouldAllowExit(null, 1000, 2000);
  assert.equal(first.allowExit, false);
  assert.equal(first.nextPromptAt, 1000);

  const secondQuick = shouldAllowExit(first.nextPromptAt, 2500, 2000);
  assert.equal(secondQuick.allowExit, true);

  const secondLate = shouldAllowExit(first.nextPromptAt, 4001, 2000);
  assert.equal(secondLate.allowExit, false);
  assert.equal(secondLate.nextPromptAt, 4001);
});
