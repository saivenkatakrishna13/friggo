import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollToTop, shouldResetScroll } from './scroll.js';

test('a new page starts at the top', () => {
  assert.equal(
    shouldResetScroll({
      navigationType: 'PUSH',
      pathname: '/incidents/1',
      previousPathname: '/incidents',
      hash: '',
    }),
    true
  );
});

test('browser back and forward keep their own scroll position', () => {
  assert.equal(
    shouldResetScroll({
      navigationType: 'POP',
      pathname: '/incidents',
      previousPathname: '/incidents/1',
      hash: '',
    }),
    false
  );
});

test('search, filter and pagination updates do not scroll', () => {
  assert.equal(
    shouldResetScroll({
      navigationType: 'REPLACE',
      pathname: '/incidents',
      previousPathname: '/incidents',
      hash: '',
    }),
    false
  );
  assert.equal(
    shouldResetScroll({
      navigationType: 'PUSH',
      pathname: '/incidents',
      previousPathname: '/incidents',
      hash: '',
    }),
    false
  );
});

test('anchor links keep their own scroll target', () => {
  assert.equal(
    shouldResetScroll({
      navigationType: 'PUSH',
      pathname: '/',
      previousPathname: '/status',
      hash: '#workflow',
    }),
    false
  );
});

test('the first render does not scroll', () => {
  assert.equal(
    shouldResetScroll({
      navigationType: 'POP',
      pathname: '/dashboard',
      previousPathname: undefined,
      hash: '',
    }),
    false
  );
});

test('scrollToTop resets both axes and restores the scroll behaviour', () => {
  const calls = [];
  const root = { style: { scrollBehavior: 'smooth' } };
  const fakeWindow = {
    document: { documentElement: root },
    scrollTo: (...args) => calls.push(args),
  };

  scrollToTop(fakeWindow);

  assert.deepEqual(calls, [[0, 0]]);
  assert.equal(root.style.scrollBehavior, 'smooth');
});
