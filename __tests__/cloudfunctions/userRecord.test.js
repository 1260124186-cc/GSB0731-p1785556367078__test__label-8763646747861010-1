const { createInMemoryDb, installMockWxServerSdk } = require('../../test-utils/cloudMock')

const worldDesign = require('../../data/world-design.js')

function loadCloudFunction(db, openId) {
  installMockWxServerSdk(db, { openId })
  let fn
  jest.isolateModules(() => {
    fn = require('../../cloudfunctions/userRecord/index.js')
  })
  return fn.main
}

describe('云函数 userRecord - 获取记录', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    main = loadCloudFunction(db, 'openid-1')
  })

  test('未知 action 返回失败', async () => {
    const res = await main({ action: 'unknown' })
    expect(res.success).toBe(false)
    expect(res.message).toBe('未知操作')
  })

  test('getRecord 无记录时自动创建默认记录', async () => {
    const res = await main({ action: 'getRecord' })
    expect(res.success).toBe(true)
    expect(res.data.openId).toBe('openid-1')
    expect(res.data.collectedQuestions).toEqual([])
    expect(res.data.viewedQuestions).toEqual([])
    expect(res.data.completedQuestions).toBe(0)
    expect(db._collections.user_records.length).toBe(1)
  })

  test('getRecord 重复调用不重复创建，返回已有记录', async () => {
    await main({ action: 'getRecord' })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    const res = await main({ action: 'getRecord' })
    expect(res.data.collectedQuestions).toEqual(['wd_noun_001'])
    expect(db._collections.user_records.length).toBe(1)
  })
})

describe('云函数 userRecord - 收藏', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    main = loadCloudFunction(db, 'openid-1')
  })

  test('addCollection 缺少 questionId 返回失败', async () => {
    const res = await main({ action: 'addCollection', params: {} })
    expect(res.success).toBe(false)
    expect(res.message).toMatch(/ID/)
  })

  test('addCollection 无用户记录时自动创建，并包含默认字段', async () => {
    const res = await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    expect(res.success).toBe(true)
    const record = db._collections.user_records[0]
    expect(record.openId).toBe('openid-1')
    expect(record.collectedQuestions).toEqual(['wd_noun_001'])
    expect(record.viewedQuestions).toEqual([])
    expect(record.dailyStudy).toEqual({})
  })

  test('addCollection 重复收藏不产生重复数据', async () => {
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    const record = db._collections.user_records[0]
    expect(record.collectedQuestions.filter(id => id === 'wd_noun_001')).toHaveLength(1)
  })

  test('removeCollection 缺少 questionId 返回失败', async () => {
    const res = await main({ action: 'removeCollection', params: {} })
    expect(res.success).toBe(false)
  })

  test('removeCollection 取消收藏后 id 被移除', async () => {
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_002' } })
    const res = await main({ action: 'removeCollection', params: { questionId: 'wd_noun_001' } })
    expect(res.success).toBe(true)
    const record = db._collections.user_records[0]
    expect(record.collectedQuestions).not.toContain('wd_noun_001')
    expect(record.collectedQuestions).toContain('wd_noun_002')
  })

  test('removeCollection 取消不存在的收藏仍返回成功（幂等）', async () => {
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    const res = await main({ action: 'removeCollection', params: { questionId: 'ghost' } })
    expect(res.success).toBe(true)
  })

  test('getCollections 返回收藏对应的题目详情，并支持分页', async () => {
    db.seed('questions', worldDesign.questions.slice(0, 10))
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_002' } })
    await main({ action: 'addCollection', params: { questionId: 'wd_noun_003' } })

    const res = await main({ action: 'getCollections', params: { skip: 0, limit: 2 } })
    expect(res.success).toBe(true)
    expect(res.total).toBe(3)
    expect(res.data).toHaveLength(2)

    const page2 = await main({ action: 'getCollections', params: { skip: 2, limit: 2 } })
    expect(page2.data).toHaveLength(1)
  })

  test('getCollections 无用户记录/空收藏时返回空数组', async () => {
    const r1 = await main({ action: 'getCollections' })
    expect(r1.success).toBe(true)
    expect(r1.data).toEqual([])
    expect(r1.total).toBe(0)

    await main({ action: 'getRecord' })
    const r2 = await main({ action: 'getCollections' })
    expect(r2.data).toEqual([])
  })
})

describe('云函数 userRecord - 浏览记录与跨日期统计', () => {
  let db
  let main
  let RealDate

  beforeEach(() => {
    db = createInMemoryDb()
    main = loadCloudFunction(db, 'openid-1')
    RealDate = Date
  })

  afterEach(() => {
    global.Date = RealDate
  })

  function mockToday(dateStr) {
    const d = new RealDate(dateStr + 'T08:00:00Z')
    const MockDate = class extends RealDate {
      constructor(...args) {
        if (args.length === 0) return d
        return new RealDate(...args)
      }
      static now() {
        return d.getTime()
      }
    }
    global.Date = MockDate
    return d
  }

  test('recordView 缺少 questionId 返回失败', async () => {
    const res = await main({ action: 'recordView', params: {} })
    expect(res.success).toBe(false)
    expect(res.message).toMatch(/ID/)
  })

  test('recordView 无用户记录时自动创建并写入浏览', async () => {
    mockToday('2026-08-01')
    const res = await main({ action: 'recordView', params: { questionId: 'wd_noun_001' } })
    expect(res.success).toBe(true)
    const record = db._collections.user_records[0]
    expect(record.viewedQuestions).toEqual(['wd_noun_001'])
    expect(record.completedQuestions).toBe(1)
    expect(record.dailyStudy).toEqual({ '2026-08-01': 1 })
    expect(record.lastStudyDate).toBe('2026-08-01')
  })

  test('recordView 重复浏览同一题不重复计数，但每日学习次数累加', async () => {
    mockToday('2026-08-01')
    await main({ action: 'recordView', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'recordView', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'recordView', params: { questionId: 'wd_noun_002' } })

    const record = db._collections.user_records[0]
    expect(record.viewedQuestions).toHaveLength(2)
    expect(record.completedQuestions).toBe(2)
    expect(record.dailyStudy['2026-08-01']).toBe(3)
  })

  test('跨日期浏览：不同日期 dailyStudy 分别计数，lastStudyDate 更新', async () => {
    mockToday('2026-07-30')
    await main({ action: 'recordView', params: { questionId: 'wd_noun_001' } })
    await main({ action: 'recordView', params: { questionId: 'wd_noun_002' } })

    mockToday('2026-08-01')
    await main({ action: 'recordView', params: { questionId: 'wd_noun_003' } })
    await main({ action: 'recordView', params: { questionId: 'wd_noun_001' } })

    const record = db._collections.user_records[0]
    expect(record.dailyStudy['2026-07-30']).toBe(2)
    expect(record.dailyStudy['2026-08-01']).toBe(2)
    expect(record.lastStudyDate).toBe('2026-08-01')
    expect(record.viewedQuestions).toHaveLength(3)
  })
})

describe('云函数 userRecord - syncRecord 与异常', () => {
  let db
  let main

  beforeEach(() => {
    db = createInMemoryDb()
    main = loadCloudFunction(db, 'openid-1')
  })

  test('syncRecord 新用户新增记录', async () => {
    const res = await main({
      action: 'syncRecord',
      params: {
        record: {
          collectedQuestions: ['wd_noun_001'],
          viewedQuestions: ['wd_noun_001'],
          completedQuestions: 1
        }
      }
    })
    expect(res.success).toBe(true)
    expect(db._collections.user_records[0].collectedQuestions).toEqual(['wd_noun_001'])
  })

  test('syncRecord 已有用户执行更新而非新增', async () => {
    await main({ action: 'getRecord' })
    const res = await main({
      action: 'syncRecord',
      params: { record: { completedQuestions: 5 } }
    })
    expect(res.success).toBe(true)
    expect(db._collections.user_records.length).toBe(1)
    expect(db._collections.user_records[0].completedQuestions).toBe(5)
  })

  test('数据库抛错时主函数捕获并返回失败', async () => {
    const brokenDb = {
      collection() {
        throw new Error('db down')
      }
    }
    const brokenMain = loadCloudFunction(brokenDb, 'openid-1')
    const res = await brokenMain({ action: 'getRecord' })
    expect(res.success).toBe(false)
    expect(res.message).toBe('db down')
  })
})
