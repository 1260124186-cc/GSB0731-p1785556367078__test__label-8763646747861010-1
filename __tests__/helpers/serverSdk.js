// Mock of `wx-server-sdk` for testing cloud functions
// (cloudfunctions/getQuestions, cloudfunctions/userRecord).
//
// The real SDK is a cloud-only dependency and is not installed; the cloud
// function modules do `const cloud = require('wx-server-sdk')` and capture
// `db = cloud.database()` / `_ = db.command` at require time. So this mock
// returns a *stable* singleton db backed by a shared, resettable store, and
// supports error injection to exercise the try/catch failure paths.
const wd = require("../../data/world-design.js");
const cc = require("../../data/chinese-craft.js");
const da = require("../../data/design-art.js");

const OR = "$or";
const EQ = "$eq";
const IN = "$in";
const ELEM_MATCH = "$elemMatch";
const REGEXP = "$regexp";
const PUSH = "$push";

function seedQuestions() {
  return [...wd.questions, ...cc.questions, ...da.questions].map((q, i) => ({
    ...q,
    _id: `q_${i}`
  }));
}

// Shared mutable state for the singleton SDK.
const state = {
  collections: {},
  openId: "openid-test",
  // When set to a truthy string, the next matching DB op throws. `errorOn`
  // can be "*" (any op) or a specific op name like "get" / "count" / "add".
  errorOn: null
};

function maybeThrow(op) {
  if (state.errorOn && (state.errorOn === "*" || state.errorOn === op)) {
    throw new Error("云数据库连接失败(mock)");
  }
}

// ---- condition matching -------------------------------------------------
function matchCondition(value, condition) {
  if (condition && typeof condition === "object" && condition.__op) {
    switch (condition.__op) {
      case REGEXP:
        return new RegExp(condition.regexp, condition.options || "").test(
          value == null ? "" : String(value)
        );
      case EQ:
        return value === condition.value;
      case IN:
        return Array.isArray(condition.values) && condition.values.includes(value);
      case ELEM_MATCH:
        return Array.isArray(value) && value.some(v => matchCondition(v, condition.value));
      default:
        return false;
    }
  }
  return value === condition;
}

// A where object may mix an $or combinator (spread into the object) with plain
// field conditions — e.g. { ...(_.or([...])), bookId, type }.
function matchWhere(doc, where) {
  return Object.keys(where).every(key => {
    if (key === "clauses") return true;
    if (key === "__op") {
      if (where.__op === OR) {
        return (where.clauses || []).some(c => matchWhere(doc, c));
      }
      return true;
    }
    return matchCondition(doc[key], where[key]);
  });
}

// ---- update value resolution (supports _.push) --------------------------
function applyUpdate(existing, data) {
  const next = { ...existing };
  Object.keys(data).forEach(key => {
    const val = data[key];
    if (val && typeof val === "object" && val.__op === PUSH) {
      const arr = Array.isArray(existing[key]) ? [...existing[key]] : [];
      arr.push(val.value);
      next[key] = arr;
    } else {
      next[key] = val;
    }
  });
  return next;
}

function createCollection(name) {
  if (!state.collections[name]) state.collections[name] = [];
  const docsRef = () => state.collections[name];

  function buildQuery(wheres) {
    let _skip = 0;
    let _limit = Infinity;
    const orders = [];

    const filtered = () => docsRef().filter(doc => wheres.every(w => matchWhere(doc, w)));

    const sorted = (rows) => {
      if (orders.length === 0) return rows;
      return [...rows].sort((a, b) => {
        for (const { field, dir } of orders) {
          const av = a[field];
          const bv = b[field];
          if (av === bv) continue;
          let cmp;
          if (typeof av === "number" && typeof bv === "number") {
            cmp = av - bv;
          } else {
            cmp = String(av) < String(bv) ? -1 : 1;
          }
          return dir === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    };

    const query = {
      where(w) {
        return buildQuery([...wheres, w]);
      },
      skip(n) {
        _skip = n;
        return query;
      },
      limit(n) {
        _limit = n;
        return query;
      },
      orderBy(field, dir) {
        orders.push({ field, dir: dir || "asc" });
        return query;
      },
      async get() {
        maybeThrow("get");
        const rows = sorted(filtered());
        const end = _limit === Infinity ? undefined : _skip + _limit;
        return { data: rows.slice(_skip, end).map(d => ({ ...d })) };
      },
      async count() {
        maybeThrow("count");
        return { total: filtered().length };
      }
    };
    return query;
  }

  const collection = buildQuery([]);

  collection.doc = (id) => ({
    async update({ data }) {
      maybeThrow("update");
      const rows = docsRef();
      const idx = rows.findIndex(d => d._id === id);
      if (idx === -1) throw new Error(`doc not found: ${id}`);
      rows[idx] = applyUpdate(rows[idx], data);
      return { stats: { updated: 1 } };
    },
    async get() {
      maybeThrow("get");
      const found = docsRef().find(d => d._id === id);
      if (!found) throw new Error(`doc not found: ${id}`);
      return { data: { ...found } };
    }
  });

  collection.add = async ({ data }) => {
    maybeThrow("add");
    const _id = data._id || `${name}_new_${docsRef().length}`;
    docsRef().push({ _id, ...data });
    return { _id };
  };

  return collection;
}

const command = {
  or: (clauses) => ({ __op: OR, clauses }),
  eq: (value) => ({ __op: EQ, value }),
  in: (values) => ({ __op: IN, values }),
  elemMatch: (value) => ({ __op: ELEM_MATCH, value }),
  push: (value) => ({ __op: PUSH, value })
};

const db = {
  command,
  RegExp: ({ regexp, options }) => ({ __op: REGEXP, regexp, options }),
  collection: (name) => createCollection(name)
};

const cloud = {
  DYNAMIC_CURRENT_ENV: "DYNAMIC_CURRENT_ENV",
  init: () => {},
  database: () => db,
  getWXContext: () => ({ OPENID: state.openId })
};

// Test controls (not part of the real SDK API).
cloud.__state = state;
cloud.__reset = () => {
  state.collections = { questions: seedQuestions(), user_records: [] };
  state.openId = "openid-test";
  state.errorOn = null;
};
cloud.__seedUserRecord = (record) => {
  const _id = record._id || `user_records_seed_${state.collections.user_records.length}`;
  state.collections.user_records.push({ _id, ...record });
  return _id;
};
cloud.__setOpenId = (openId) => {
  state.openId = openId;
};
cloud.__failNext = (op = "*") => {
  state.errorOn = op;
};
cloud.__userRecords = () => state.collections.user_records;
cloud.__questions = () => state.collections.questions;

// Initialize with a fresh seed.
cloud.__reset();

module.exports = cloud;
