const { createInMemoryDb, installMockWxServerSdk } = require('../../test-utils/cloudMock')

const worldDesign = require('../../data/world-design.js')
const chineseCraft = require('../../data/chinese-craft.js')
const designArt = require('../../data/design-art.js')

const ALL_QUESTIONS = [
  ...worldDesign.questions,
  ...chineseCraft.questions,
  ...designArt.questions
]

function loadCloudFunction(db, openId) {
  installMockWxServerSdk(db, { openId })
  let fn
  jest.isolateModules(() => {
    fn = require('../../cloudfunctions/getQuestions/index.js')
  })
  return fn.main
}

describe('云函数 getQuestions - 基础查询', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    db.seed('questions', ALL_QUESTIONS)
    main = loadCloudFunction(db)
  })

  test('未知 action 返回失败', async () => {
    const res = await main({ action: 'notExist' })
    expect(res.success).toBe(false)
    expect(res.message).toBe('未知操作')
  })

  test('getQuestions 默认返回前 20 条，total=97，hasMore=true', async () => {
    const res = await main({ action: 'getQuestions', params: {} })
    expect(res.success).toBe(true)
    expect(res.total).toBe(97)
    expect(res.data).toHaveLength(20)
    expect(res.hasMore).toBe(true)
  })

  test('getQuestions 按 bookId/type/chapter 组合过滤', async () => {
    const res = await main({
      action: 'getQuestions',
      params: { bookId: 'world-design', type: 'noun', chapter: 1, limit: 50 }
    })
    expect(res.success).toBe(true)
    expect(res.total).toBe(4)
    res.data.forEach(q => {
      expect(q.bookId).toBe('world-design')
      expect(q.type).toBe('noun')
      expect(q.chapter).toBe(1)
    })
  })

  test('getQuestions 按 examFrequency desc、id asc 排序', async () => {
    const res = await main({
      action: 'getQuestions',
      params: { bookId: 'world-design', limit: 100 }
    })
    for (let i = 1; i < res.data.length; i++) {
      const prev = res.data[i - 1]
      const cur = res.data[i]
      expect(prev.examFrequency).toBeGreaterThanOrEqual(cur.examFrequency)
      if (prev.examFrequency === cur.examFrequency) {
        expect(prev.id <= cur.id).toBe(true)
      }
    }
  })

  test('getQuestions 分页：skip/limit 切片不重不漏，最后一页 hasMore=false', async () => {
    const p1 = await main({ action: 'getQuestions', params: { skip: 0, limit: 50 } })
    const p2 = await main({ action: 'getQuestions', params: { skip: 50, limit: 50 } })
    expect(p1.data).toHaveLength(50)
    expect(p2.data).toHaveLength(47)
    expect(p2.hasMore).toBe(false)
    const ids = new Set([...p1.data.map(q => q.id), ...p2.data.map(q => q.id)])
    expect(ids.size).toBe(97)
  })

  test('getQuestions 对非法分页参数做防御（负数/超大 limit）', async () => {
    const negative = await main({ action: 'getQuestions', params: { skip: -10, limit: -5 } })
    expect(negative.success).toBe(false)
    expect(negative.message).toMatch(/分页|参数/)

    const tooLarge = await main({ action: 'getQuestions', params: { limit: 9999 } })
    expect(tooLarge.success).toBe(false)
    expect(tooLarge.message).toMatch(/分页|参数|limit/)
  })

  test('getQuestions 空数据集返回空数组', async () => {
    db.seed('questions', [])
    const res = await main({ action: 'getQuestions', params: {} })
    expect(res.success).toBe(true)
    expect(res.data).toEqual([])
    expect(res.total).toBe(0)
    expect(res.hasMore).toBe(false)
  })
})

describe('云函数 getQuestions - 搜索', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    db.seed('questions', ALL_QUESTIONS)
    main = loadCloudFunction(db)
  })

  test('searchQuestions 缺少 keyword 返回失败', async () => {
    const res = await main({ action: 'searchQuestions', params: {} })
    expect(res.success).toBe(false)
    expect(res.message).toMatch(/关键词/)
  })

  test('searchQuestions 能搜索题干/答案/keywords/relatedPeople', async () => {
    const r1 = await main({ action: 'searchQuestions', params: { keyword: '包豪斯', limit: 50 } })
    expect(r1.success).toBe(true)
    expect(r1.data.length).toBeGreaterThan(0)
    r1.data.forEach(q => {
      const text = `${q.question} ${q.answer} ${(q.keywords || []).join(' ')} ${(q.relatedPeople || []).join(' ')}`
      expect(text).toContain('包豪斯')
    })

    const r2 = await main({ action: 'searchQuestions', params: { keyword: '高迪' } })
    expect(r2.data.some(q => q.id === 'wd_noun_006')).toBe(true)

    const r3 = await main({ action: 'searchQuestions', params: { keyword: '密斯' } })
    expect(r3.data.length).toBeGreaterThan(0)
  })

  test('searchQuestions 大小写不敏感', async () => {
    const lower = await main({ action: 'searchQuestions', params: { keyword: 'design' } })
    const upper = await main({ action: 'searchQuestions', params: { keyword: 'DESIGN' } })
    expect(lower.data.length).toBe(upper.data.length)
    expect(lower.data.length).toBeGreaterThan(0)
  })

  test('searchQuestions 支持 bookId/type 过滤', async () => {
    const res = await main({
      action: 'searchQuestions',
      params: { keyword: '设计', bookId: 'design-art', type: 'essay', limit: 50 }
    })
    res.data.forEach(q => {
      expect(q.bookId).toBe('design-art')
      expect(q.type).toBe('essay')
    })
  })

  test('searchQuestions 分页时 total 返回命中总数而非当前页数量', async () => {
    const all = await main({ action: 'searchQuestions', params: { keyword: '设计', limit: 100 } })
    expect(all.success).toBe(true)
    expect(all.data.length).toBeGreaterThan(5)
    const paged = await main({ action: 'searchQuestions', params: { keyword: '设计', skip: 0, limit: 5 } })
    expect(paged.data).toHaveLength(5)
    expect(paged.total).toBe(all.data.length)
    expect(paged.total).toBeGreaterThan(5)
  })

  test('searchQuestions 无匹配返回空数组', async () => {
    const res = await main({ action: 'searchQuestions', params: { keyword: '不存在的关键词xyz123' } })
    expect(res.success).toBe(true)
    expect(res.data).toEqual([])
    expect(res.total).toBe(0)
  })
})

describe('云函数 getQuestions - 单题查询与统计', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    db.seed('questions', ALL_QUESTIONS)
    main = loadCloudFunction(db)
  })

  test('getQuestionById 缺少 questionId 时失败', async () => {
    const res = await main({ action: 'getQuestionById', params: {} })
    expect(res.success).toBe(false)
    expect(res.message).toMatch(/ID/)
  })

  test('getQuestionById 能查到真实题目', async () => {
    const res = await main({ action: 'getQuestionById', params: { questionId: 'wd_noun_012' } })
    expect(res.success).toBe(true)
    expect(res.data.id).toBe('wd_noun_012')
    expect(res.data.bookId).toBe('world-design')
  })

  test('getQuestionById 不存在的 ID 返回失败', async () => {
    const res = await main({ action: 'getQuestionById', params: { questionId: 'ghost_id' } })
    expect(res.success).toBe(false)
    expect(res.message).toMatch(/不存在/)
  })

  test('getStatistics 返回三本书题型统计，总计 97', async () => {
    const res = await main({ action: 'getStatistics' })
    expect(res.success).toBe(true)
    expect(res.data.total).toBe(97)
    expect(res.data.books['world-design']).toEqual({ total: 35, noun: 26, short: 6, essay: 3 })
    expect(res.data.books['chinese-craft']).toEqual({ total: 34, noun: 28, short: 4, essay: 2 })
    expect(res.data.books['design-art']).toEqual({ total: 28, noun: 22, short: 4, essay: 2 })
  })

  test('getHighFrequency 默认返回 10 道并按考频降序', async () => {
    const res = await main({ action: 'getHighFrequency', params: {} })
    expect(res.success).toBe(true)
    expect(res.data.length).toBeLessThanOrEqual(10)
    for (let i = 1; i < res.data.length; i++) {
      expect(res.data[i - 1].examFrequency).toBeGreaterThanOrEqual(res.data[i].examFrequency)
    }
  })

  test('getHighFrequency 支持 limit 和 bookId', async () => {
    const res = await main({ action: 'getHighFrequency', params: { limit: 5, bookId: 'design-art' } })
    expect(res.data).toHaveLength(5)
    res.data.forEach(q => expect(q.bookId).toBe('design-art'))
  })
})

describe('云函数 getQuestions - 批量导入与异常', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    db.seed('questions', ALL_QUESTIONS)
    main = loadCloudFunction(db)
  })

  test('batchImport 无效数据返回失败', async () => {
    const res = await main({ action: 'batchImport', params: { questions: null } })
    expect(res.success).toBe(false)
  })

  test('batchImport 新增/更新已有题目', async () => {
    const before = db._collections.questions.length
    const newQ = {
      id: 'wd_noun_999',
      bookId: 'world-design',
      type: 'noun',
      chapter: 1,
      question: '新增题目',
      answer: '答案',
      examFrequency: 1
    }
    const updated = { ...ALL_QUESTIONS[0], question: '已更新题目' }

    const res = await main({
      action: 'batchImport',
      params: { questions: [newQ, updated] }
    })
    expect(res.success).toBe(true)
    expect(res.data.success).toBe(2)
    expect(db._collections.questions.length).toBe(before + 1)
    const target = db._collections.questions.find(q => q.id === ALL_QUESTIONS[0].id)
    expect(target.question).toBe('已更新题目')
  })

  test('数据库抛错时主函数捕获并返回失败消息', async () => {
    const brokenDb = {
      collection() {
        throw new Error('connection lost')
      }
    }
    const brokenMain = loadCloudFunction(brokenDb)
    const res = await brokenMain({ action: 'getQuestions', params: {} })
    expect(res.success).toBe(false)
    expect(res.message).toBe('connection lost')
  })
})
