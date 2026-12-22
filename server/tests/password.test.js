import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, comparePassword } from '../src/utils/password.js';

const VALID_PASSWORD = 'CorrectHorseBatteryStaple';
const BCRYPT_COST_PATTERN = /^\$2[aby]\$12\$/;

test('hashPassword creates a bcrypt hash with cost factor 12', async () => {
  const hash = await hashPassword(VALID_PASSWORD);

  assert.equal(typeof hash, 'string');
  assert.notEqual(hash, VALID_PASSWORD);
  assert.match(hash, BCRYPT_COST_PATTERN);
});

test('hashPassword creates a different salted hash for the same password', async () => {
  const firstHash = await hashPassword(VALID_PASSWORD);
  const secondHash = await hashPassword(VALID_PASSWORD);

  assert.notEqual(firstHash, secondHash);
});

test('comparePassword returns true for the correct password', async () => {
  const hash = await hashPassword(VALID_PASSWORD);

  assert.equal(await comparePassword(VALID_PASSWORD, hash), true);
});

test('comparePassword returns false for an incorrect password', async () => {
  const hash = await hashPassword(VALID_PASSWORD);

  assert.equal(await comparePassword('WrongPassword123', hash), false);
});

test('comparePassword preserves leading and trailing whitespace in passwords', async () => {
  const password = '  spaced password  ';
  const hash = await hashPassword(password);

  assert.equal(await comparePassword(password, hash), true);
  assert.equal(await comparePassword('spaced password', hash), false);
});

test('empty passwords are rejected', async () => {
  const hash = await hashPassword(VALID_PASSWORD);

  await assert.rejects(async () => hashPassword(''), /empty/i);
  await assert.rejects(async () => comparePassword('', hash), /empty/i);
});

test('invalid password inputs are rejected', async () => {
  const hash = await hashPassword(VALID_PASSWORD);
  const invalidPasswords = [undefined, null, 12345678, {}, []];

  for (const password of invalidPasswords) {
    await assert.rejects(async () => hashPassword(password), /string/i);
    await assert.rejects(async () => comparePassword(password, hash), /string/i);
  }

  await assert.rejects(async () => comparePassword(VALID_PASSWORD, null), /hash/i);
  await assert.rejects(async () => comparePassword(VALID_PASSWORD, ''), /hash/i);
  await assert.rejects(async () => comparePassword(VALID_PASSWORD, 12345), /hash/i);
});

test('passwords longer than 72 UTF-8 bytes are rejected', async () => {
  const seventyTwoBytePassword = 'a'.repeat(72);
  const seventyThreeBytePassword = 'a'.repeat(73);
  const hash = await hashPassword(seventyTwoBytePassword);

  assert.equal(await comparePassword(seventyTwoBytePassword, hash), true);
  await assert.rejects(async () => hashPassword(seventyThreeBytePassword), /72 bytes/);
  await assert.rejects(async () => comparePassword(seventyThreeBytePassword, hash), /72 bytes/);
});

test('multibyte Unicode passwords enforce the 72-byte boundary', async () => {
  const seventyTwoBytePassword = '€'.repeat(24);
  const seventyThreeBytePassword = `${seventyTwoBytePassword}a`;

  assert.equal(Buffer.byteLength(seventyTwoBytePassword, 'utf8'), 72);
  assert.equal(Buffer.byteLength(seventyThreeBytePassword, 'utf8'), 73);

  const hash = await hashPassword(seventyTwoBytePassword);

  assert.equal(await comparePassword(seventyTwoBytePassword, hash), true);
  await assert.rejects(async () => hashPassword(seventyThreeBytePassword), /72 bytes/);
  await assert.rejects(async () => comparePassword(seventyThreeBytePassword, hash), /72 bytes/);
  assert.equal(await comparePassword(seventyTwoBytePassword, hash.slice(0, -1)), false);
});
