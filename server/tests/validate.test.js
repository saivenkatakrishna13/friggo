import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/incidentflow_test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
process.env.JWT_EXPIRES_IN = '1h';

const { default: express } = await import('express');
const { z } = await import('zod');
const { validate } = await import('../src/middleware/validate.js');
const { errorHandler } = await import('../src/middleware/errorHandler.js');
const { registerSchema } = await import('../src/validators/auth.validators.js');

const VALID_REGISTRATION = {
  name: '  Grace Hopper  ',
  email: '  Grace@Example.COM ',
  password: '  Compiler 101  ',
};

async function withTestServer(configureApp, run) {
  const app = express();
  app.use(express.json());
  configureApp(app);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await run(baseUrl);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();

  return { response, text, body: JSON.parse(text) };
}

test('validate accepts a valid body and stores transformed values in req.validated', async () => {
  await withTestServer(
    (app) => {
      app.post('/test/body', validate({ body: registerSchema }), (req, res) => {
        res.json({ validated: req.validated, originalBody: req.body });
      });
    },
    async (baseUrl) => {
      const { response, body } = await postJson(`${baseUrl}/test/body`, VALID_REGISTRATION);

      assert.equal(response.status, 200);
      assert.deepEqual(Object.keys(body.validated), ['body']);
      assert.deepEqual(body.validated.body, {
        name: 'Grace Hopper',
        email: 'grace@example.com',
        password: '  Compiler 101  ',
      });
      assert.deepEqual(body.originalBody, VALID_REGISTRATION);
    }
  );
});

test('validate supports route parameter validation', async () => {
  const paramsSchema = z
    .object({
      id: z.string().regex(/^[a-f0-9]{24}$/, 'Identifier must be a 24 character hex string'),
    })
    .strict();
  const validId = '507f1f77bcf86cd799439011';

  await withTestServer(
    (app) => {
      app.get('/test/params/:id', validate({ params: paramsSchema }), (req, res) => {
        res.json({ validated: req.validated, originalParams: req.params });
      });
    },
    async (baseUrl) => {
      const validResponse = await fetch(`${baseUrl}/test/params/${validId}`);
      const validBody = await validResponse.json();

      assert.equal(validResponse.status, 200);
      assert.equal(validBody.validated.params.id, validId);
      assert.equal(validBody.originalParams.id, validId);

      const invalidResponse = await fetch(`${baseUrl}/test/params/not-an-id`);
      const invalidBody = await invalidResponse.json();

      assert.equal(invalidResponse.status, 400);
      assert.equal(invalidBody.success, false);
      assert.equal(invalidBody.message, 'Validation failed');
      assert.deepEqual(invalidBody.errors, [
        {
          field: 'id',
          message: 'Identifier must be a 24 character hex string',
        },
      ]);
    }
  );
});

test('validate supports query parameter validation', async () => {
  const querySchema = z
    .object({
      page: z.coerce.number().int().min(1, 'Page must be at least 1'),
      limit: z.coerce.number().int().max(100, 'Limit must be at most 100'),
    })
    .strict();

  await withTestServer(
    (app) => {
      app.get('/test/query', validate({ query: querySchema }), (req, res) => {
        res.json({ validated: req.validated, originalQuery: req.query });
      });
    },
    async (baseUrl) => {
      const validResponse = await fetch(`${baseUrl}/test/query?page=2&limit=20`);
      const validBody = await validResponse.json();

      assert.equal(validResponse.status, 200);
      assert.deepEqual(validBody.validated.query, { page: 2, limit: 20 });
      assert.deepEqual(validBody.originalQuery, { page: '2', limit: '20' });

      const invalidResponse = await fetch(`${baseUrl}/test/query?page=0&limit=200`);
      const invalidBody = await invalidResponse.json();

      assert.equal(invalidResponse.status, 400);
      assert.deepEqual(invalidBody.errors.map((error) => error.field).sort(), ['limit', 'page']);
    }
  );
});

test('validate returns all field errors with the standard 400 structure', async () => {
  const sentPassword = 'SensitivePasswordValue!'.repeat(4);
  const sentEmail = 'invalid-email-MARKER';

  await withTestServer(
    (app) => {
      app.post('/test/body', validate({ body: registerSchema }), (_req, res) => {
        res.json({ success: true });
      });
    },
    async (baseUrl) => {
      const { response, body, text } = await postJson(`${baseUrl}/test/body`, {
        email: sentEmail,
        password: sentPassword,
      });

      assert.equal(response.status, 400);
      assert.deepEqual(Object.keys(body).sort(), ['errors', 'message', 'success']);
      assert.equal(body.success, false);
      assert.equal(body.message, 'Validation failed');
      assert.ok(Array.isArray(body.errors));
      assert.ok(body.errors.length >= 3);

      for (const error of body.errors) {
        assert.equal(typeof error.field, 'string');
        assert.equal(typeof error.message, 'string');
        assert.deepEqual(Object.keys(error).sort(), ['field', 'message']);
      }

      const fields = body.errors.map((error) => error.field);
      assert.ok(fields.includes('name'));
      assert.ok(fields.includes('email'));
      assert.ok(fields.includes('password'));
      assert.ok(!text.includes(sentPassword));
      assert.ok(!text.includes('MARKER'));
      assert.ok(!text.includes('stack'));
    }
  );
});

test('validate rejects unexpected fields without exposing their values', async () => {
  const injectedRole = 'super-admin-value';

  await withTestServer(
    (app) => {
      app.post('/test/body', validate({ body: registerSchema }), (_req, res) => {
        res.json({ success: true });
      });
    },
    async (baseUrl) => {
      const { response, body, text } = await postJson(`${baseUrl}/test/body`, {
        ...VALID_REGISTRATION,
        role: injectedRole,
      });

      assert.equal(response.status, 400);
      assert.equal(body.success, false);
      assert.equal(body.message, 'Validation failed');
      assert.deepEqual(body.errors, [{ field: 'role', message: 'Unknown field is not allowed' }]);
      assert.ok(!text.includes(injectedRole));
    }
  );
});
