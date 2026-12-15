(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.OutlineCoverageChecker = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ELEMENT_ORDER = ['purpose', 'method', 'result', 'conclusion'];

  const ELEMENT_META = {
    purpose: {
      key: 'purpose',
      label: '目的',
      enLabel: 'PURPOSE',
      description: '阐明研究背景缺口、写作目的或核心探讨问题',
      starters: [
        'This paper aims to investigate...',
        'The primary objective of this study is to examine...',
        'In order to address..., this study explores...',
      ],
      patterns: [
        /\bthis\s+(paper|study|research|article|report|work|essay)\s+(aims\s+to|seeks\s+to|intends\s+to|focuses\s+on|explores|investigates|examines|addresses|proposes|presents|discusses)\b/i,
        /\b(the\s+)?(main\s+|primary\s+)?(aim|purpose|objective|goal)\s+of\s+this\s+(study|paper|research|work|essay)\s+is\b/i,
        /\b(in\s+order\s+to|to\s+investigate|to\s+explore|to\s+examine|to\s+evaluate|to\s+address|to\s+bridge\s+the\s+gap)\b/i,
        /\b(we|this\s+study)\s+(set\s+out\s+to|attempt\s+to|propose\s+a)\b/i,
        /\b(here,?\s+)?(we|i)\s+(test|tested|examine|examined|investigate|investigated|explore|explored|assess|assessed|evaluate|evaluated|ask|asked|aim|aimed|synthesi[sz]e[sd]?)\b/i,
        /\bthis\s+(paper|study|research|article|report|work|essay|analysis|meta-analysis)\s+(examines?|explores?|investigates?|assesses?|evaluates?|analy[sz]es?|aims?|seeks?|sets?\s+out|reports?|presents?|proposes?|discusses?|argues?|synthesi[sz]es?)\b/i,
      ],
    },
    method: {
      key: 'method',
      label: '方法',
      enLabel: 'METHOD',
      description: '说明研究对象、数据来源、实验设计或分析手段',
      starters: [
        'Using data collected from..., we conducted...',
        'A comparative analysis / questionnaire survey was carried out to...',
        'Based on..., this study employs...',
      ],
      patterns: [
        /\b(by|through|via|using|utilizing|adopting|employing|based\s+on)\s+(a\s+|an\s+|the\s+)?(survey|questionnaire|experiment|interview|model|algorithm|framework|dataset|simulation|statistical\s+analysis|case\s+study|comparative\s+analysis|method|approach|technique|sample)\b/i,
        /\b(we|this\s+study|the\s+authors?|researchers?)\s+(conducted|carried\s+out|designed|developed|built|constructed|collected|analyzed|analysed|sampled|tested|implemented|applied|administered)\b/i,
        /\b(data|samples|experiments|participants|surveys|interviews)\s+(were|was)\s+(collected|conducted|analyzed|analysed|recruited|performed|examined)\b/i,
        /\b(methodology|experimental\s+design|research\s+design|sample\s+size)\b/i,
        /\b(we|i|the\s+authors?|researchers?)\s+(used|synthesi[sz]ed|reviewed|integrated|modell?ed|simulated|surveyed|measured|estimated|calculated|recruited|interviewed|tested)\b/i,
        /\b(an?|the)\s+(survey|questionnaire|interview|experiment|analysis|meta-analysis)\s+(was|were)\s+(conducted|carried\s+out|performed|administered|run)\b/i,
        /\b(data|information|samples?)\s+(were|was)\s+(collected|gathered|obtained|drawn)\b/i,
      ],
    },
    result: {
      key: 'result',
      label: '结果',
      enLabel: 'RESULT',
      description: '呈现核心数据发现、对比趋势或实证产出',
      starters: [
        'The results indicate that...',
        'Empirical findings reveal a significant correlation between...',
        'It was found that... increased by... compared with...',
      ],
      patterns: [
        /\b(the\s+)?(results?|findings?|data|experiments?|analysis|outcomes?)\s+(show|shows|showed|indicate|indicates|indicated|reveal|reveals|revealed|demonstrate|demonstrates|demonstrated|confirm|confirms|confirmed|illustrate|illustrates)\b/i,
        /\b(it\s+(is|was)\s+found\s+that|we\s+found\s+that|according\s+to\s+the\s+(results|findings|data))\b/i,
        /\b(significantly|notably|markedly|substantially|consistently)\s+(higher|lower|greater|smaller|increased|decreased|improved|reduced|outperformed|correlated|associated)\b/i,
        /(\b\d+(\.\d+)?\s*%|\bp\s*[<>=]\s*0\.\d+)/i,
        /\b(this|our|the)\s+(meta-analysis|analysis|survey|study|experiment|data|results?|findings?|assessment)\s+(suggest|suggests|suggested|show|shows|showed|reveal|reveals|revealed|indicate|indicates|indicated|demonstrate|demonstrates|demonstrated|found|finds)\b/i,
        /\b(we|i)\s+(found|find|observed|noted|revealed)\b/i,
        /\b(was|were)\s+(negatively|positively|significantly|strongly)\s+(correlated|associated|related|linked)\b/i,
        /\b(higher|lower|greater|larger|smaller|more|less)\b[^.]{0,40}\b(than|compared\s+with|compared\s+to)\b/i,
      ],
    },
    conclusion: {
      key: 'conclusion',
      label: '结论',
      enLabel: 'CONCLUSION',
      description: '总结核心观点、实践启示、局限性或未来建议',
      starters: [
        'In conclusion, these findings suggest that...',
        'Overall, this study highlights the importance of...',
        'Therefore, policymakers / educators should...',
      ],
      patterns: [
        /\b(in\s+conclusion|to\s+conclude|to\s+sum\s+up|in\s+summary|overall|taken\s+together|on\s+the\s+whole)\b/i,
        /\b(these|the|our)\s+(findings|results|study|work)\s+(suggest|suggests|imply|implies|highlight|highlights|underscore|underscores|shed\s+light\s+on|have\s+implications\s+for|pave\s+the\s+way\s+for)\b/i,
        /\b(therefore|thus|hence|consequently),?\s+(it\s+is|we|policymakers|educators|companies|organizations|future)\b/i,
        /\b(future|further)\s+(research|studies|work)\s+(should|could|may|needs\s+to)\b/i,
        /\b(it\s+is|we)\s+(recommend|recommended|suggested|essential|crucial|imperative)\s+(that|to)\b/i,
        /\b(will|would|could|may)\s+be\s+(critical|essential|crucial|key|important|needed|necessary|vital)\b/i,
        /\b(should|must|need\s+to)\s+(be\s+)?(focus|focusing|protect|protecting|prioriti[sz]e|pay|paying|reflect|reduce|reducing|establish|strengthen|develop|take)\b/i,
        /\b(these|the|our)\s+(findings|results|study|work|paper)\s+(provide|provides|offer|offers|pave|paves|lay|lays|highlight|highlights|underscore|underscores|shed|sheds)\b/i,
        /\b(concerning\s+associations|implications\s+for|design\s+implications|policy\s+implications)\b/i,
      ],
    },
  };

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for',
    'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after',
    'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under',
    'again', 'further', 'then', 'once', 'here', 'there', 'where', 'why', 'how', 'all', 'any',
    'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
    'own', 'same', 'so', 'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now', 'is',
    'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does',
    'did', 'doing', 'this', 'that', 'these', 'those', 'it', 'its', 'they', 'them', 'their',
    'we', 'our', 'you', 'your', 'he', 'she', 'his', 'her', 'as', 'of', 'paper', 'study',
    'research', 'results', 'findings', 'conclusion', 'method', 'aims', 'show', 'shows', 'using',
  ]);

  /**
   * 轻量化词干归一化（兼容复数、过去式、进行时、副词）
   */
  function normalizeToken(word) {
    let w = word.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (w.length <= 3) return w;
    if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
    if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
    if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('ly') && w.length > 4) return w.slice(0, -2);
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 4) return w.slice(0, -1);
    return w;
  }

  function extractKeywords(text) {
    if (!text) return [];
    const rawTokens = String(text).match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [];
    const seen = new Set();
    const keywords = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const lower = rawTokens[i].toLowerCase();
      if (STOPWORDS.has(lower)) continue;
      const stem = normalizeToken(lower);
      if (stem.length >= 3 && !STOPWORDS.has(stem) && !seen.has(stem)) {
        seen.add(stem);
        keywords.push({ raw: rawTokens[i], stem: stem });
      }
    }
    return keywords;
  }

  /**
   * 英文分句（保护常见学术缩写）
   */
  function splitSentences(text) {
    if (!text) return [];
    const protectedText = String(text)
      .replace(/\b(e\.g|i\.e|et al|Fig|Dr|Mr|Ms|Prof|vs|approx|etc)\./gi, '$1__DOT__')
      .replace(/(\d)\.(\d)/g, '$1__DOT__$2');

    return protectedText
      .split(/(?<=[.!?])\s+|\n+/)
      .map(function (s) {
        return s.replace(/__DOT__/g, '.').trim();
      })
      .filter(function (s) {
        return s.length > 0;
      });
  }

  /**
   * 判定单句匹配了哪些结构要素
   */
  function classifySentence(sentence) {
    const matched = [];
    for (let i = 0; i < ELEMENT_ORDER.length; i++) {
      const key = ELEMENT_ORDER[i];
      const rules = ELEMENT_META[key].patterns;
      for (let r = 0; r < rules.length; r++) {
        if (rules[r].test(sentence)) {
          matched.push(key);
          break;
        }
      }
    }
    return matched;
  }

  /**
   * 兼容多种「分段参考答案」数据结构：
   * 1) [{ key/element/type, label/title, text/en, zh, keywords }]
   * 2) { purpose: '...', method: '...', result: '...', conclusion: '...' }
   * 3) ['句子1', '句子2', '句子3', '句子4']
   */
  function normalizeReferenceSegments(rawRef) {
    if (!rawRef) return [];

    // 情况 2：按四要素键值存储的对象
    if (!Array.isArray(rawRef) && typeof rawRef === 'object') {
      return ELEMENT_ORDER.filter(function (k) {
        return Boolean(rawRef[k]);
      }).map(function (k, idx) {
        const val = rawRef[k];
        const text = typeof val === 'string' ? val : val.text || val.en || '';
        const zh = typeof val === 'object' ? val.zh || '' : '';
        return {
          index: idx,
          element: k,
          label: ELEMENT_META[k].label,
          text: text,
          zh: zh,
          keywords: extractKeywords(text),
        };
      });
    }

    if (!Array.isArray(rawRef)) return [];

    // 情况 1 & 3：数组形式
    return rawRef
      .map(function (item, idx) {
        if (typeof item === 'string') {
          const detected = classifySentence(item);
          const inferredElement =
            detected[0] || (rawRef.length === 4 ? ELEMENT_ORDER[idx] : 'purpose');
          return {
            index: idx,
            element: inferredElement,
            label: ELEMENT_META[inferredElement]
              ? ELEMENT_META[inferredElement].label
              : '要点 ' + (idx + 1),
            text: item,
            zh: '',
            keywords: extractKeywords(item),
          };
        }

        if (item && typeof item === 'object') {
          const text = item.text || item.en || item.content || '';
          const rawKey = (item.element || item.key || item.type || '').toLowerCase();
          const detected = classifySentence(text);
          const element = ELEMENT_META[rawKey]
            ? rawKey
            : detected[0] || (rawRef.length === 4 ? ELEMENT_ORDER[idx] : 'purpose');

          const customKeywords = Array.isArray(item.keywords)
            ? item.keywords.map(function (kw) {
                return { raw: kw, stem: normalizeToken(kw) };
              })
            : extractKeywords(text);

          return {
            index: idx,
            element: element,
            label: item.label || item.title || ELEMENT_META[element].label,
            text: text,
            zh: item.zh || item.translation || '',
            keywords: customKeywords,
          };
        }

        return null;
      })
      .filter(Boolean);
  }

  /**
   * 核心入口：对用户作答进行四要素自检，并与分段参考答案逐段对齐
   * @param {string} userText 用户提交的英文作答
   * @param {Array|Object} referenceSegments 已有的分段参考答案
   */
  function evaluateAnswerCoverage(userText, referenceSegments) {
    const cleanText = String(userText || '').trim();
    if (!cleanText) {
      return { ok: false, error: '作答内容为空，请输入英文后再进行要点自检' };
    }

    const sentences = splitSentences(cleanText);
    const englishWords = cleanText.match(/[A-Za-z]+/g) || [];
    if (englishWords.length < 8) {
      return { ok: false, error: '有效英文词数过少，请至少写出完整句子后再自检' };
    }

    // 1. 统计用户作答命中的四要素与对应例句
    const elementHits = {
      purpose: [],
      method: [],
      result: [],
      conclusion: [],
    };

    const firstAppearanceIndex = {};

    sentences.forEach(function (sent, idx) {
      const matched = classifySentence(sent);
      matched.forEach(function (el) {
        elementHits[el].push(sent);
        if (firstAppearanceIndex[el] === undefined) {
          firstAppearanceIndex[el] = idx;
        }
      });
    });

    const userStems = new Set(
      extractKeywords(cleanText).map(function (k) {
        return k.stem;
      })
    );

    // 2. 逐项评估四要素状态
    const elements = ELEMENT_ORDER.map(function (key) {
      const meta = ELEMENT_META[key];
      const hitSentences = elementHits[key];
      const present = hitSentences.length > 0;
      return {
        key: key,
        label: meta.label,
        enLabel: meta.enLabel,
        present: present,
        hitCount: hitSentences.length,
        matchedSentence: hitSentences[0] || null,
        description: meta.description,
        starters: meta.starters,
      };
    });

    const presentCount = elements.filter(function (e) {
      return e.present;
    }).length;
    const missingElements = elements.filter(function (e) {
      return !e.present;
    });

    // 3. 校验 IMRaD 逻辑顺序（目的 -> 方法 -> 结果 -> 结论）
    let lastPos = -1;
    let orderValid = true;
    for (let i = 0; i < ELEMENT_ORDER.length; i++) {
      const pos = firstAppearanceIndex[ELEMENT_ORDER[i]];
      if (pos !== undefined) {
        if (pos < lastPos) {
          orderValid = false;
          break;
        }
        lastPos = pos;
      }
    }

    // 4. 与已有的分段参考答案逐段对齐
    const normalizedRefs = normalizeReferenceSegments(referenceSegments);
    const segmentComparison = normalizedRefs.map(function (seg) {
      const hasStructure = elementHits[seg.element] && elementHits[seg.element].length > 0;
      const totalKw = seg.keywords.length;
      const matchedKeywords = [];
      const missedKeywords = [];

      seg.keywords.forEach(function (kw) {
        if (userStems.has(kw.stem)) {
          matchedKeywords.push(kw.raw);
        } else {
          missedKeywords.push(kw.raw);
        }
      });

      const kwRatio = totalKw > 0 ? matchedKeywords.length / totalKw : hasStructure ? 1 : 0;

      // 三档判定：covered（全覆盖） / partial（半覆盖） / missing（漏写）
      let status = 'missing';
      let statusLabel = '漏写要点';
      let tip = '未检测到「' + seg.label + '」标志句及核心信息，建议参考下方范文补全。';

      if (hasStructure && kwRatio >= 0.25) {
        status = 'covered';
        statusLabel = '已覆盖';
        tip = '结构标志句与核心信息均已覆盖。';
      } else if (hasStructure && kwRatio < 0.25) {
        status = 'partial';
        statusLabel = '缺细节词';
        tip =
          '写出了「' +
          seg.label +
          '」句式框架，但缺少题干核心词（如 ' +
          missedKeywords.slice(0, 3).join(', ') +
          '）。';
      } else if (!hasStructure && kwRatio >= 0.35) {
        status = 'partial';
        statusLabel = '缺标志句';
        tip =
          '提到了相关内容词，但缺少明确的「' +
          seg.label +
          '」功能标志句，阅卷时容易被忽略。';
      }

      return {
        index: seg.index,
        element: seg.element,
        label: seg.label,
        status: status,
        statusLabel: statusLabel,
        tip: tip,
        referenceText: seg.text,
        referenceZh: seg.zh,
        matchedKeywords: matchedKeywords,
        missedKeywords: missedKeywords.slice(0, 5),
        keywordRatioPct: Math.round(kwRatio * 100),
        starters: ELEMENT_META[seg.element] ? ELEMENT_META[seg.element].starters : [],
      };
    });

    // 5. 计算综合覆盖率评分（满分 100）
    const structureScore = (presentCount / 4) * 70;
    const avgKwScore =
      segmentComparison.length > 0
        ? (segmentComparison.reduce(function (sum, s) {
            return sum + s.keywordRatioPct;
          }, 0) /
            segmentComparison.length /
            100) *
          25
        : (presentCount / 4) * 25;
    const orderBonus = orderValid && presentCount >= 2 ? 5 : 0;
    const totalScore = Math.round(structureScore + avgKwScore + orderBonus);

    return {
      ok: true,
      score: totalScore,
      presentCount: presentCount,
      totalElements: 4,
      orderValid: orderValid,
      wordCount: englishWords.length,
      sentenceCount: sentences.length,
      elements: elements,
      missingElements: missingElements,
      segmentComparison: segmentComparison,
    };
  }

  return {
    ELEMENT_ORDER: ELEMENT_ORDER,
    ELEMENT_META: ELEMENT_META,
    splitSentences: splitSentences,
    classifySentence: classifySentence,
    normalizeReferenceSegments: normalizeReferenceSegments,
    evaluateAnswerCoverage: evaluateAnswerCoverage,
  };
});