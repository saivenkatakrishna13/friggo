import mongoose from 'mongoose';
import express from 'express';
import request from 'supertest';
import User from '../src/models/User.js';
import Incident from '../src/models/Incident.js';
import IncidentActivity from '../src/models/IncidentActivity.js';
import Counter from '../src/models/Counter.js';
import incidentRoutes from '../src/routes/incident.routes.js';
import userRoutes from '../src/routes/user.routes.js';
import dashboardRoutes from '../src/routes/dashboard.routes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { notFound } from '../src/middleware/notFound.js';
import { generateAccessToken } from '../src/utils/token.js';

const restorers = [];

export { mongoose, request, User, Incident, IncidentActivity, Counter, generateAccessToken };

/**
 * Build a fake Mongoose query that records chain calls and resolves with the
 * supplied resolver result. Awaiting the query directly resolves like a
 * non-lean query. Calling .lean() resolves with the lean flag set.
 */
export function createQuery(resolver) {
  const state = {
    session: null,
    select: null,
    populate: null,
    sort: null,
    skip: null,
    limit: null,
    lean: false,
  };

  const query = {
    session(value) {
      state.session = value;
      return query;
    },
    select(value) {
      state.select = value;
      return query;
    },
    populate(value) {
      state.populate = value;
      return query;
    },
    sort(value) {
      state.sort = value;
      return query;
    },
    skip(value) {
      state.skip = value;
      return query;
    },
    limit(value) {
      state.limit = value;
      return query;
    },
    lean() {
      state.lean = true;
      return Promise.resolve(resolver(state));
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolver(state)).then(onFulfilled, onRejected);
    },
  };

  return query;
}

export function stubMethod(target, methodName, implementation) {
  const original = target[methodName];
  const calls = [];

  target[methodName] = function stubbedMethod(...args) {
    calls.push(args);
    return implementation(...args);
  };

  restorers.push(() => {
    target[methodName] = original;
  });

  return calls;
}

export function restoreAll() {
  for (const restore of restorers) {
    restore();
  }
  restorers.length = 0;
}

export function stubTransactionSession() {
  const state = { sessions: [], begun: 0, ended: 0 };

  stubMethod(mongoose, 'startSession', async () => {
    const session = {
      withTransaction: async (fn) => {
        state.begun += 1;
        return fn();
      },
      endSession: async () => {
        state.ended += 1;
      },
    };
    state.sessions.push(session);
    return session;
  });

  return state;
}

export function createFakeUser({
  id,
  name = 'Sai Krishna',
  role = 'engineer',
  isActive = true,
  email,
} = {}) {
  const objectId = new mongoose.Types.ObjectId(id ?? undefined);
  return {
    _id: objectId,
    id: objectId.toString(),
    name,
    email: email ?? `${objectId.toString()}@example.com`,
    role,
    isActive,
    createdAt: new Date('2026-01-02T03:04:05.000Z'),
  };
}

export function stubUserLookup(users) {
  const map = new Map(users.map((user) => [String(user._id), user]));
  const calls = stubMethod(User, 'findById', (id) =>
    createQuery((state) => {
      const user = map.get(String(id)) ?? null;
      if (!user) {
        return null;
      }

      if (state.select) {
        return {
          _id: user._id,
          name: user.name,
          role: user.role,
          isActive: user.isActive,
        };
      }

      return user;
    })
  );

  return { calls, map };
}

export function createFakeIncidentDoc(overrides = {}) {
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    incidentNumber: 'INC-0001',
    title: 'Payment gateway failure',
    description:
      'Customers cannot complete checkout because the payment service is returning errors.',
    priority: 'P3',
    status: 'reported',
    category: 'application',
    affectedService: 'Payment Gateway',
    reportedBy: new mongoose.Types.ObjectId(),
    assignedTo: null,
    resolutionNotes: '',
    resolvedAt: null,
    resolvedBy: null,
    __v: 0,
    createdAt: new Date('2026-01-03T00:00:00.000Z'),
    updatedAt: new Date('2026-01-03T01:00:00.000Z'),
    saveCalls: [],
    ...overrides,
  };

  if (!overrides.save) {
    doc.save = async function save(options) {
      this.saveCalls.push(options);
      this.__v = (this.__v ?? 0) + 1;
      this.updatedAt = new Date('2026-01-04T00:00:00.000Z');
      return this;
    };
  }

  return doc;
}

export function createDetailFromDoc(doc, userLookup = () => null) {
  const resolveReference = (reference) => {
    if (!reference) {
      return null;
    }

    if (typeof reference === 'object' && typeof reference.name === 'string') {
      return { _id: reference._id ?? reference.id, name: reference.name };
    }

    const user = typeof userLookup === 'function' ? userLookup(String(reference)) : null;
    return user ? { _id: user._id ?? user.id, name: user.name } : null;
  };

  const reportedBy = resolveReference(doc.reportedBy);
  const assignedTo = resolveReference(doc.assignedTo);
  const resolvedBy = resolveReference(doc.resolvedBy);

  return {
    _id: doc._id,
    incidentNumber: doc.incidentNumber,
    title: doc.title,
    description: doc.description,
    priority: doc.priority,
    status: doc.status,
    category: doc.category,
    affectedService: doc.affectedService,
    reportedBy,
    assignedTo,
    resolutionNotes: doc.resolutionNotes,
    resolvedAt: doc.resolvedAt,
    resolvedBy,
    __v: doc.__v,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function stubIncidentFindById(doc, userLookup = () => null) {
  const calls = stubMethod(Incident, 'findById', () =>
    createQuery((state) => (state.lean ? createDetailFromDoc(doc, userLookup) : doc))
  );

  return calls;
}

export function stubActivityCreate() {
  const records = [];

  stubMethod(IncidentActivity, 'create', async (documents, options) =>
    documents.map((payload) => {
      const activity = {
        _id: new mongoose.Types.ObjectId(),
        ...payload,
        createdAt: new Date('2026-01-05T00:00:00.000Z'),
      };

      activity.toObject = () => ({
        _id: activity._id,
        incident: activity.incident,
        actor: activity.actor,
        action: activity.action,
        message: activity.message,
        changes: activity.changes,
        createdAt: activity.createdAt,
      });

      records.push({ payload, options: options ?? null, activity });
      return activity;
    })
  );

  return records;
}

export function stubCounter(sequence = 1) {
  const state = { sequence };
  const calls = stubMethod(Counter, 'findOneAndUpdate', () =>
    createQuery(() => ({ _id: 'incident', seq: state.sequence }))
  );

  return { calls, state };
}

export function createTestApp() {
  const testApp = express();
  testApp.use(express.json());
  testApp.use('/api/v1/incidents', incidentRoutes);
  testApp.use('/api/v1/users', userRoutes);
  testApp.use('/api/v1/dashboard', dashboardRoutes);
  testApp.use(notFound);
  testApp.use(errorHandler);
  return testApp;
}

export function authHeaderFor(user) {
  return `Bearer ${generateAccessToken(String(user._id))}`;
}
