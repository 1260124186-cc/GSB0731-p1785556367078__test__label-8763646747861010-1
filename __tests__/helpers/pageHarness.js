// Page harness: mini-program pages are registered via Page({...}). Our global
// Page() captures the options object; this helper turns those options into a
// usable page instance whose setData merges into `data` (like the real
// framework) and which can drive lifecycle methods (onLoad/onShow).
//
// Because setTimeout-based paging is used in some pages (questionList), we run
// tests with jest fake timers where needed; the harness itself stays sync.

const path = require("path");

// Clear the module cache for a page and re-require it so global.__pageOptions
// reflects that page's Page({...}) call. `pagePath` is given relative to the
// project root (e.g. "pages/search/search"), resolved here so callers don't
// depend on this helper's own location.
function loadPageOptions(pagePath) {
  const abs = path.join(__dirname, "..", "..", pagePath);
  const resolved = require.resolve(abs);
  delete require.cache[resolved];
  require(abs);
  return global.__pageOptions;
}

function createPage(pagePath) {
  const options = loadPageOptions(pagePath);

  // Deep-ish clone of the initial data so each page instance is independent.
  const initialData = JSON.parse(JSON.stringify(options.data || {}));

  const page = Object.assign({}, options);
  page.data = initialData;

  page.setData = function (patch) {
    Object.keys(patch).forEach(key => {
      page.data[key] = patch[key];
    });
  };

  return page;
}

module.exports = { createPage };
