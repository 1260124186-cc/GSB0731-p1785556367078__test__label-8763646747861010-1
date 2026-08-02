const worldDesign = require('../data/world-design.js')
const chineseCraft = require('../data/chinese-craft.js')
const designArt = require('../data/design-art.js')

function createEmptyStudyRecord() {
  return {
    totalQuestions: 0,
    completedQuestions: 0,
    collectedQuestions: [],
    viewedQuestions: [],
    dailyStudy: {},
    lastStudyDate: ''
  }
}

const appInstance = {
  globalData: {
    studyRecord: createEmptyStudyRecord()
  }
}
global.getApp = () => appInstance

let api
beforeAll(() => {
  jest.isolateModules(() => {
    api = require('../utils/api.js')
  })
})

beforeEach(() => {
  appInstance.globalData.studyRecord = createEmptyStudyRecord()
})

const ALL_COUNT = worldDesign.questions.length + chineseCraft.questions.length + designArt.questions.length

describe('utils/api.js - 基础查询', () => {
  test('getAllQuestions 返回三本书全部题目，共 97 道', () => {
    const all = api.getAllQuestions()
    expect(Array.isArray(all)).toBe(true)
    expect(all.length).toBe(97)
  })

  test('getQuestionsByBook 按 bookId 正确返回各书题目', () => {
    expect(api.getQuestionsByBook('world-design')).toHaveLength(35)
    expect(api.getQuestionsByBook('chinese-craft')).toHaveLength(34)
    expect(api.getQuestionsByBook('design-art')).toHaveLength(28)
  })

  test('getQuestionsByBook 对未知 bookId 返回空数组', () => {
    expect(api.getQuestionsByBook('unknown-book')).toEqual([])
  })

  test('返回的每道题目 bookId 与查询一致', () => {
    ;['world-design', 'chinese-craft', 'design-art'].forEach(bookId => {
      api.getQuestionsByBook(bookId).forEach(q => {
        expect(q.bookId).toBe(bookId)
      })
    })
  })
})

describe('utils/api.js - 题型筛选', () => {
  test('getQuestionsByType 不传 type 返回整书题目', () => {
    expect(api.getQuestionsByType('world-design')).toHaveLength(35)
    expect(api.getQuestionsByType('chinese-craft', null)).toHaveLength(34)
  })

  test('getQuestionsByType 按 noun/short/essay 正确筛选', () => {
    expect(api.getQuestionsByType('world-design', 'noun')).toHaveLength(26)
    expect(api.getQuestionsByType('world-design', 'short')).toHaveLength(6)
    expect(api.getQuestionsByType('world-design', 'essay')).toHaveLength(3)

    expect(api.getQuestionsByType('chinese-craft', 'noun')).toHaveLength(28)
    expect(api.getQuestionsByType('chinese-craft', 'short')).toHaveLength(4)
    expect(api.getQuestionsByType('chinese-craft', 'essay')).toHaveLength(2)

    expect(api.getQuestionsByType('design-art', 'noun')).toHaveLength(22)
    expect(api.getQuestionsByType('design-art', 'short')).toHaveLength(4)
    expect(api.getQuestionsByType('design-art', 'essay')).toHaveLength(2)
  })

  test('筛选结果每道题 type 均匹配', () => {
    const result = api.getQuestionsByType('chinese-craft', 'essay')
    result.forEach(q => expect(q.type).toBe('essay'))
  })
})

describe('utils/api.js - 章节筛选', () => {
  test('getQuestionsByChapter 不传章节返回整书题目', () => {
    expect(api.getQuestionsByChapter('design-art')).toHaveLength(28)
  })

  test('按 chapter 编号正确筛选，且 chapterName 一致', () => {
    const ch1 = api.getQuestionsByChapter('world-design', 1)
    expect(ch1.length).toBeGreaterThan(0)
    ch1.forEach(q => {
      expect(q.chapter).toBe(1)
      expect(q.chapterName).toBe('现代设计的萌芽')
    })

    const ch6 = api.getQuestionsByChapter('chinese-craft', 6)
    expect(ch6.length).toBeGreaterThan(0)
    ch6.forEach(q => {
      expect(q.chapter).toBe(6)
      expect(q.chapterName).toBe('宋代的工艺美术')
    })
  })

  test('不存在的章节返回空数组', () => {
    expect(api.getQuestionsByChapter('world-design', 999)).toEqual([])
  })
})

describe('utils/api.js - 按 ID 查询题目', () => {
  test('能根据真实 ID 找到对应题目', () => {
    const q = api.getQuestionById('wd_noun_012')
    expect(q).not.toBeNull()
    expect(q.id).toBe('wd_noun_012')
    expect(q.bookId).toBe('world-design')
    expect(q.question).toContain('包豪斯')
  })

  test('能跨书查询中国工艺美术史题目', () => {
    const q = api.getQuestionById('cc_noun_022')
    expect(q).not.toBeNull()
    expect(q.bookId).toBe('chinese-craft')
    expect(q.question).toContain('元青花')
  })

  test('能跨书查询设计艺术学概论题目', () => {
    const q = api.getQuestionById('da_noun_011')
    expect(q).not.toBeNull()
    expect(q.bookId).toBe('design-art')
    expect(q.question).toContain('设计思维')
  })

  test('不存在的 ID 返回 null', () => {
    expect(api.getQuestionById('not_exist_999')).toBeNull()
  })
})

describe('utils/api.js - 关键词搜索', () => {
  test('搜索题干中的关键词能命中真实题目', () => {
    const results = api.searchQuestions('包豪斯')
    expect(results.length).toBeGreaterThan(0)
    results.forEach(q => {
      const text = `${q.question} ${q.answer}`
      expect(text.toLowerCase()).toContain('包豪斯')
    })
  })

  test('搜索答案中的关键词能命中题目', () => {
    const results = api.searchQuestions('MAYA原则')
    expect(results.length).toBeGreaterThan(0)
    expect(results.some(q => q.id === 'wd_noun_022')).toBe(true)
  })

  test('搜索 keywords 数组中的词能命中', () => {
    const results = api.searchQuestions('汝窑')
    expect(results.some(q => q.id === 'cc_noun_019')).toBe(true)
  })

  test('搜索 relatedPeople 中的人物名能命中', () => {
    const results = api.searchQuestions('高迪')
    expect(results.some(q => q.id === 'wd_noun_006')).toBe(true)
  })

  test('搜索 year 字段能命中', () => {
    const results = api.searchQuestions('1896')
    expect(results.some(q => q.id === 'da_noun_004' || q.id === 'da_noun_014')).toBe(true)
  })

  test('关键词大小写不敏感', () => {
    const lower = api.searchQuestions('bauhaus')
    const upper = api.searchQuestions('BAUHAUS')
    expect(lower.length).toBe(upper.length)
    expect(lower.length).toBeGreaterThan(0)
  })

  test('filters.bookId 能将搜索限定到某一本书', () => {
    const results = api.searchQuestions('设计', { bookId: 'design-art' })
    results.forEach(q => expect(q.bookId).toBe('design-art'))
  })

  test('filters.type 能将搜索限定到某一题型', () => {
    const results = api.searchQuestions('设计', { type: 'essay' })
    results.forEach(q => expect(q.type).toBe('essay'))
  })

  test('filters.bookId 为 all 时不做书目过滤', () => {
    const results = api.searchQuestions('设计', { bookId: 'all' })
    const bookIds = new Set(results.map(q => q.bookId))
    expect(bookIds.size).toBeGreaterThan(1)
  })

  test('filters.difficulty 按难度过滤', () => {
    const results = api.searchQuestions('', { difficulty: 3 })
    expect(results.length).toBeGreaterThan(0)
    results.forEach(q => expect(q.difficulty).toBe(3))
  })

  test('组合过滤：bookId + type + keyword 同时生效', () => {
    const results = api.searchQuestions('功能', {
      bookId: 'design-art',
      type: 'essay'
    })
    results.forEach(q => {
      expect(q.bookId).toBe('design-art')
      expect(q.type).toBe('essay')
      expect(`${q.question} ${q.answer}`).toContain('功能')
    })
  })

  test('无关键词且无过滤时返回全部题目', () => {
    expect(api.searchQuestions()).toHaveLength(ALL_COUNT)
    expect(api.searchQuestions('')).toHaveLength(ALL_COUNT)
  })

  test('搜索无匹配时返回空数组', () => {
    expect(api.searchQuestions('一个绝对不存在的关键词xyz123')).toEqual([])
  })
})

describe('utils/api.js - 随机与每日一题', () => {
  test('getDailyQuestion 返回一道真实题目且字段完整', () => {
    const q = api.getDailyQuestion()
    expect(q).toBeTruthy()
    expect(q.id).toBeTruthy()
    expect(q.bookId).toBeTruthy()
    expect(q.question).toBeTruthy()
    expect(q.answer).toBeTruthy()
  })

  test('同一天多次调用 getDailyQuestion 返回相同题目（确定性）', () => {
    const q1 = api.getDailyQuestion()
    const q2 = api.getDailyQuestion()
    expect(q1.id).toBe(q2.id)
  })

  test('getDailyQuestion 返回结果来自全部 97 道题中', () => {
    const allIds = new Set(api.getAllQuestions().map(q => q.id))
    const q = api.getDailyQuestion()
    expect(allIds.has(q.id)).toBe(true)
  })

  test('getRandomQuestions 默认返回 10 道题', () => {
    const randoms = api.getRandomQuestions()
    expect(randoms).toHaveLength(10)
  })

  test('getRandomQuestions 支持指定数量', () => {
    expect(api.getRandomQuestions(5)).toHaveLength(5)
  })

  test('getRandomQuestions 支持 bookId/type 过滤', () => {
    const result = api.getRandomQuestions(3, { bookId: 'world-design', type: 'noun' })
    result.forEach(q => {
      expect(q.bookId).toBe('world-design')
      expect(q.type).toBe('noun')
    })
  })

  test('getRandomQuestions 请求数超过总数时返回全部可用题', () => {
    const result = api.getRandomQuestions(999, { bookId: 'design-art', type: 'essay' })
    expect(result).toHaveLength(2)
  })
})

describe('utils/api.js - 考频排序', () => {
  test('getHighFrequencyQuestions 默认返回 20 道，且 examFrequency 均 >= 4', () => {
    const result = api.getHighFrequencyQuestions()
    expect(result.length).toBeLessThanOrEqual(20)
    expect(result.length).toBeGreaterThan(0)
    result.forEach(q => expect(q.examFrequency).toBeGreaterThanOrEqual(4))
  })

  test('getHighFrequencyQuestions 按 examFrequency 降序排列', () => {
    const result = api.getHighFrequencyQuestions(20)
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].examFrequency).toBeGreaterThanOrEqual(result[i].examFrequency)
    }
  })

  test('getHighFrequencyQuestions 支持自定义 count', () => {
    expect(api.getHighFrequencyQuestions(5)).toHaveLength(5)
    expect(api.getHighFrequencyQuestions(1)).toHaveLength(1)
  })

  test('考频最高的若干题目中包含真实高频题（包豪斯、工艺美术运动等）', () => {
    const top = api.getHighFrequencyQuestions(20).map(q => q.id)
    expect(top).toContain('wd_noun_012')
    expect(top).toContain('wd_noun_001')
  })
})

describe('utils/api.js - 本地存储工具', () => {
  beforeEach(() => {
    global.wx = {
      getStorageSync: jest.fn(),
      setStorageSync: jest.fn(),
      removeStorageSync: jest.fn()
    }
  })

  test('setStorage 调用 wx.setStorageSync', () => {
    api.setStorage('key', { a: 1 })
    expect(global.wx.setStorageSync).toHaveBeenCalledWith('key', { a: 1 })
  })

  test('getStorage 读取到值时返回该值', () => {
    global.wx.getStorageSync.mockReturnValue('hello')
    expect(api.getStorage('key')).toBe('hello')
  })

  test('getStorage 空字符串时返回默认值', () => {
    global.wx.getStorageSync.mockReturnValue('')
    expect(api.getStorage('key', 'def')).toBe('def')
  })

  test('removeStorage 调用 wx.removeStorageSync', () => {
    api.removeStorage('key')
    expect(global.wx.removeStorageSync).toHaveBeenCalledWith('key')
  })
})

describe('utils/api.js - 收藏与浏览记录', () => {
  beforeEach(() => {
    appInstance.globalData.studyRecord = {
      totalQuestions: 0,
      completedQuestions: 0,
      collectedQuestions: [],
      viewedQuestions: [],
      dailyStudy: {},
      lastStudyDate: ''
    }
  })

  test('getCollectedQuestions 返回收藏的真实题目（反序）', () => {
    appInstance.globalData.studyRecord.collectedQuestions = [
      'wd_noun_001',
      'cc_noun_015',
      'da_noun_001'
    ]
    const collected = api.getCollectedQuestions()
    expect(collected).toHaveLength(3)
    expect(collected[0].id).toBe('da_noun_001')
    expect(collected[2].id).toBe('wd_noun_001')
  })

  test('getCollectedQuestions 自动忽略已不存在的 ID', () => {
    appInstance.globalData.studyRecord.collectedQuestions = ['wd_noun_001', 'ghost_id']
    const collected = api.getCollectedQuestions()
    expect(collected).toHaveLength(1)
    expect(collected[0].id).toBe('wd_noun_001')
  })

  test('getViewedQuestions 返回浏览过的真实题目', () => {
    appInstance.globalData.studyRecord.viewedQuestions = ['cc_noun_001', 'cc_noun_002']
    const viewed = api.getViewedQuestions()
    expect(viewed).toHaveLength(2)
    expect(viewed.map(q => q.id)).toEqual(['cc_noun_001', 'cc_noun_002'])
  })
})

describe('utils/api.js - 学习统计', () => {
  beforeEach(() => {
    appInstance.globalData.studyRecord = {
      totalQuestions: 0,
      completedQuestions: 10,
      collectedQuestions: ['wd_noun_001', 'cc_noun_001'],
      viewedQuestions: [
        'wd_noun_001',
        'wd_noun_002',
        'wd_noun_003',
        'cc_noun_001',
        'cc_noun_002'
      ],
      dailyStudy: {
        '2026-07-30': 3,
        '2026-07-31': 5,
        '2026-08-01': 2
      },
      lastStudyDate: '2026-08-01'
    }
  })

  test('getStatistics 包含总题量 97', () => {
    const stats = api.getStatistics()
    expect(stats.totalQuestions).toBe(97)
  })

  test('getStatistics 返回收藏数、完成数、学习天数', () => {
    const RealDate = Date
    const today = new RealDate('2026-08-01T08:00:00Z')
    global.Date = class extends RealDate {
      constructor(...args) {
        if (args.length === 0) return today
        return new RealDate(...args)
      }
      static now() {
        return today.getTime()
      }
    }

    const stats = api.getStatistics()
    expect(stats.completedQuestions).toBe(10)
    expect(stats.collectedCount).toBe(2)
    expect(stats.studyDays).toBe(3)
    expect(stats.todayCount).toBe(2)

    global.Date = RealDate
  })

  test('getStatistics 返回三本书的统计，总数正确', () => {
    const stats = api.getStatistics()
    expect(stats.bookStats).toHaveLength(3)

    const wd = stats.bookStats.find(b => b.bookId === 'world-design')
    const cc = stats.bookStats.find(b => b.bookId === 'chinese-craft')
    const da = stats.bookStats.find(b => b.bookId === 'design-art')

    expect(wd.total).toBe(35)
    expect(cc.total).toBe(34)
    expect(da.total).toBe(28)
    expect(wd.completed).toBe(3)
    expect(cc.completed).toBe(2)
    expect(da.completed).toBe(0)
    expect(wd.title).toBe('世界现代设计史')
  })
})
