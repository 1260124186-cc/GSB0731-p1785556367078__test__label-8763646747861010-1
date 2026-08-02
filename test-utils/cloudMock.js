function createInMemoryDb(initialCollections = {}) {
  const collections = {}

  function getCollection(name) {
    if (!collections[name]) {
      collections[name] = []
    }
    if (initialCollections[name]) {
      collections[name] = initialCollections[name].map((doc, idx) => ({
        _id: doc._id || `${name}_${String(idx + 1).padStart(4, '0')}`,
        ...doc
      }))
      delete initialCollections[name]
    }
    return collections[name]
  }

  const command = {
    or(conditions) {
      return { __cmd: 'or', conditions }
    },
    and(conditions) {
      return { __cmd: 'and', conditions }
    },
    eq(value) {
      return { __cmd: 'eq', value }
    },
    neq(value) {
      return { __cmd: 'neq', value }
    },
    in(values) {
      return { __cmd: 'in', values }
    },
    push(value) {
      return { __cmd: 'push', value }
    },
    elemMatch(inner) {
      return { __cmd: 'elemMatch', inner }
    }
  }

  function matchValue(fieldValue, matcher) {
    if (matcher && matcher.__cmd) {
      switch (matcher.__cmd) {
        case 'eq':
          return fieldValue === matcher.value
        case 'neq':
          return fieldValue !== matcher.value
        case 'in':
          return Array.isArray(fieldValue)
            ? fieldValue.some(v => matcher.values.includes(v))
            : matcher.values.includes(fieldValue)
        case 'elemMatch': {
          if (!Array.isArray(fieldValue)) return false
          const inner = matcher.inner
          if (inner && inner.__cmd === 'eq') {
            return fieldValue.includes(inner.value)
          }
          return false
        }
        default:
          return false
      }
    }
    if (matcher && matcher.__regex) {
      return new RegExp(matcher.regexp, matcher.options).test(String(fieldValue))
    }
    return fieldValue === matcher
  }

  function matchCondition(doc, condition) {
    if (!condition) return true
    if (condition.__cmd === 'or') {
      return condition.conditions.some(c => matchCondition(doc, c))
    }
    if (condition.__cmd === 'and') {
      return condition.conditions.every(c => matchCondition(doc, c))
    }
    return Object.entries(condition).every(([key, value]) => {
      if (value && typeof value === 'object' && '__cmd' in value) {
        if (value.__cmd === 'in' && Array.isArray(doc[key])) {
          return doc[key].some(v => value.values.includes(v))
        }
        return matchValue(doc[key], value)
      }
      if (value && value.__regex) {
        return matchValue(doc[key], value)
      }
      return doc[key] === value
    })
  }

  function applyUpdate(doc, data, commandApi) {
    Object.entries(data).forEach(([key, value]) => {
      if (value && value.__cmd === 'push') {
        doc[key] = [...(doc[key] || []), value.value]
      } else if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
        doc[key] = { ...(doc[key] || {}), ...value }
      } else {
        doc[key] = value
      }
    })
  }

  function createQuery(collectionName, initialWhere = []) {
    const wheres = [...initialWhere]
    let skipCount = 0
    let limitCount = Infinity
    const orderByFields = []
    const collection = getCollection(collectionName)

    const query = {
      where(condition) {
        wheres.push(condition)
        return query
      },
      skip(n) {
        skipCount = n
        return query
      },
      limit(n) {
        limitCount = n
        return query
      },
      orderBy(field, direction) {
        orderByFields.push({ field, direction })
        return query
      },
      async get() {
        let data = collection.filter(doc => wheres.every(w => matchCondition(doc, w)))
        if (orderByFields.length > 0) {
          data.sort((a, b) => {
            for (const { field, direction } of orderByFields) {
              if (a[field] === b[field]) continue
              const cmp = a[field] > b[field] ? 1 : -1
              return direction === 'desc' ? -cmp : cmp
            }
            return 0
          })
        }
        const total = data.length
        if (Number.isFinite(limitCount)) {
          data = data.slice(skipCount, skipCount + limitCount)
        } else if (skipCount > 0) {
          data = data.slice(skipCount)
        }
        return { data, total }
      },
      async count() {
        const data = collection.filter(doc => wheres.every(w => matchCondition(doc, w)))
        return { total: data.length }
      },
      async add({ data }) {
        const idx = collection.length + 1
        const _id = `${collectionName}_${String(idx).padStart(4, '0')}`
        const doc = { _id, ...data }
        collection.push(doc)
        return { _id }
      },
      doc(id) {
        return {
          async get() {
            const doc = collection.find(d => d._id === id)
            if (!doc) throw new Error(`document not found: ${id}`)
            return { data: doc }
          },
          async update({ data }) {
            const doc = collection.find(d => d._id === id)
            if (!doc) throw new Error(`document not found: ${id}`)
            applyUpdate(doc, data, command)
            return { updated: 1 }
          },
          async remove() {
            const idx = collection.findIndex(d => d._id === id)
            if (idx === -1) throw new Error(`document not found: ${id}`)
            collection.splice(idx, 1)
            return { removed: 1 }
          }
        }
      }
    }
    return query
  }

  return {
    collection: name => createQuery(name),
    command,
    RegExp: ({ regexp, options }) => ({ __regex: true, regexp, options }),
    _collections: collections,
    seed(name, docs) {
      collections[name] = docs.map((doc, idx) => ({
        _id: doc._id || `${name}_${String(idx + 1).padStart(4, '0')}`,
        ...doc
      }))
    }
  }
}

function installMockWxServerSdk(db, { openId = 'test-open-id' } = {}) {
  const mock = {
    init: jest.fn(),
    DYNAMIC_CURRENT_ENV: 'test-env',
    database: jest.fn(() => db),
    getWXContext: jest.fn(() => ({
      OPENID: openId,
      APPID: 'test-app-id',
      UNIONID: 'test-union-id'
    }))
  }

  jest.doMock('wx-server-sdk', () => mock, { virtual: true })
  return mock
}

module.exports = {
  createInMemoryDb,
  installMockWxServerSdk
}
