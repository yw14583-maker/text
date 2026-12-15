/* tests/run-all.js — 一键回归：语法引擎 + 声学引擎
 * 用法：node tests/run-all.js
 * 退出码非 0 表示有用例失败，便于接入 CI。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0, fail = 0;
const fails = [];
function check(name, ok, detail) {
  if (ok) { pass++; return; }
  fail++; fails.push(name + (detail ? '  → ' + detail : ''));
}

// ============================================================
// 1. 语法引擎
// ============================================================
function loadGrammar() {
  global.window = {};
  global.window.nlp = eval(read('text-pos.js'));
  [
    'grammar-checker/dictionaries/uncountables.js',
    'grammar-checker/dictionaries/prepositions.js',
    'grammar-checker/dictionaries/irregularities.js',
    'grammar-checker/core/tokenizer.js',
    'grammar-checker/core/protector.js',
    'grammar-checker/core/pipeline.js',
    'grammar-checker/rules/article.js',
    'grammar-checker/rules/tense.js',
    'grammar-rules.js'
  ].forEach(f => eval(read(f)));
  return global.window.GrammarRules;
}

const R = loadGrammar();
const ids = g => (Array.isArray(g) ? g.map(x => x.ruleId).join(',') : 'THROW');
const safe = t => { try { return R.runAll(t) || []; } catch (e) { return { err: e.message }; } };

// 1.1 参考范文零误报（红线）
const appjs = read('app.js');
const reD = /abstract:\s*"((?:[^"\\]|\\.)*)"/g;
const docs = [];
let m;
while ((m = reD.exec(appjs)) !== null) docs.push(m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
check('范文数量为 20', docs.length === 20, '实际 ' + docs.length);
docs.forEach((t, i) => {
  const g = safe(t);
  check('范文 Q' + (i + 1) + ' 零误报', Array.isArray(g) && g.length === 0, ids(g));
});

// 1.2 错误用例必须命中
const errCases = [
  ['ART', 'I bought a apple yesterday.'],
  ['ART', 'She gave me an advice about it.'],
  ['ART', 'The China is a large country.'],
  ['NOUN', 'She gave me two informations.'],
  ['NOUN', 'The paper provides many information.'],
  ['NOUN', 'These book are expensive.'],
  ['SVA', 'The students is late for the class.'],
  ['SVA', 'The United States are a large country.'],
  ['TEN', 'He has finished the work in 2019.'],
  ['VERB', 'I am agree with you.'],
  ['NF', 'He must to finish the work.'],
  ['COLL', 'It depends of the weather.'],
  ['CONF', 'I should of known that.'],
  ['PREP', 'We collected the data on the morning.'],
  ['PREP', 'In the other hand, the results differ.'],
  ['PUNC', 'The results were clear The model works well.'],
  ['PRON', 'Me and my friend went there.'],
  ['ADV', 'The model works good.'],
  ['CLA', 'The person which wrote it is a student.']
];
errCases.forEach(([want, s]) => {
  const g = safe(s);
  check('错误用例命中 ' + want + ' «' + s.slice(0, 28) + '»',
    Array.isArray(g) && g.some(x => x.ruleId.split('-')[0] === want), ids(g));
});

// 1.3 正确用例零误报
[
  'According to the data, prices rose sharply.',
  'A large number of participants were recruited.',
  'The results of the experiment are consistent with our expectations.',
  'These college students were interviewed in May.',
  'The meeting was held at 3 p.m. on Monday.',
  'The policy was introduced in 2019 and has been in effect for five years.',
  'The rapid growth of the city has brought both opportunities and challenges.',
  'Much depends on the outcome of the policy.'
].forEach(s => {
  const g = safe(s);
  check('正确句零误报 «' + s.slice(0, 28) + '»', Array.isArray(g) && g.length === 0, ids(g));
});

// 1.4 边界输入不抛异常
['', ' ', '...', '!!!!', 'Word '.repeat(300).trim(), '中文 English 混排 text.',
  'e.g. etc. Prof. Smith et al. 2019.', '数据 (n=300) [Fig. 1]; p<0.05.'].forEach(h => {
  check('边界输入不抛异常 ' + JSON.stringify(h.slice(0, 18)), Array.isArray(safe(h)));
});

// ============================================================
// 2. 声学引擎
// ============================================================
const E = require(path.join(ROOT, 'voice-deck-engine.js'));

function synth(segs, dur, sr, spikes) {
  sr = sr || 44100; spikes = spikes || [];
  const n = Math.floor(sr * dur), d = new Float32Array(n);
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  segs.forEach(([a, b]) => {
    for (let i = Math.floor(a * sr); i < Math.floor(b * sr) && i < n; i++) {
      const t = i / sr;
      const env = 0.55 + 0.35 * Math.sin(2 * Math.PI * 3.1 * t) * Math.sin(2 * Math.PI * 0.7 * t);
      d[i] = (rnd() * 2 - 1) * 0.30 * env;
    }
  });
  spikes.forEach(([a, len]) => {
    for (let i = Math.floor(a * sr); i < Math.min(n, Math.floor((a + len) * sr)); i++) d[i] = (rnd() * 2 - 1) * 0.99;
  });
  for (let i = 0; i < n; i++) d[i] += (rnd() * 2 - 1) * 0.0015;
  return d;
}

const base = E.analyzePcmSamples(synth([[0, 20], [21.2, 41], [41.35, 58]], 60), 44100);
check('声学：60s 可分析', base.ok === true, base.error);
check('声学：检测到长停顿区间', base.ok && base.longPauses.length >= 1,
  base.ok ? '区间数 ' + base.longPauses.length : '');
check('声学：分数在 1–10', base.ok && base.score >= 1 && base.score <= 10, base.ok ? base.score : '');
check('声学：连贯性档位 1–5', base.ok && base.coherenceTier >= 1 && base.coherenceTier <= 5, base.ok ? base.coherenceTier : '');

const spike = E.analyzePcmSamples(synth([[0, 20], [21.2, 41], [41.35, 58]], 60, 44100, [[59.0, 0.15]]), 44100);
check('声学：碰麦爆音不改变发声占比',
  spike.ok && base.ok && Math.abs(spike.metrics.speechRatioPct - base.metrics.speechRatioPct) <= 5,
  spike.ok ? spike.metrics.speechRatioPct + ' vs ' + base.metrics.speechRatioPct : spike.error);

const short = E.analyzePcmSamples(synth([[0, 20]], 20), 44100);
check('声学：20s 标记为时长不足', short.ok && short.isShort === true);
check('声学：静音返回明确错误', E.analyzePcmSamples(synth([], 5), 44100).ok === false);
check('声学：非法采样返回错误', E.analyzePcmSamples(null, 44100).ok === false &&
  E.analyzePcmSamples(new Float32Array(10), 0).ok === false);

const mem = (() => { const s = {}; return { getItem: k => s[k] || null, setItem: (k, v) => { s[k] = String(v); } }; })();
E.saveQuestionRecord(3, short, mem);
const rec2 = E.saveQuestionRecord(3, base, mem);
const hist = E.getQuestionHistory(3, mem);
check('历史：次数累加', rec2.historyCount === 2, String(rec2.historyCount));
check('历史：可算出与上次差值', rec2.delta && typeof rec2.delta.scoreDiff === 'number', JSON.stringify(rec2.delta));
check('历史：记录可读回', hist.records.length === 2 && hist.latest.score === base.score);

const fakeAudio = { readyState: 0, currentTime: 0, play: () => Promise.resolve(), addEventListener: (ev, fn) => fn() };
const nav = E.createPauseNavigator(fakeAudio, base.longPauses || []);
const jump = nav.jumpNext();
check('导航：跳到卡顿前 0.5s', jump && Math.abs(jump.seekSec - Math.max(0, base.longPauses[0].startSec - 0.5)) < 0.01,
  jump ? jump.seekSec + 's' : 'null');

// ============================================================
// 3. 摘要要点覆盖自检
// ============================================================
const C = require(path.join(ROOT, 'outline-coverage.js'));
const appSrc = read('app.js').replace(/\r\n/g, '\n');
function grab(a, b) { const i = appSrc.indexOf(a), j = appSrc.indexOf(b, i); return appSrc.slice(i, j); }
const qList = eval(grab('const questions = [', '];\n\n    // 参考范文分段').replace('const questions =', '') + '];');
const SEG = eval('(' + grab('const QUESTION_SEGMENTS = {', '};\n\n    // 从 directions').replace('const QUESTION_SEGMENTS =', '') + '})');
const L2E = { '目的': 'purpose', '方法': 'method', '结果': 'result', '结论': 'conclusion' };
function segsOf(q) {
  const zh = {};
  (q.directions || '').split('\n').forEach(l => { const m = l.trim().match(/^(背景|目的|方法|结果|结论)：\s*(.+)$/); if (m) zh[m[1]] = m[2]; });
  const out = [];
  (SEG[q.id] || []).forEach(seg => {
    let el = null; const z = [];
    String(seg[0]).split('/').forEach(k => { if (L2E[k] && !el) el = L2E[k]; if (zh[k]) z.push(k + '：' + zh[k]); });
    if (el) out.push({ element: el, text: seg[1], zh: z.join(' ') });
  });
  return out;
}
function covScore(r) {
  const cmp = r.segmentComparison || [], total = cmp.length || 1;
  const rows = cmp.map(s => { const kw = s.keywordRatioPct || 0; return { kw, st: kw >= 60 ? 'covered' : (kw >= 25 ? 'partial' : 'missing') }; });
  const covered = rows.filter(x => x.st === 'covered').length;
  const avgKw = rows.reduce((a, x) => a + x.kw, 0) / total;
  return { score: Math.round(70 * covered / total + 30 * avgKw / 100), covered, total };
}
qList.forEach(q => {
  const segs = segsOf(q);
  const r = C.evaluateAnswerCoverage(q.abstract, segs);
  check('要点自检：Q' + q.id + ' 范文满分', r.ok && covScore(r).score >= 90,
    r.ok ? covScore(r).score + ' 分 / 覆盖 ' + covScore(r).covered + '/' + covScore(r).total : r.error);
});
{
  const q1 = qList[0], segs = segsOf(q1);
  const noConc = segs.filter(x => x.element !== 'conclusion').map(x => x.text).join(' ');
  const r = C.evaluateAnswerCoverage(noConc, segs);
  const missLabels = r.ok ? r.segmentComparison.filter(x => x.status === 'missing' || (x.keywordRatioPct || 0) < 25).map(x => x.label) : [];
  check('要点自检：缺结论可识别', r.ok && missLabels.indexOf('结论') !== -1, missLabels.join(','));
  check('要点自检：空输入被拦截', C.evaluateAnswerCoverage('', segs).ok === false);
  check('要点自检：过短输入被拦截', C.evaluateAnswerCoverage('hi there', segs).ok === false);
}

// ============================================================
console.log('\n通过 ' + pass + ' 项，失败 ' + fail + ' 项');
if (fail) {
  console.log('\n失败明细：');
  fails.forEach(f => console.log('  ✗ ' + f));
  process.exit(1);
}
console.log('全部通过 ✓');
