'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const Database = require('better-sqlite3');

const MISSING = Symbol('missing');
const SUPPORTED_QUERY_OPERATORS = new Set([
  '$eq', '$ne', '$gt', '$gte', '$lt', '$lte', '$in', '$nin', '$exists', '$type', '$elemMatch', '$not',
]);
const SUPPORTED_UPDATE_OPERATORS = new Set([
  '$set', '$unset', '$inc', '$setOnInsert', '$addToSet', '$pull', '$push',
]);

let db = null;
let dbPath = null;

function unsupported(kind, name) {
  throw new Error(`Unsupported Mongo-like ${kind}: ${name}`);
}

function encode(value) {
  if (value instanceof Date) return { __toroSqliteType: 'date', value: value.toISOString() };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') {
    const result = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested !== undefined) result[key] = encode(nested);
    }
    return result;
  }
  if (typeof value === 'bigint' || typeof value === 'function' || typeof value === 'symbol') {
    throw new TypeError(`Cannot persist ${typeof value} values in Toro SQLite documents`);
  }
  return value;
}

function decode(value) {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') {
    if (value.__toroSqliteType === 'date' && Object.keys(value).length === 2) return new Date(value.value);
    const result = {};
    for (const [key, nested] of Object.entries(value)) result[key] = decode(nested);
    return result;
  }
  return value;
}

function clone(value) {
  return structuredClone(value);
}

function getPath(object, dottedPath) {
  const parts = dottedPath.split('.');
  function read(value, index) {
    if (value === MISSING || value === null || value === undefined) return MISSING;
    if (index === parts.length) return value;
    const part = parts[index];
    if (Array.isArray(value)) {
      if (/^(0|[1-9]\d*)$/.test(part)) return read(value[Number(part)], index + 1);
      const results = value.map((entry) => read(entry, index)).filter((entry) => entry !== MISSING);
      return results.length ? results.flatMap((entry) => Array.isArray(entry) ? entry : [entry]) : MISSING;
    }
    if (typeof value !== 'object' || !Object.prototype.hasOwnProperty.call(value, part)) return MISSING;
    return read(value[part], index + 1);
  }
  return read(object, 0);
}

function setPath(object, dottedPath, value) {
  const parts = dottedPath.split('.');
  let current = object;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];
    if (!current[part] || typeof current[part] !== 'object') current[part] = {};
    current = current[part];
  }
  current[parts[parts.length - 1]] = clone(value);
}

function unsetPath(object, dottedPath) {
  const parts = dottedPath.split('.');
  let current = object;
  for (let index = 0; index < parts.length - 1; index += 1) {
    current = current && current[parts[index]];
    if (!current || typeof current !== 'object') return;
  }
  if (current && typeof current === 'object') delete current[parts[parts.length - 1]];
}

function comparable(value) {
  return value instanceof Date ? value.getTime() : value;
}

function equal(left, right) {
  if (left === MISSING) return right === MISSING || right === null;
  if (right === MISSING) return left === null;
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
  }
  if (Array.isArray(left) && !Array.isArray(right)) return left.some((entry) => equal(entry, right));
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    return JSON.stringify(encode(left)) === JSON.stringify(encode(right));
  }
  return left === right;
}

function compare(left, right) {
  if (left === MISSING || left === undefined) return right === MISSING || right === undefined ? 0 : -1;
  if (right === MISSING || right === undefined) return 1;
  if (left === null) return right === null ? 0 : -1;
  if (right === null) return 1;
  left = comparable(left);
  right = comparable(right);
  if (typeof left === 'string' && typeof right === 'string') return left.localeCompare(right);
  return left < right ? -1 : left > right ? 1 : 0;
}

function matchesField(value, condition, exists = value !== MISSING) {
  if (condition && typeof condition === 'object' && !Array.isArray(condition) && !(condition instanceof Date)) {
    const keys = Object.keys(condition);
    if (keys.some((key) => key.startsWith('$'))) {
      for (const operator of keys) {
        const operand = condition[operator];
        if (!SUPPORTED_QUERY_OPERATORS.has(operator)) unsupported('query operator', operator);
        const candidates = Array.isArray(value) ? value : [value];
        switch (operator) {
          case '$eq':
            if (!equal(value, operand)) return false;
            break;
          case '$ne':
            if (equal(value, operand)) return false;
            break;
          case '$gt':
            if (!candidates.some((entry) => compare(entry, operand) > 0)) return false;
            break;
          case '$gte':
            if (!candidates.some((entry) => compare(entry, operand) >= 0)) return false;
            break;
          case '$lt':
            if (!candidates.some((entry) => compare(entry, operand) < 0)) return false;
            break;
          case '$lte':
            if (!candidates.some((entry) => compare(entry, operand) <= 0)) return false;
            break;
          case '$in':
            if (!Array.isArray(operand)) throw new TypeError('$in expects an array');
            if (!operand.some((item) => candidates.some((entry) => equal(entry, item)))) return false;
            break;
          case '$nin':
            if (!Array.isArray(operand)) throw new TypeError('$nin expects an array');
            if (operand.some((item) => candidates.some((entry) => equal(entry, item)))) return false;
            break;
          case '$exists':
            if (exists !== Boolean(operand)) return false;
            break;
          case '$type':
            if (!typeMatches(value, operand)) return false;
            break;
          case '$elemMatch':
            if (!Array.isArray(value) || !value.some((entry) => matches(entry, operand))) return false;
            break;
          case '$not':
            if (matchesField(value, operand, exists)) return false;
            break;
          default:
            unsupported('query operator', operator);
        }
      }
      return true;
    }
  }
  return equal(value, condition);
}

function typeMatches(value, type) {
  const actual = value instanceof Date ? 'date'
    : value === null ? 'null'
      : Array.isArray(value) ? 'array'
        : typeof value === 'number' ? 'number'
          : typeof value === 'string' ? 'string'
            : typeof value === 'boolean' ? 'bool'
              : value && typeof value === 'object' ? 'object' : 'undefined';
  const aliases = { double: 'number', int: 'number', long: 'number', bool: 'bool' };
  if (typeof type !== 'string') unsupported('BSON type selector', String(type));
  return actual === (aliases[type] || type);
}

function expression(value, document) {
  if (typeof value === 'string' && value.startsWith('$')) return getPath(document, value.slice(1));
  if (Array.isArray(value)) return value.map((entry) => expression(entry, document));
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const entries = Object.entries(value);
  if (entries.length === 1 && entries[0][0].startsWith('$')) {
    const [operator, operand] = entries[0];
    const args = Array.isArray(operand) ? operand : [operand];
    switch (operator) {
      case '$cond': {
        if (Array.isArray(operand)) {
          if (operand.length !== 3) throw new TypeError('$cond array form expects three values');
          return expression(truthy(expression(operand[0], document)) ? operand[1] : operand[2], document);
        }
        if (!operand || typeof operand !== 'object' || !('if' in operand) || !('then' in operand) || !('else' in operand)) {
          throw new TypeError('$cond object form expects if, then and else');
        }
        return expression(truthy(expression(operand.if, document)) ? operand.then : operand.else, document);
      }
      case '$and':
        return args.every((entry) => truthy(expression(entry, document)));
      case '$or':
        return args.some((entry) => truthy(expression(entry, document)));
      case '$not':
        if (args.length !== 1) throw new TypeError('$not expects one expression');
        return !truthy(expression(args[0], document));
      case '$size': {
        const target = expression(operand, document);
        if (!Array.isArray(target)) throw new TypeError('$size requires an array');
        return target.length;
      }
      case '$lt':
      case '$lte':
      case '$gt':
      case '$gte':
      case '$eq':
      case '$ne': {
        if (args.length !== 2) throw new TypeError(`${operator} expects two expressions`);
        const result = compare(expression(args[0], document), expression(args[1], document));
        return operator === '$lt' ? result < 0
          : operator === '$lte' ? result <= 0
            : operator === '$gt' ? result > 0
              : operator === '$gte' ? result >= 0
                : operator === '$eq' ? equal(expression(args[0], document), expression(args[1], document))
                  : !equal(expression(args[0], document), expression(args[1], document));
      }
      default:
        unsupported('aggregation expression', operator);
    }
  }
  const result = {};
  for (const [key, nested] of entries) result[key] = expression(nested, document);
  return result;
}

function truthy(value) {
  return value !== MISSING && value !== null && value !== false && value !== 0;
}

function matches(document, filter = {}) {
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) throw new TypeError('A filter must be an object');
  for (const [key, condition] of Object.entries(filter)) {
    if (key === '$and' || key === '$or' || key === '$nor') {
      if (!Array.isArray(condition)) throw new TypeError(`${key} expects an array`);
      const values = condition.map((entry) => matches(document, entry));
      if (key === '$and' && !values.every(Boolean)) return false;
      if (key === '$or' && !values.some(Boolean)) return false;
      if (key === '$nor' && values.some(Boolean)) return false;
    } else if (key === '$expr') {
      if (!truthy(expression(condition, document))) return false;
    } else if (key.startsWith('$')) {
      unsupported('query operator', key);
    } else {
      const value = getPath(document, key);
      if (!matchesField(value, condition, value !== MISSING)) return false;
    }
  }
  return true;
}

function projection(document, spec) {
  if (!spec) return document;
  const entries = Object.entries(spec);
  if (!entries.length) return document;
  const included = entries.filter(([key, value]) => key !== '_id' && Boolean(value)).map(([key]) => key);
  const excluded = entries.filter(([, value]) => !value);
  if (included.length) {
    const result = {};
    for (const field of included) {
      const value = getPath(document, field);
      if (value !== MISSING) setPath(result, field, value);
    }
    if (spec._id !== 0 && document._id !== undefined) result._id = document._id;
    return result;
  }
  const result = clone(document);
  for (const [field] of excluded) unsetPath(result, field);
  return result;
}

function sortDocuments(documents, sortSpec) {
  const fields = Object.entries(sortSpec);
  for (const [field, direction] of fields) {
    if (direction !== 1 && direction !== -1) throw new TypeError(`Invalid sort direction for ${field}`);
  }
  return documents.sort((left, right) => {
    for (const [field, direction] of fields) {
      const order = compare(getPath(left, field), getPath(right, field));
      if (order) return order * direction;
    }
    return 0;
  });
}

function resolvePositionalPath(document, field, filter) {
  const parts = field.split('.');
  const positional = parts.indexOf('$');
  if (positional === -1) return field;
  const arrayPath = parts.slice(0, positional).join('.');
  const array = getPath(document, arrayPath);
  if (!Array.isArray(array)) throw new Error(`Positional update path "${field}" does not reference an array`);
  let elementFilter = filter[arrayPath] && filter[arrayPath].$elemMatch;
  if (!elementFilter) {
    elementFilter = {};
    for (const [key, value] of Object.entries(filter)) {
      if (key.startsWith(`${arrayPath}.`)) elementFilter[key.slice(arrayPath.length + 1)] = value;
    }
  }
  if (!Object.keys(elementFilter).length) throw new Error(`Cannot resolve positional update path "${field}" from its filter`);
  const arrayIndex = array.findIndex((entry) => matches(entry, elementFilter));
  if (arrayIndex === -1) throw new Error(`No array element matched positional update path "${field}"`);
  parts[positional] = String(arrayIndex);
  return parts.join('.');
}

function updateDocument(document, update, filter, inserting = false) {
  if (!update || typeof update !== 'object' || Array.isArray(update)) throw new TypeError('An update must be an object');
  const operators = Object.keys(update);
  if (operators.some((operator) => !operator.startsWith('$'))) {
    throw new Error('Replacement updates are unsupported; use a supported update operator');
  }
  for (const operator of operators) {
    if (!SUPPORTED_UPDATE_OPERATORS.has(operator)) unsupported('update operator', operator);
  }

  const updated = clone(document);
  for (const operator of operators) {
    if (operator === '$setOnInsert' && !inserting) continue;
    const fields = update[operator];
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new TypeError(`${operator} expects an object`);
    for (const [field, rawValue] of Object.entries(fields)) {
      const resolved = resolvePositionalPath(updated, field, filter);
      const current = getPath(updated, resolved);
      switch (operator) {
        case '$set':
        case '$setOnInsert':
          setPath(updated, resolved, rawValue);
          break;
        case '$unset':
          unsetPath(updated, resolved);
          break;
        case '$inc':
          if (current !== MISSING && typeof current !== 'number') throw new TypeError(`Cannot increment non-number field "${field}"`);
          if (typeof rawValue !== 'number') throw new TypeError(`$inc value for "${field}" must be a number`);
          setPath(updated, resolved, (current === MISSING ? 0 : current) + rawValue);
          break;
        case '$addToSet': {
          const values = rawValue && typeof rawValue === 'object' && '$each' in rawValue
            ? rawValue.$each : [rawValue];
          if (!Array.isArray(values)) throw new TypeError('$addToSet $each expects an array');
          const array = current === MISSING ? [] : current;
          if (!Array.isArray(array)) throw new TypeError(`$addToSet target "${field}" is not an array`);
          const next = clone(array);
          for (const value of values) if (!next.some((entry) => equal(entry, value))) next.push(clone(value));
          setPath(updated, resolved, next);
          break;
        }
        case '$push': {
          const values = rawValue && typeof rawValue === 'object' && '$each' in rawValue
            ? rawValue.$each : [rawValue];
          if (!Array.isArray(values)) throw new TypeError('$push $each expects an array');
          const array = current === MISSING ? [] : current;
          if (!Array.isArray(array)) throw new TypeError(`$push target "${field}" is not an array`);
          setPath(updated, resolved, [...array, ...clone(values)]);
          break;
        }
        case '$pull': {
          const array = current === MISSING ? [] : current;
          if (!Array.isArray(array)) throw new TypeError(`$pull target "${field}" is not an array`);
          const next = array.filter((entry) => {
            if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) && !(rawValue instanceof Date)) {
              const keys = Object.keys(rawValue);
              if (keys.some((key) => key.startsWith('$'))) return !matchesField(entry, rawValue);
              if (entry && typeof entry === 'object') return !matches(entry, rawValue);
            }
            return !equal(entry, rawValue);
          });
          setPath(updated, resolved, next);
          break;
        }
        default:
          unsupported('update operator', operator);
      }
    }
  }
  return updated;
}

function upsertBase(filter) {
  const document = {};
  for (const [field, value] of Object.entries(filter || {})) {
    if (field.startsWith('$')) continue;
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
      && Object.keys(value).some((key) => key.startsWith('$'))) continue;
    setPath(document, field, value);
  }
  return document;
}

function canonical(value) {
  if (value === MISSING) return 'missing';
  return JSON.stringify(encode(value));
}

class Cursor {
  constructor(collection, filter, options = {}) {
    this.collection = collection;
    this.filter = filter || {};
    this.options = options;
    this.sortSpec = null;
    this.offset = 0;
    this.max = 0;
  }

  sort(spec) {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new TypeError('sort expects an object');
    this.sortSpec = spec;
    return this;
  }

  skip(amount) {
    if (!Number.isInteger(amount) || amount < 0) throw new TypeError('skip expects a non-negative integer');
    this.offset = amount;
    return this;
  }

  limit(amount) {
    if (!Number.isInteger(amount)) throw new TypeError('limit expects an integer');
    this.max = amount > 0 ? amount : 0;
    return this;
  }

  async toArray() {
    let rows = this.collection._readAll().filter((document) => matches(document, this.filter));
    if (this.sortSpec) rows = sortDocuments(rows, this.sortSpec);
    rows = rows.slice(this.offset, this.max ? this.offset + this.max : undefined);
    const project = this.options.projection;
    if (project) rows = rows.map((document) => projection(document, project));
    return rows;
  }
}

class AggregateCursor {
  constructor(collection, pipeline) {
    this.collection = collection;
    this.pipeline = pipeline;
  }

  async toArray() {
    let documents = this.collection._readAll();
    for (const stage of this.pipeline) {
      if (!stage || typeof stage !== 'object' || Array.isArray(stage) || Object.keys(stage).length !== 1) {
        throw new TypeError('Each aggregation stage must have exactly one operator');
      }
      const [operator, definition] = Object.entries(stage)[0];
      switch (operator) {
        case '$match':
          documents = documents.filter((document) => matches(document, definition));
          break;
        case '$group': {
          if (!definition || typeof definition !== 'object' || !Object.prototype.hasOwnProperty.call(definition, '_id')) {
            throw new TypeError('$group requires an _id expression');
          }
          const groups = new Map();
          for (const document of documents) {
            const id = expression(definition._id, document);
            const key = canonical(id);
            if (!groups.has(key)) {
              const group = { _id: id };
              for (const [field, accumulator] of Object.entries(definition)) {
                if (field === '_id') continue;
                if (!accumulator || typeof accumulator !== 'object' || Object.keys(accumulator).length !== 1
                  || !Object.prototype.hasOwnProperty.call(accumulator, '$sum')) {
                  unsupported('aggregation accumulator', Object.keys(accumulator || {}).join(', ') || field);
                }
                group[field] = 0;
              }
              groups.set(key, group);
            }
            const group = groups.get(key);
            for (const [field, accumulator] of Object.entries(definition)) {
              if (field === '_id') continue;
              const amount = expression(accumulator.$sum, document);
              if (amount !== MISSING && amount !== null && typeof amount !== 'number') {
                throw new TypeError(`$sum expression for "${field}" must resolve to a number`);
              }
              group[field] += typeof amount === 'number' ? amount : 0;
            }
          }
          documents = [...groups.values()];
          break;
        }
        case '$sort':
          documents = sortDocuments(documents, definition);
          break;
        case '$limit':
          if (!Number.isInteger(definition) || definition < 0) throw new TypeError('$limit expects a non-negative integer');
          documents = documents.slice(0, definition);
          break;
        default:
          unsupported('aggregation stage', operator);
      }
    }
    return documents;
  }
}

class Collection {
  constructor(database, name) {
    this.database = database;
    this.name = name;
  }

  _readAll() {
    return this.database.prepare('SELECT body FROM toro_documents WHERE collection_name = ?').all(this.name)
      .map((row) => decode(JSON.parse(row.body)));
  }

  _write(document) {
    this.database.prepare(
      'INSERT INTO toro_documents (collection_name, document_id, body) VALUES (?, ?, ?) '
      + 'ON CONFLICT(collection_name, document_id) DO UPDATE SET body = excluded.body',
    ).run(this.name, String(document._id), JSON.stringify(encode(document)));
  }

  _indexes() {
    return this.database.prepare('SELECT definition FROM toro_indexes WHERE collection_name = ?').all(this.name)
      .map((row) => JSON.parse(row.definition));
  }

  _checkUnique(document, exceptId = null) {
    const rows = this._readAll();
    for (const index of this._indexes()) {
      if (!index.unique) continue;
      const values = Object.keys(index.keys).map((field) => getPath(document, field));
      const wanted = canonical(values);
      for (const existing of rows) {
        if (String(existing._id) === String(exceptId)) continue;
        const indexed = Object.keys(index.keys).map((field) => getPath(existing, field));
        if (canonical(indexed) === wanted) {
          const fields = Object.keys(index.keys).join('_');
          const error = new Error(`Duplicate key for unique index "${index.name}" on ${this.name} (${fields})`);
          error.code = 11000;
          throw error;
        }
      }
    }
  }

  async createIndex(keys, options = {}) {
    if (!keys || typeof keys !== 'object' || Array.isArray(keys) || !Object.keys(keys).length) {
      throw new TypeError('createIndex expects a non-empty key object');
    }
    const unsupportedOption = Object.keys(options).find((key) => key !== 'unique' && key !== 'name');
    if (unsupportedOption) unsupported('createIndex option', unsupportedOption);
    for (const direction of Object.values(keys)) {
      if (direction !== 1 && direction !== -1) throw new TypeError('Index directions must be 1 or -1');
    }
    const name = options.name || Object.entries(keys).map(([field, direction]) => `${field}_${direction}`).join('_');
    const definition = { name, keys, unique: Boolean(options.unique) };
    const insert = this.database.prepare(
      'INSERT INTO toro_indexes (collection_name, index_name, definition) VALUES (?, ?, ?) '
      + 'ON CONFLICT(collection_name, index_name) DO UPDATE SET definition = excluded.definition',
    );
    const transaction = this.database.transaction(() => {
      insert.run(this.name, name, JSON.stringify(definition));
      if (definition.unique) {
        const documents = this._readAll();
        const seen = new Set();
        for (const document of documents) {
          const signature = canonical(Object.keys(keys).map((field) => getPath(document, field)));
          if (seen.has(signature)) {
            const error = new Error(`Cannot create unique index "${name}": duplicate values already exist`);
            error.code = 11000;
            throw error;
          }
          seen.add(signature);
        }
      }
    });
    transaction();
    return name;
  }

  find(filter = {}, options = {}) {
    const unsupportedOption = Object.keys(options).find((key) => key !== 'projection');
    if (unsupportedOption) unsupported('find option', unsupportedOption);
    return new Cursor(this, filter, options);
  }

  async findOne(filter = {}, options = {}) {
    return (await this.find(filter, options).limit(1).toArray())[0] || null;
  }

  async insertOne(document) {
    if (!document || typeof document !== 'object' || Array.isArray(document)) throw new TypeError('insertOne expects a document');
    const inserted = clone(document);
    if (inserted._id === undefined) inserted._id = randomUUID();
    this.database.transaction(() => {
      this._checkUnique(inserted);
      this._write(inserted);
    })();
    return { acknowledged: true, insertedId: inserted._id };
  }

  async updateOne(filter, update, options = {}) {
    return this._update(filter, update, options, false);
  }

  async updateMany(filter, update, options = {}) {
    return this._update(filter, update, options, true);
  }

  _update(filter, update, options, many) {
    const unsupportedOption = Object.keys(options).find((key) => key !== 'upsert');
    if (unsupportedOption) unsupported('update option', unsupportedOption);
    let matchedCount = 0;
    let modifiedCount = 0;
    let upsertedId = null;
    const transaction = this.database.transaction(() => {
      const documents = this._readAll().filter((document) => matches(document, filter));
      const selected = many ? documents : documents.slice(0, 1);
      for (const document of selected) {
        matchedCount += 1;
        const updated = updateDocument(document, update, filter);
        if (JSON.stringify(encode(document)) !== JSON.stringify(encode(updated))) {
          this._checkUnique(updated, document._id);
          this._write(updated);
          modifiedCount += 1;
        }
      }
      if (!matchedCount && options.upsert) {
        const base = upsertBase(filter);
        if (base._id === undefined) base._id = randomUUID();
        const inserted = updateDocument(base, update, filter, true);
        this._checkUnique(inserted);
        this._write(inserted);
        upsertedId = inserted._id;
      }
    });
    transaction();
    return {
      acknowledged: true,
      matchedCount,
      modifiedCount,
      upsertedCount: upsertedId === null ? 0 : 1,
      upsertedId,
    };
  }

  async findOneAndUpdate(filter, update, options = {}) {
    const unsupportedOption = Object.keys(options).find((key) => !['upsert', 'returnDocument', 'returnOriginal'].includes(key));
    if (unsupportedOption) unsupported('findOneAndUpdate option', unsupportedOption);
    if (options.returnDocument !== undefined && !['before', 'after'].includes(options.returnDocument)) {
      throw new TypeError('returnDocument must be "before" or "after"');
    }
    const wantAfter = options.returnDocument === 'after' || options.returnOriginal === false;
    let result = null;
    const transaction = this.database.transaction(() => {
      const before = this._readAll().find((document) => matches(document, filter));
      if (before) {
        const updated = updateDocument(before, update, filter);
        if (JSON.stringify(encode(before)) !== JSON.stringify(encode(updated))) {
          this._checkUnique(updated, before._id);
          this._write(updated);
        }
        result = clone(wantAfter ? updated : before);
      } else if (options.upsert) {
        const base = upsertBase(filter);
        if (base._id === undefined) base._id = randomUUID();
        const inserted = updateDocument(base, update, filter, true);
        this._checkUnique(inserted);
        this._write(inserted);
        result = wantAfter ? clone(inserted) : null;
      }
    });
    transaction();
    return result;
  }

  async deleteOne(filter = {}) {
    return this._delete(filter, false);
  }

  async deleteMany(filter = {}) {
    return this._delete(filter, true);
  }

  _delete(filter, many) {
    let deletedCount = 0;
    const transaction = this.database.transaction(() => {
      const matching = this._readAll().filter((document) => matches(document, filter));
      const selected = many ? matching : matching.slice(0, 1);
      const statement = this.database.prepare('DELETE FROM toro_documents WHERE collection_name = ? AND document_id = ?');
      for (const document of selected) deletedCount += statement.run(this.name, String(document._id)).changes;
    });
    transaction();
    return { acknowledged: true, deletedCount };
  }

  async countDocuments(filter = {}) {
    return this._readAll().filter((document) => matches(document, filter)).length;
  }

  aggregate(pipeline = []) {
    if (!Array.isArray(pipeline)) throw new TypeError('aggregate expects a pipeline array');
    return new AggregateCursor(this, pipeline);
  }
}

function openDatabase() {
  const configuredPath = process.env.TORO_SQLITE_PATH
    ? path.resolve(process.env.TORO_SQLITE_PATH)
    : path.resolve(__dirname, '..', '..', 'data', 'toro.sqlite');
  if (db) {
    if (dbPath !== configuredPath) throw new Error('Toro SQLite is already open at a different path; call close() before changing TORO_SQLITE_PATH');
    return db;
  }
  fs.mkdirSync(path.dirname(configuredPath), { recursive: true });
  db = new Database(configuredPath);
  dbPath = configuredPath;
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.exec(`
    CREATE TABLE IF NOT EXISTS toro_documents (
      collection_name TEXT NOT NULL,
      document_id TEXT NOT NULL,
      body TEXT NOT NULL,
      PRIMARY KEY (collection_name, document_id)
    );
    CREATE TABLE IF NOT EXISTS toro_indexes (
      collection_name TEXT NOT NULL,
      index_name TEXT NOT NULL,
      definition TEXT NOT NULL,
      PRIMARY KEY (collection_name, index_name)
    );
  `);
  return db;
}

async function connect() {
  const database = openDatabase();
  const indexes = [
    ['users', { userId: 1 }, { unique: true }],
    ['users', { totalXp: -1 }, {}],
    ['guildConfig', { guildId: 1 }, { unique: true }],
    ['userPrefixes', { userId: 1 }, { unique: true }],
    ['jailLogs', { guildId: 1, userId: 1 }, {}],
    ['alertLogs', { guildId: 1, userId: 1 }, {}],
    ['warnings', { guildId: 1, userId: 1 }, {}],
    ['inviteJoins', { guildId: 1, memberId: 1 }, { unique: true }],
    ['inviteJoins', { guildId: 1, inviterId: 1 }, {}],
    ['guildStats', { guildId: 1, userId: 1 }, { unique: true }],
    ['clans', { guildId: 1, clanId: 1 }, { unique: true }],
    ['clans', { guildId: 1, memberIds: 1 }, {}],
    ['profiles', { profileId: 1 }, { unique: true }],
    ['profileOwnership', { userId: 1, profileId: 1 }, { unique: true }],
  ];
  for (const [collectionName, keys, options] of indexes) {
    await new Collection(database, collectionName).createIndex(keys, options);
  }
  return getDb();
}

function getDb() {
  if (!db || !db.open) throw new Error('Toro SQLite is not connected yet - call connect() at startup first.');
  return {
    collection(name) {
      if (typeof name !== 'string' || !name) throw new TypeError('collection expects a name');
      return new Collection(db, name);
    },
  };
}

async function isConnected() {
  if (!db || !db.open) return false;
  try {
    return db.prepare('SELECT 1').get() !== undefined;
  } catch {
    return false;
  }
}

async function close() {
  if (db && db.open) db.close();
  db = null;
  dbPath = null;
}

module.exports = { connect, getDb, isConnected, close };
