// In-memory mock of wx.cloud.database() sufficient for utils/cloudApi.js.
// The questions collection is seeded with the *real* question bank (each doc
// given a synthetic _id) so cloud-path tests exercise the same data as local.
const wd = require("../../data/world-design.js");
const cc = require("../../data/chinese-craft.js");
const da = require("../../data/design-art.js");

const OR = "$or";
const EQ = "$eq";
const ELEM_MATCH = "$elemMatch";
const REGEXP = "$regexp";

function seedQuestions() {
  const all = [
    ...wd.questions,
    ...cc.questions,
    ...da.questions
  ];
  // Clone + add _id so we never mutate the real data modules.
  return all.map((q, i) => ({ ...q, _id: `doc_${i}` }));
}

// Evaluate a single field condition against a document value.
function matchCondition(value, condition) {
  if (condition && typeof condition === "object" && condition.__op) {
    switch (condition.__op) {
      case REGEXP: {
        const flags = condition.options || "";
        return new RegExp(condition.regexp, flags).test(value == null ? "" : String(value));
      }
      case EQ:
        return value === condition.value;
      case ELEM_MATCH:
        return Array.isArray(value) && value.some(v => matchCondition(v, condition.value));
      default:
        return false;
    }
  }
  // Plain value → equality.
  return value === condition;
}

// A where clause is either an OR combinator or a field-map (AND of fields).
function matchClause(doc, clause) {
  if (clause && clause.__op === OR) {
    return clause.clauses.some(c => matchClause(doc, c));
  }
  return Object.keys(clause).every(field => matchCondition(doc[field], clause[field]));
}

function createCollection(name, docs, flags) {
  function buildQuery(clauses) {
    let _skip = 0;
    let _limit = Infinity;
    let _orderField = null;
    let _orderDir = "asc";

    const maybeThrow = () => {
      if (flags && flags.failOps && flags.failOps.length > 0) {
        throw new Error("云端查询失败(mock)");
      }
    };

    const applyFilters = () => {
      let rows = docs.filter(doc => clauses.every(clause => matchClause(doc, clause)));
      if (_orderField) {
        rows = [...rows].sort((a, b) => {
          const av = a[_orderField] || 0;
          const bv = b[_orderField] || 0;
          return _orderDir === "desc" ? bv - av : av - bv;
        });
      }
      const end = _limit === Infinity ? undefined : _skip + _limit;
      return rows.slice(_skip, end);
    };

    const query = {
      where(clause) {
        return buildQuery([...clauses, clause]);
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
        _orderField = field;
        _orderDir = dir || "asc";
        return query;
      },
      async get() {
        maybeThrow();
        return { data: applyFilters().map(d => ({ ...d })) };
      },
      async count() {
        maybeThrow();
        const rows = docs.filter(doc => clauses.every(clause => matchClause(doc, clause)));
        return { total: rows.length };
      }
    };
    return query;
  }

  const collection = buildQuery([]);

  const docFails = () => flags && flags.failOps && flags.failOps.length > 0;

  collection.doc = (id) => ({
    async get() {
      if (docFails()) throw new Error("云端查询失败(mock)");
      const found = docs.find(d => d._id === id);
      if (!found) {
        throw new Error(`doc not found: ${id}`);
      }
      return { data: { ...found } };
    },
    async update({ data }) {
      if (docFails()) throw new Error("云端查询失败(mock)");
      const idx = docs.findIndex(d => d._id === id);
      if (idx === -1) {
        throw new Error(`doc not found: ${id}`);
      }
      docs[idx] = { ...docs[idx], ...data };
      return { stats: { updated: 1 } };
    }
  });

  collection.add = async ({ data }) => {
    if (docFails()) throw new Error("云端查询失败(mock)");
    const _id = data._id || `doc_new_${docs.length}`;
    docs.push({ _id, ...data });
    return { _id };
  };

  return collection;
}

function createCloudMock() {
  const collections = {
    questions: seedQuestions(),
    user_records: [],
    statistics: [{ _id: "global", totalQuestions: 97, source: "cloud-doc" }]
  };
  // When failOps is non-empty, query get()/count() calls throw so tests can
  // verify utils/cloudApi.js falls back to local data.
  const flags = { failOps: [] };

  const command = {
    or: (clauses) => ({ __op: OR, clauses }),
    eq: (value) => ({ __op: EQ, value }),
    elemMatch: (value) => ({ __op: ELEM_MATCH, value })
  };

  const database = () => ({
    command,
    RegExp: ({ regexp, options }) => ({ __op: REGEXP, regexp, options }),
    collection(name) {
      if (!collections[name]) {
        collections[name] = [];
      }
      return createCollection(name, collections[name], flags);
    }
  });

  return {
    database,
    __collections: collections,
    // Make every subsequent cloud query throw (simulate DB failure).
    __failAll() {
      flags.failOps = ["*"];
    },
    __recover() {
      flags.failOps = [];
    },
    __reset() {
      collections.questions = seedQuestions();
      collections.user_records = [];
      collections.statistics = [{ _id: "global", totalQuestions: 97, source: "cloud-doc" }];
      flags.failOps = [];
    }
  };
}

module.exports = { createCloudMock };
