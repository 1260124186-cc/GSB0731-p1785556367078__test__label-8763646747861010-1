const path = require("path");

function createMockWxServerSDK(initialData = {}) {
  const collections = {};

  Object.keys(initialData).forEach(name => {
    collections[name] = initialData[name].map((doc, idx) => ({
      _id: `mock_${name}_${idx}`,
      ...doc
    }));
  });

  const command = {
    or: jest.fn(conditions => ({ __op: "or", conditions })),
    and: jest.fn(conditions => ({ __op: "and", conditions })),
    elemMatch: jest.fn(expr => ({ __op: "elemMatch", expr })),
    eq: jest.fn(val => ({ __op: "eq", val })),
    neq: jest.fn(val => ({ __op: "neq", val })),
    gt: jest.fn(val => ({ __op: "gt", val })),
    gte: jest.fn(val => ({ __op: "gte", val })),
    lt: jest.fn(val => ({ __op: "lt", val })),
    lte: jest.fn(val => ({ __op: "lte", val })),
    in: jest.fn(arr => ({ __op: "in", val: arr })),
    nin: jest.fn(arr => ({ __op: "nin", val: arr })),
    push: jest.fn(val => ({ __op: "push", val })),
    pop: jest.fn(),
    shift: jest.fn(),
    unshift: jest.fn(val => ({ __op: "unshift", val })),
    set: jest.fn(val => ({ __op: "set", val })),
    inc: jest.fn(val => ({ __op: "inc", val }))
  };

  function matchesQuery(doc, query) {
    return Object.keys(query).every(key => {
      const cond = query[key];

      if (cond && cond.__op === "or") {
        return cond.conditions.some(subCond => matchesQuery(doc, subCond));
      }
      if (cond && cond.__op === "and") {
        return cond.conditions.every(subCond => matchesQuery(doc, subCond));
      }
      if (cond && cond.__op === "elemMatch") {
        const expr = cond.expr;
        const arr = doc[key];
        if (!Array.isArray(arr)) return false;
        if (expr && expr.__op === "eq") {
          return arr.some(v => v === expr.val);
        }
        return arr.includes(expr);
      }
      if (cond && cond.__op === "eq") {
        return doc[key] === cond.val;
      }
      if (cond && cond.__op === "in") {
        return Array.isArray(cond.val) && cond.val.includes(doc[key]);
      }
      if (cond && cond.__op === "regexp") {
        const regex = new RegExp(cond.regexp, cond.options || "");
        return regex.test(String(doc[key] || ""));
      }
      if (cond && cond.__regexp) {
        const regex = new RegExp(cond.__regexp, cond.__options || "");
        return regex.test(String(doc[key] || ""));
      }

      if (cond && typeof cond === "object" && !(cond instanceof Date)) {
        if (cond.__op) return true;
      }

      return doc[key] === cond;
    });
  }

  function applyUpdate(doc, updateData) {
    const updated = { ...doc };
    Object.keys(updateData).forEach(key => {
      const val = updateData[key];
      if (val && val.__op === "push") {
        updated[key] = [...(updated[key] || []), val.val];
      } else if (val && val.__op === "inc") {
        updated[key] = (updated[key] || 0) + val.val;
      } else if (val && val.__op === "set") {
        updated[key] = val.val;
      } else {
        updated[key] = val;
      }
    });
    return updated;
  }

  function createChainable(collectionName) {
    if (!collections[collectionName]) {
      collections[collectionName] = [];
    }

    let filtered = [...collections[collectionName]];
    let skipCount = 0;
    let limitCount = null;
    const orderByFields = [];

    function applyOrdering(arr) {
      if (orderByFields.length === 0) return arr;
      return [...arr].sort((a, b) => {
        for (const { field, order } of orderByFields) {
          let cmp = 0;
          if (a[field] < b[field]) cmp = -1;
          else if (a[field] > b[field]) cmp = 1;
          if (cmp !== 0) return order === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    }

    const chain = {
      where: jest.fn(query => {
        if (!query) {
          filtered = [...collections[collectionName]];
          return chain;
        }

        const orConditions = query.__op === "or" ? query.conditions : null;
        const andFields = Object.keys(query).filter(
          k => k !== "__op" && k !== "conditions"
        );

        filtered = collections[collectionName].filter(doc => {
          let orMatch = true;
          if (orConditions) {
            orMatch = orConditions.some(cond => matchesQuery(doc, cond));
          }

          const andQuery = {};
          andFields.forEach(key => {
            andQuery[key] = query[key];
          });
          const andMatch = andFields.length === 0 || matchesQuery(doc, andQuery);

          return orMatch && andMatch;
        });
        return chain;
      }),
      skip: jest.fn(n => {
        skipCount = n;
        return chain;
      }),
      limit: jest.fn(n => {
        limitCount = n;
        return chain;
      }),
      orderBy: jest.fn((field, order) => {
        orderByFields.push({ field, order });
        filtered = applyOrdering(filtered);
        return chain;
      }),
      get: jest.fn(async () => {
        let result = filtered.slice(skipCount);
        if (limitCount !== null) {
          result = result.slice(0, limitCount);
        }
        return { data: result };
      }),
      count: jest.fn(async () => ({ total: filtered.length })),
      add: jest.fn(async ({ data }) => {
        const _id = `mock_${collectionName}_${collections[collectionName].length}_${Date.now()}`;
        const newDoc = { _id, ...data };
        collections[collectionName].push(newDoc);
        filtered = [...collections[collectionName]];
        return { _id };
      }),
      doc: jest.fn(id => {
        const docRef = {
          get: jest.fn(async () => {
            const found = collections[collectionName].find(d => d._id === id);
            if (!found) {
              const err = new Error("document not exists");
              err.errCode = -1;
              throw err;
            }
            return { data: found };
          }),
          update: jest.fn(async ({ data }) => {
            const idx = collections[collectionName].findIndex(d => d._id === id);
            if (idx >= 0) {
              collections[collectionName][idx] = applyUpdate(
                collections[collectionName][idx],
                data
              );
              filtered = [...collections[collectionName]];
            }
            return { stats: { updated: 1 } };
          }),
          remove: jest.fn(async () => {
            const idx = collections[collectionName].findIndex(d => d._id === id);
            if (idx >= 0) {
              collections[collectionName].splice(idx, 1);
              filtered = [...collections[collectionName]];
            }
            return { stats: { removed: 1 } };
          })
        };
        return docRef;
      }),
      remove: jest.fn(async () => {
        const toRemove = filtered.slice(skipCount, limitCount ? skipCount + limitCount : undefined);
        const ids = new Set(toRemove.map(d => d._id));
        const before = collections[collectionName].length;
        collections[collectionName] = collections[collectionName].filter(
          d => !ids.has(d._id)
        );
        return { stats: { removed: before - collections[collectionName].length } };
      })
    };

    return chain;
  }

  const db = {
    command,
    RegExp: jest.fn(({ regexp, options }) => ({ __regexp: regexp, __options: options })),
    collection: jest.fn(name => createChainable(name)),
    serverDate: jest.fn(() => new Date())
  };

  const sdk = {
    DYNAMIC_CURRENT_ENV: "dyn-env",
    init: jest.fn(),
    database: jest.fn(() => db),
    getWXContext: jest.fn(() => ({
      OPENID: "test_openid_001",
      APPID: "test_appid",
      UNIONID: "test_unionid"
    })),
    _collections: collections,
    _db: db,
    _command: command,
    setWXContext(overrides) {
      sdk.getWXContext = jest.fn(() => ({
        OPENID: "test_openid_001",
        APPID: "test_appid",
        UNIONID: "test_unionid",
        ...overrides
      }));
    }
  };

  return sdk;
}

function loadCloudFunction(funcPath, sdk) {
  jest.resetModules();
  jest.doMock("wx-server-sdk", () => sdk, { virtual: true });
  const mod = require(path.resolve(__dirname, "../../", funcPath));
  return mod;
}

async function callCloudFunction(funcPath, event, sdk) {
  const sdkInstance = sdk || createMockWxServerSDK();
  const mod = loadCloudFunction(funcPath, sdkInstance);
  const result = await mod.main(event || {}, {});
  return { result, sdk: sdkInstance };
}

module.exports = {
  createMockWxServerSDK,
  loadCloudFunction,
  callCloudFunction
};
