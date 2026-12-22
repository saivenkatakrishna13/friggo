import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema, loginSchema } from '../src/validators/auth.validators.js';

const VALID_REGISTRATION = {
  name: '  Ada Lovelace  ',
  email: '  Ada@Example.COM ',
  password: '  Pass word 123  ',
};

function getIssues(result) {
  assert.equal(result.success, false);
  return result.error.issues;
}

function hasIssue(issues, field, messagePart) {
  return issues.some(
    (issue) => issue.path[0] === field && issue.message.toLowerCase().includes(messagePart)
  );
}

test('registerSchema accepts valid registration data', () => {
  const result = registerSchema.safeParse(VALID_REGISTRATION);

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    password: '  Pass word 123  ',
  });
});

test('registerSchema trims the name', () => {
  const result = registerSchema.safeParse(VALID_REGISTRATION);

  assert.equal(result.success, true);
  assert.equal(result.data.name, 'Ada Lovelace');
});

test('registerSchema normalizes the email to lowercase', () => {
  const result = registerSchema.safeParse(VALID_REGISTRATION);

  assert.equal(result.success, true);
  assert.equal(result.data.email, 'ada@example.com');
});

test('registerSchema preserves password whitespace', () => {
  const password = '  keep spaces  ';
  const result = registerSchema.safeParse({ ...VALID_REGISTRATION, password });

  assert.equal(result.success, true);
  assert.equal(result.data.password, password);
});

test('registerSchema rejects an invalid email', () => {
  const issues = getIssues(
    registerSchema.safeParse({ ...VALID_REGISTRATION, email: 'not-an-email' })
  );

  assert.ok(hasIssue(issues, 'email', 'valid email address'));
});

test('registerSchema rejects an email longer than 254 characters', () => {
  const longEmail = `${'a'.repeat(250)}@example.com`;
  const issues = getIssues(registerSchema.safeParse({ ...VALID_REGISTRATION, email: longEmail }));

  assert.ok(hasIssue(issues, 'email', '254 characters'));
});

test('registerSchema rejects a missing name', () => {
  const withoutName = { ...VALID_REGISTRATION };
  delete withoutName.name;
  const issues = getIssues(registerSchema.safeParse(withoutName));

  assert.ok(hasIssue(issues, 'name', 'name is required'));
});

test('registerSchema rejects a whitespace-only name', () => {
  const issues = getIssues(registerSchema.safeParse({ ...VALID_REGISTRATION, name: '     ' }));

  assert.ok(hasIssue(issues, 'name', 'at least 2 characters'));
});

test('registerSchema rejects a name longer than 60 characters', () => {
  const issues = getIssues(
    registerSchema.safeParse({ ...VALID_REGISTRATION, name: 'a'.repeat(61) })
  );

  assert.ok(hasIssue(issues, 'name', '60 characters'));
});

test('registerSchema rejects a short password', () => {
  const issues = getIssues(
    registerSchema.safeParse({ ...VALID_REGISTRATION, password: 'short12' })
  );

  assert.ok(hasIssue(issues, 'password', 'at least 8 characters'));
});

test('registerSchema rejects a password longer than 72 UTF-8 bytes', () => {
  const asciiPasswordIssues = getIssues(
    registerSchema.safeParse({ ...VALID_REGISTRATION, password: 'a'.repeat(73) })
  );
  const unicodePasswordIssues = getIssues(
    registerSchema.safeParse({ ...VALID_REGISTRATION, password: `${'€'.repeat(24)}a` })
  );

  assert.ok(hasIssue(asciiPasswordIssues, 'password', '72 bytes'));
  assert.ok(hasIssue(unicodePasswordIssues, 'password', '72 bytes'));
});

test('registerSchema accepts a multibyte password exactly 72 bytes long', () => {
  const password = '€'.repeat(24);
  const result = registerSchema.safeParse({ ...VALID_REGISTRATION, password });

  assert.equal(Buffer.byteLength(password, 'utf8'), 72);
  assert.equal(result.success, true);
  assert.equal(result.data.password, password);
});

test('registerSchema rejects role injection', () => {
  const issues = getIssues(registerSchema.safeParse({ ...VALID_REGISTRATION, role: 'admin' }));

  assert.ok(issues.some((issue) => issue.code === 'unrecognized_keys'));
  assert.ok(issues.some((issue) => issue.keys?.includes('role')));
});

test('registerSchema rejects isActive injection', () => {
  const issues = getIssues(registerSchema.safeParse({ ...VALID_REGISTRATION, isActive: true }));

  assert.ok(issues.some((issue) => issue.code === 'unrecognized_keys'));
  assert.ok(issues.some((issue) => issue.keys?.includes('isActive')));
});

test('registerSchema rejects unknown fields', () => {
  const issues = getIssues(registerSchema.safeParse({ ...VALID_REGISTRATION, nickname: 'ada' }));

  assert.ok(issues.some((issue) => issue.keys?.includes('nickname')));
});

test('loginSchema accepts valid login data', () => {
  const password = '  secret password  ';
  const result = loginSchema.safeParse({ email: '  USER@Example.COM ', password });

  assert.equal(result.success, true);
  assert.deepEqual(result.data, {
    email: 'user@example.com',
    password,
  });
});

test('loginSchema rejects invalid login data', () => {
  const missingPassword = loginSchema.safeParse({ email: 'user@example.com' });
  const emptyPassword = loginSchema.safeParse({ email: 'user@example.com', password: '' });
  const invalidEmail = loginSchema.safeParse({
    email: 'not-an-email',
    password: 'secret password',
  });
  const longPassword = loginSchema.safeParse({
    email: 'user@example.com',
    password: 'a'.repeat(73),
  });
  const unknownField = loginSchema.safeParse({
    email: 'user@example.com',
    password: 'secret password',
    role: 'admin',
  });

  assert.ok(hasIssue(getIssues(missingPassword), 'password', 'password is required'));
  assert.ok(hasIssue(getIssues(emptyPassword), 'password', 'password is required'));
  assert.ok(hasIssue(getIssues(invalidEmail), 'email', 'valid email address'));
  assert.ok(hasIssue(getIssues(longPassword), 'password', '72 bytes'));
  assert.ok(getIssues(unknownField).some((issue) => issue.code === 'unrecognized_keys'));
});
