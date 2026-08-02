// Centralized, verified facts about the real question bank. These numbers are
// derived from the actual data modules (see the assertions in
// data-integrity.test.js which re-verify them), so tests read against real
// data rather than a handful of fabricated rows.
const wd = require("../../data/world-design.js");
const cc = require("../../data/chinese-craft.js");
const da = require("../../data/design-art.js");

const BOOKS = {
  "world-design": { data: wd, count: 35, prefix: "wd_", title: "世界现代设计史", chapters: [1, 2, 3, 4, 5, 6, 7, 8] },
  "chinese-craft": { data: cc, count: 34, prefix: "cc_", title: "中国工艺美术史", chapters: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  "design-art": { data: da, count: 28, prefix: "da_", title: "设计艺术学概论", chapters: [1, 2, 3, 4, 5, 6] }
};

const TOTAL = 97;

const TYPES = { noun: 76, short: 14, essay: 7 };

const HIGH_FREQ_COUNT = 86; // examFrequency >= 4

const REQUIRED_FIELDS = [
  "id",
  "bookId",
  "chapter",
  "chapterName",
  "type",
  "difficulty",
  "question",
  "answer",
  "keywords",
  "relatedPeople",
  "year",
  "examFrequency"
];

const VALID_TYPES = ["noun", "short", "essay"];

function allQuestions() {
  return [...wd.questions, ...cc.questions, ...da.questions];
}

module.exports = {
  wd,
  cc,
  da,
  BOOKS,
  TOTAL,
  TYPES,
  HIGH_FREQ_COUNT,
  REQUIRED_FIELDS,
  VALID_TYPES,
  allQuestions
};
