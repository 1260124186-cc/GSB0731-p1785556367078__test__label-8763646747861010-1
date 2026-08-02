const worldDesignData = require('../data/world-design.js')
const chineseCraftData = require('../data/chinese-craft.js')
const designArtData = require('../data/design-art.js')

async function initCloudDatabase() {
  const app = getApp()
  
  if (!app.globalData.cloudReady) {
    console.error('云开发环境未初始化')
    return { success: false, message: '云开发环境未初始化' }
  }

  const db = wx.cloud.database()

  const allQuestions = [
    ...(worldDesignData.questions || []),
    ...(chineseCraftData.questions || []),
    ...(designArtData.questions || [])
  ]

  console.log(`准备导入 ${allQuestions.length} 道题目...`)

  wx.showLoading({ title: '导入题库中...' })

  const results = {
    success: 0,
    failed: 0,
    skipped: 0,
    errors: []
  }

  const batchSize = 20
  const batches = Math.ceil(allQuestions.length / batchSize)

  for (let i = 0; i < batches; i++) {
    const start = i * batchSize
    const end = Math.min(start + batchSize, allQuestions.length)
    const batch = allQuestions.slice(start, end)

    wx.showLoading({
      title: `导入中 ${end}/${allQuestions.length}`
    })

    for (const question of batch) {
      try {

        const existing = await db.collection('questions')
          .where({ id: question.id })
          .get()

        if (existing.data.length > 0) {
          results.skipped++
          continue
        }

        await db.collection('questions').add({
          data: {
            ...question,
            createTime: new Date(),
            updateTime: new Date()
          }
        })
        results.success++
      } catch (error) {
        results.failed++
        results.errors.push({
          id: question.id,
          error: error.message
        })
      }
    }

    await sleep(100)
  }

  wx.hideLoading()

  await updateStatistics(db)

  console.log('导入完成:', results)
  
  wx.showToast({
    title: `导入完成：${results.success}条`,
    icon: 'success'
  })

  return { success: true, data: results }
}

async function updateStatistics(db) {
  const books = ['world-design', 'chinese-craft', 'design-art']
  const types = ['noun', 'short', 'essay']

  const stats = {
    id: 'global',
    total: 0,
    books: {},
    updateTime: new Date()
  }

  for (const bookId of books) {
    stats.books[bookId] = { total: 0 }

    for (const type of types) {
      const result = await db.collection('questions')
        .where({ bookId, type })
        .count()

      stats.books[bookId][type] = result.total
      stats.books[bookId].total += result.total
    }

    stats.total += stats.books[bookId].total
  }

  try {
    const existing = await db.collection('statistics').doc('global').get()
    await db.collection('statistics').doc('global').update({ data: stats })
  } catch {
    await db.collection('statistics').add({ data: stats })
  }

  return stats
}

async function clearCloudQuestions() {
  const app = getApp()
  
  if (!app.globalData.cloudReady) {
    return { success: false, message: '云开发环境未初始化' }
  }

  const db = wx.cloud.database()
  const MAX_LIMIT = 100

  const countResult = await db.collection('questions').count()
  const total = countResult.total

  if (total === 0) {
    return { success: true, message: '题库已为空' }
  }

  const confirmed = await showConfirm(
    '警告',
    `确定要删除云端 ${total} 道题目吗？此操作不可恢复！`
  )

  if (!confirmed) {
    return { success: false, message: '用户取消' }
  }

  wx.showLoading({ title: '删除中...' })

  let deleted = 0
  const batches = Math.ceil(total / MAX_LIMIT)

  for (let i = 0; i < batches; i++) {
    const result = await db.collection('questions')
      .limit(MAX_LIMIT)
      .get()

    for (const item of result.data) {
      try {
        await db.collection('questions').doc(item._id).remove()
        deleted++
      } catch (error) {
        console.error('删除失败:', item.id, error)
      }
    }

    wx.showLoading({ title: `删除中 ${deleted}/${total}` })
  }

  wx.hideLoading()
  wx.showToast({ title: `已删除 ${deleted} 条`, icon: 'success' })

  return { success: true, deleted }
}

async function checkCloudStatus() {
  const app = getApp()
  
  if (!app.globalData.cloudReady) {
    return {
      available: false,
      message: '云开发环境未初始化'
    }
  }

  try {
    const db = wx.cloud.database()
    const result = await db.collection('questions').count()

    return {
      available: true,
      questionCount: result.total,
      message: `云数据库可用，共 ${result.total} 道题目`
    }
  } catch (error) {
    return {
      available: false,
      message: `云数据库连接失败: ${error.message}`
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function showConfirm(title, content) {
  return new Promise(resolve => {
    wx.showModal({
      title,
      content,
      success: res => resolve(res.confirm)
    })
  })
}

module.exports = {
  initCloudDatabase,
  clearCloudQuestions,
  checkCloudStatus,
  updateStatistics
}
