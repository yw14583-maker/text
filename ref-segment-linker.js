(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RefSegmentLinker = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * 渲染分段参考答案手风琴列表（默认折叠，支持按段落独立展开）
   * @param {HTMLElement|string} container 目标容器元素或选择器
   * @param {Array} segmentComparison 来自 evaluateAnswerCoverage().segmentComparison
   * @param {Object} options { defaultOpenMissing: boolean }
   */
  function renderSegmentedReference(container, segmentComparison, options) {
    const host =
      typeof container === 'string' ? document.querySelector(container) : container;
    if (!host || !Array.isArray(segmentComparison)) return;

    const opts = Object.assign({ defaultOpenMissing: false }, options || {});

    const html = segmentComparison
      .map(function (seg) {
        const isMissing = seg.status === 'missing';
        const isPartial = seg.status === 'partial';
        const openAttr =
          opts.defaultOpenMissing && (isMissing || isPartial) ? ' open' : '';
        const statusClass = 'ref-seg-' + seg.status;
        const badgeText = isMissing
          ? '漏写要点'
          : isPartial
          ? '待补充'
          : '已覆盖';

        const kwHtml =
          seg.missedKeywords && seg.missedKeywords.length
            ? '<div class="ref-kw-row"><span class="ref-kw-label">建议补入词：</span>' +
              seg.missedKeywords
                .map(function (w) {
                  return '<code class="ref-kw-chip">' + escapeHtml(w) + '</code>';
                })
                .join('') +
              '</div>'
            : '';

        const zhHtml = seg.referenceZh
          ? '<div class="ref-seg-zh">' + escapeHtml(seg.referenceZh) + '</div>'
          : '';

        return (
          '<details class="ref-seg-acc ' +
          statusClass +
          '" data-ref-idx="' +
          seg.index +
          '" data-ref-element="' +
          escapeHtml(seg.element) +
          '"' +
          openAttr +
          '>' +
          '  <summary class="ref-seg-summary">' +
          '    <span class="ref-seg-left">' +
          '      <span class="ref-seg-num">0' +
          (seg.index + 1) +
          '</span>' +
          '      <span class="ref-seg-title">' +
          escapeHtml(seg.label) +
          '</span>' +
          '    </span>' +
          '    <span class="ref-seg-right">' +
          '      <span class="ref-seg-status">' +
          badgeText +
          '</span>' +
          '      <span class="ref-seg-arrow" aria-hidden="true">▸</span>' +
          '    </span>' +
          '  </summary>' +
          '  <div class="ref-seg-body">' +
          '    <p class="ref-seg-en">' +
          escapeHtml(seg.referenceText) +
          '</p>' +
          zhHtml +
          kwHtml +
          '  </div>' +
          '</details>'
        );
      })
      .join('');

    host.innerHTML =
      '<div class="ref-acc-wrapper" data-ref-root>' +
      '  <div class="ref-acc-header">' +
      '    <span>SEGMENTED MODEL ANSWER // 分段参考范文</span>' +
      '    <button type="button" class="ref-toggle-all-btn" data-ref-toggle-all>全部展开</button>' +
      '  </div>' +
      html +
      '</div>';

    // 绑定“全部展开 / 全部收起”
    const toggleAllBtn = host.querySelector('[data-ref-toggle-all]');
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', function () {
        const items = Array.from(host.querySelectorAll('details.ref-seg-acc'));
        const hasClosed = items.some(function (d) {
          return !d.open;
        });
        items.forEach(function (d) {
          d.open = hasClosed;
        });
        toggleAllBtn.textContent = hasClosed ? '全部收起' : '全部展开';
      });
    }
  }

  /**
   * 通用展开并定位函数：兼容 <details>、[hidden]、.collapsed、aria-expanded 等任意折叠结构
   * @param {Object} query { index?: number, element?: string }
   * @returns {boolean} 是否成功找到并展开目标段落
   */
  function expandAndFocusSegment(query) {
    let target = null;

    if (query && query.index !== undefined && query.index !== null) {
      target = document.querySelector('[data-ref-idx="' + query.index + '"]');
    }
    if (!target && query && query.element) {
      target = document.querySelector('[data-ref-element="' + query.element + '"]');
    }
    if (!target) return false;

    // 1. 逐级向上展开所有外层折叠容器（例如整篇范文外层包了一层 <details> 或 [hidden]）
    let parent = target.parentElement;
    while (parent && parent !== document.body) {
      if (parent.tagName === 'DETAILS' && !parent.open) {
        parent.open = true;
      }
      if (parent.hidden) {
        parent.hidden = false;
      }
      if (
        parent.classList.contains('is-collapsed') ||
        parent.classList.contains('collapsed') ||
        parent.classList.contains('hidden')
      ) {
        parent.classList.remove('is-collapsed', 'collapsed', 'hidden');
      }
      parent = parent.parentElement;
    }

    // 2. 展开目标段落本身
    if (target.tagName === 'DETAILS') {
      target.open = true;
    } else {
      const innerDetails = target.querySelector('details');
      if (innerDetails) innerDetails.open = true;
    }

    if (target.hidden) target.hidden = false;
    target.classList.remove('is-collapsed', 'collapsed');

    // 兼容自定义按钮 + 内容区折叠写法
    const triggerBtn = target.querySelector('[aria-expanded="false"]');
    if (triggerBtn) {
      triggerBtn.setAttribute('aria-expanded', 'true');
      triggerBtn.click();
    }
    const foldedBody = target.querySelector(
      '[hidden], .is-collapsed, .collapsed, .ref-seg-body'
    );
    if (foldedBody) {
      foldedBody.hidden = false;
      foldedBody.classList.remove('is-collapsed', 'collapsed');
    }

    // 3. 平滑滚动到视口中央并触发安全橙脉冲高亮
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.remove('ref-segment-pulse');
    void target.offsetWidth; // 强制重排以重新触发 CSS 动画
    target.classList.add('ref-segment-pulse');

    return true;
  }

  /**
   * 渲染「要点覆盖自检」面板，并将所有遗漏项与分段范文绑定点击联动
   */
  function renderLinkedCoverageReport(reportContainer, evaluationResult, options) {
    const box =
      typeof reportContainer === 'string'
        ? document.querySelector(reportContainer)
        : reportContainer;
    if (!box) return;

    const opts = Object.assign(
      {
        refContainer: null, // 若传入分段范文容器，自动一起渲染分段手风琴
        defaultOpenMissing: false,
      },
      options || {}
    );

    box.hidden = false;
    if (!evaluationResult || !evaluationResult.ok) {
      box.innerHTML =
        '<div class="cov-error-msg">⚠ ' +
        escapeHtml((evaluationResult && evaluationResult.error) || '自检失败') +
        '</div>';
      return;
    }

    // 如果提供了分段范文挂载点，同步渲染分段手风琴
    if (opts.refContainer && evaluationResult.segmentComparison.length) {
      renderSegmentedReference(opts.refContainer, evaluationResult.segmentComparison, {
        defaultOpenMissing: opts.defaultOpenMissing,
      });
    }

    // 建立 element -> segmentIndex 映射，让顶部四要素格也能直接跳转到对应段落
    const elementToIdx = {};
    evaluationResult.segmentComparison.forEach(function (seg) {
      if (elementToIdx[seg.element] === undefined) {
        elementToIdx[seg.element] = seg.index;
      }
    });

    // 1. 顶部四要素 LED 矩阵（缺失项可直接点击展开对应范文段落）
    const matrixHtml = evaluationResult.elements
      .map(function (el) {
        const isMiss = !el.present;
        const targetIdx = elementToIdx[el.key];
        const clickableAttr =
          isMiss
            ? ' role="button" tabindex="0" data-link-element="' +
              escapeHtml(el.key) +
              '"' +
              (targetIdx !== undefined ? ' data-link-idx="' + targetIdx + '"' : '') +
              ' title="点击展开「' +
              escapeHtml(el.label) +
              '」对应范文段落"'
            : '';

        return (
          '<div class="cov-cell ' +
          (isMiss ? 'is-miss is-clickable' : 'is-hit') +
          '"' +
          clickableAttr +
          '>' +
          '  <span class="cov-cell-en">' +
          escapeHtml(el.enLabel) +
          '</span>' +
          '  <span class="cov-cell-zh">' +
          escapeHtml(el.label) +
          '</span>' +
          '  <span class="cov-cell-tag">' +
          (isMiss ? '○ 缺失 ↗' : '● 已覆盖') +
          '</span>' +
          '</div>'
        );
      })
      .join('');

    // 2. 分段诊断卡（点击遗漏/待补充卡片或按钮，直接展开下方对应分段范文）
    const segCardsHtml = evaluationResult.segmentComparison
      .map(function (seg) {
        const needExpand = seg.status !== 'covered';
        const clickableCardAttr = needExpand
          ? ' data-link-idx="' +
            seg.index +
            '" data-link-element="' +
            escapeHtml(seg.element) +
            '"'
          : '';

        const actionBar = needExpand
          ? '<div class="cov-seg-actions">' +
            '  <button type="button" class="cov-expand-ref-btn" data-link-idx="' +
            seg.index +
            '" data-link-element="' +
            escapeHtml(seg.element) +
            '">展开第 0' +
            (seg.index + 1) +
            ' 段范文（' +
            escapeHtml(seg.label) +
            '） ↓</button>' +
            '</div>' +
            // 兜底内联抽屉：万一外部没有挂载分段范文 DOM，点击时在卡片内直接展开该段范文
            '<div class="cov-inline-fallback" hidden>' +
            '  <div class="cov-fallback-label">对应分段范文（' +
            escapeHtml(seg.label) +
            '）：</div>' +
            '  <div class="cov-fallback-en">' +
            escapeHtml(seg.referenceText) +
            '</div>' +
            (seg.referenceZh
              ? '<div class="cov-fallback-zh">' + escapeHtml(seg.referenceZh) + '</div>'
              : '') +
            '</div>'
          : '';

        return (
          '<div class="cov-seg-item status-' +
          seg.status +
          (needExpand ? ' is-clickable' : '') +
          '"' +
          clickableCardAttr +
          '>' +
          '  <div class="cov-seg-top">' +
          '    <strong>0' +
          (seg.index + 1) +
          ' · ' +
          escapeHtml(seg.label) +
          '</strong>' +
          '    <span class="cov-seg-badge">' +
          escapeHtml(seg.statusLabel) +
          ' · 关键词 ' +
          seg.keywordRatioPct +
          '%</span>' +
          '  </div>' +
          '  <div class="cov-seg-tip">' +
          escapeHtml(seg.tip) +
          '</div>' +
          actionBar +
          '</div>'
        );
      })
      .join('');

    box.innerHTML =
      '<div class="cov-header">' +
      '  <span class="cov-title">OUTLINE COVERAGE // 遗漏要点与范文联动</span>' +
      '  <span class="cov-score">' +
      evaluationResult.presentCount +
      '/4 要素 · 覆盖度 ' +
      evaluationResult.score +
      '%</span>' +
      '</div>' +
      '<div class="cov-matrix">' +
      matrixHtml +
      '</div>' +
      '<div class="cov-seg-list">' +
      segCardsHtml +
      '</div>';

    // 3. 统一事件委托：点击顶部缺失格 / 缺失诊断卡 / 展开按钮，直接展开对应段落
    box.onclick = function (e) {
      const trigger = e.target.closest('[data-link-idx], [data-link-element]');
      if (!trigger || !box.contains(trigger)) return;

      const idxAttr = trigger.getAttribute('data-link-idx');
      const elAttr = trigger.getAttribute('data-link-element');
      const query = {
        index: idxAttr !== null ? Number(idxAttr) : undefined,
        element: elAttr || undefined,
      };

      // 高亮当前点击的缺失标签
      box.querySelectorAll('.is-active-link').forEach(function (node) {
        node.classList.remove('is-active-link');
      });
      trigger.classList.add('is-active-link');

      const expanded = expandAndFocusSegment(query);

      // 若页面上未找到外部对应段落 DOM，则展开卡片内置的兜底范文抽屉
      if (!expanded) {
        const card = trigger.closest('.cov-seg-item');
        const fallback = card && card.querySelector('.cov-inline-fallback');
        if (fallback) {
          fallback.hidden = !fallback.hidden;
        }
      }
    };
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    renderSegmentedReference: renderSegmentedReference,
    expandAndFocusSegment: expandAndFocusSegment,
    renderLinkedCoverageReport: renderLinkedCoverageReport,
  };
});