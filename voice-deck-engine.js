(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.VoiceDeckEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'voice_deck_cet3_records_v1';
  const MAX_RECORDS_PER_QUESTION = 10;
  let sharedAudioCtx = null;

  function unlockAudioContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(function () {});
    }
    return sharedAudioCtx;
  }

  function decodeAudioSafe(ctx, arrayBuffer) {
    return new Promise(function (resolve, reject) {
      const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && typeof p.then === 'function') {
        p.then(resolve).catch(reject);
      }
    });
  }

  function percentile(sortedArr, p) {
    if (!sortedArr.length) return 0;
    const idx = Math.min(
      sortedArr.length - 1,
      Math.max(0, Math.floor((sortedArr.length - 1) * p))
    );
    return sortedArr[idx];
  }

  /**
   * 纯计算核心：接收单声道 Float32Array 与采样率，浏览器和 Node 均可直接调用
   */
  function analyzePcmSamples(mono, sampleRate, options) {
    const opts = Object.assign(
      {
        targetDurationSec: 60,
        minValidDurationSec: 45,
        frameMs: 20,
        hangoverFrames: 7, // 140ms 尾音平滑，过滤清辅音闭塞
        minPauseMs: 300,
        longPauseMs: 1000,
      },
      options || {}
    );

    if (!mono || !mono.length || !sampleRate || sampleRate <= 0) {
      return { ok: false, error: '音频采样数据无效' };
    }

    const totalSec = mono.length / sampleRate;
    const frameSize = Math.max(1, Math.floor((sampleRate * opts.frameMs) / 1000));
    const frameCount = Math.floor(mono.length / frameSize);

    if (frameCount < 5) {
      return { ok: false, error: '录音时长过短，无法分析' };
    }

    // 1. 分帧 RMS
    const rms = new Float32Array(frameCount);
    for (let f = 0; f < frameCount; f++) {
      const start = f * frameSize;
      let sumSq = 0;
      for (let i = 0; i < frameSize; i++) {
        const s = mono[start + i];
        sumSq += s * s;
      }
      rms[f] = Math.sqrt(sumSq / frameSize);
    }

    // 2. 自适应双分位阈值（P98 防碰机身/喷麦脉冲）
    const sortedRms = Array.from(rms).sort(function (a, b) {
      return a - b;
    });
    const noiseFloor = percentile(sortedRms, 0.12);
    const robustPeak = percentile(sortedRms, 0.98);

    if (robustPeak < 0.008) {
      return { ok: false, error: '未检测到有效人声，请检查麦克风权限或距离' };
    }

    const threshold = Math.max(noiseFloor * 2.4, robustPeak * 0.12, 0.006);

    // 3. 带 Hangover 的 VAD
    const isSpeech = new Uint8Array(frameCount);
    let hangover = 0;
    for (let f = 0; f < frameCount; f++) {
      if (rms[f] >= threshold) {
        isSpeech[f] = 1;
        hangover = opts.hangoverFrames;
      } else if (hangover > 0) {
        isSpeech[f] = 1;
        hangover--;
      } else {
        isSpeech[f] = 0;
      }
    }

    // 4. 统计有效发声与起止边界
    let speechFrames = 0;
    let firstSpeechFrame = -1;
    let lastSpeechFrame = -1;
    const speechRmsValues = [];

    for (let f = 0; f < frameCount; f++) {
      if (isSpeech[f]) {
        speechFrames++;
        if (firstSpeechFrame === -1) firstSpeechFrame = f;
        lastSpeechFrame = f;
        speechRmsValues.push(rms[f]);
      }
    }

    if (firstSpeechFrame === -1 || speechFrames < 10) {
      return { ok: false, error: '未检测到连续有效人声' };
    }

    const effectiveSec = (speechFrames * opts.frameMs) / 1000;
    const speechRatio = effectiveSec / totalSec;
    const onsetDelaySec = (firstSpeechFrame * opts.frameMs) / 1000;

    // 5. 提取所有停顿与 >=1.0s 长停顿的精确时间区间
    const pausesMs = [];
    const longPauses = [];
    let silentStartFrame = -1;

    for (let f = firstSpeechFrame; f <= lastSpeechFrame; f++) {
      if (!isSpeech[f]) {
        if (silentStartFrame === -1) silentStartFrame = f;
      } else if (silentStartFrame !== -1) {
        const silentFrames = f - silentStartFrame;
        const durationMs = silentFrames * opts.frameMs;
        if (durationMs >= opts.minPauseMs) {
          pausesMs.push(durationMs);
          if (durationMs >= opts.longPauseMs) {
            longPauses.push({
              startSec: Number(((silentStartFrame * opts.frameMs) / 1000).toFixed(2)),
              endSec: Number(((f * opts.frameMs) / 1000).toFixed(2)),
              durationSec: Number((durationMs / 1000).toFixed(2)),
            });
          }
        }
        silentStartFrame = -1;
      }
    }

    const pauseCount = pausesMs.length;
    const longPauseCount = longPauses.length;
    const maxPauseSec = pausesMs.length ? Math.max.apply(null, pausesMs) / 1000 : 0;
    const avgPauseSec = pausesMs.length
      ? pausesMs.reduce(function (a, b) {
          return a + b;
        }, 0) /
        pausesMs.length /
        1000
      : 0;

    // 6. 音量变异系数 CV
    const meanSpeechRms =
      speechRmsValues.reduce(function (a, b) {
        return a + b;
      }, 0) / speechRmsValues.length;
    const variance =
      speechRmsValues.reduce(function (a, b) {
        return a + Math.pow(b - meanSpeechRms, 2);
      }, 0) / speechRmsValues.length;
    const volumeCV = meanSpeechRms > 0 ? Math.sqrt(variance) / meanSpeechRms : 0;

    // 7. 能量包络音节估速
    let syllablePeaks = 0;
    const minPeakGapFrames = 6; // 120ms
    let lastPeakFrame = -minPeakGapFrames;
    for (let f = 1; f < frameCount - 1; f++) {
      if (
        isSpeech[f] &&
        rms[f] > rms[f - 1] &&
        rms[f] >= rms[f + 1] &&
        rms[f] > threshold * 1.35 &&
        f - lastPeakFrame >= minPeakGapFrames
      ) {
        syllablePeaks++;
        lastPeakFrame = f;
      }
    }
    const estSyllablesPerSec = effectiveSec > 0 ? syllablePeaks / effectiveSec : 0;

    // 8. 综合评分 (1.0 - 10.0, 0.5 步进)
    let score = 10.0;
    const notes = [];

    if (onsetDelaySec > 3.0) {
      score -= Math.min(1.5, (onsetDelaySec - 2.0) * 0.4);
      notes.push('开口偏慢 (' + onsetDelaySec.toFixed(1) + 's)');
    }

    if (speechRatio < 0.62) {
      score -= Math.min(2.5, (0.62 - speechRatio) * 6.5);
      notes.push('停顿偏多，连贯性不足');
    } else if (speechRatio > 0.92) {
      score -= 0.5;
      notes.push('几乎无气口，建议适当断句');
    }

    if (longPauseCount > 0) {
      score -= Math.min(2.5, longPauseCount * 0.65);
      notes.push('出现 ' + longPauseCount + ' 次 ≥1s 长卡顿');
    }

    if (avgPauseSec > 0.75) {
      score -= Math.min(1.0, (avgPauseSec - 0.75) * 1.2);
    }

    if (volumeCV > 0.85) {
      score -= 0.5;
      notes.push('音量起伏过大');
    }

    const isShort = totalSec < opts.minValidDurationSec;
    if (isShort) {
      const shortageRatio = (opts.minValidDurationSec - totalSec) / opts.targetDurationSec;
      score -= Math.min(2.5, 0.8 + shortageRatio * 3.0);
      notes.push('时长不足 (' + Math.round(totalSec) + 's / 60s)');
    }

    score = Math.max(1.0, Math.min(10.0, Math.round(score * 2) / 2));
    const coherenceTier = Math.max(1, Math.min(5, Math.ceil(score / 2)));

    if (!notes.length) {
      notes.push('节奏平稳，连贯性良好');
    }

    return {
      ok: true,
      score: score,
      coherenceTier: coherenceTier,
      isShort: isShort,
      notes: notes,
      longPauses: longPauses,
      metrics: {
        totalSec: Number(totalSec.toFixed(1)),
        effectiveSec: Number(effectiveSec.toFixed(1)),
        speechRatioPct: Math.round(speechRatio * 100),
        pauseCount: pauseCount,
        longPauseCount: longPauseCount,
        maxPauseSec: Number(maxPauseSec.toFixed(2)),
        avgPauseSec: Number(avgPauseSec.toFixed(2)),
        onsetDelaySec: Number(onsetDelaySec.toFixed(2)),
        estSyllablesPerSec: Number(estSyllablesPerSec.toFixed(1)),
        volumeCV: Number(volumeCV.toFixed(2)),
      },
    };
  }

  /**
   * 浏览器端入口：解码 Blob / ArrayBuffer 并执行分析
   */
  async function analyzeFluency(audioInput, options) {
    try {
      const ctx = unlockAudioContext();
      if (!ctx) {
        return { ok: false, error: '当前浏览器不支持 Web Audio 解码' };
      }

      const arrayBuffer =
        audioInput instanceof ArrayBuffer
          ? audioInput.slice(0)
          : await audioInput.arrayBuffer();

      if (!arrayBuffer || arrayBuffer.byteLength < 256) {
        return { ok: false, error: '录音数据为空或过短' };
      }

      const audioBuffer = await decodeAudioSafe(ctx, arrayBuffer);
      const numChannels = audioBuffer.numberOfChannels;
      const length = audioBuffer.length;
      const mono = new Float32Array(length);

      for (let ch = 0; ch < numChannels; ch++) {
        const data = audioBuffer.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          mono[i] += data[i] / numChannels;
        }
      }

      return analyzePcmSamples(mono, audioBuffer.sampleRate, options);
    } catch (err) {
      return {
        ok: false,
        error: '音频解码失败（' + ((err && err.message) || '格式不兼容') + '），不影响手动自评',
      };
    }
  }

  /**
   * 历史记录落盘与趋势对比
   */
  function loadAllRecords(storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return {};
    try {
      const raw = store.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveQuestionRecord(questionId, analysisResult, storage) {
    if (!analysisResult || !analysisResult.ok) return null;
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const all = loadAllRecords(store);
    const qKey = String(questionId);
    const list = Array.isArray(all[qKey]) ? all[qKey] : [];

    const entry = {
      timestamp: Date.now(),
      score: analysisResult.score,
      coherenceTier: analysisResult.coherenceTier,
      isShort: analysisResult.isShort,
      notes: analysisResult.notes,
      longPauses: analysisResult.longPauses || [],
      metrics: analysisResult.metrics,
    };

    const nextList = [entry].concat(list).slice(0, MAX_RECORDS_PER_QUESTION);
    all[qKey] = nextList;

    if (store) {
      try {
        store.setItem(STORAGE_KEY, JSON.stringify(all));
      } catch (e) {
        // 忽略隐私模式或配额溢出异常
      }
    }

    return {
      latest: nextList[0],
      previous: nextList[1] || null,
      historyCount: nextList.length,
      delta: computeDelta(nextList[0], nextList[1] || null),
    };
  }

  function getQuestionHistory(questionId, storage) {
    const all = loadAllRecords(storage);
    const list = Array.isArray(all[String(questionId)]) ? all[String(questionId)] : [];
    return {
      latest: list[0] || null,
      previous: list[1] || null,
      historyCount: list.length,
      delta: list[0] ? computeDelta(list[0], list[1] || null) : null,
      records: list,
    };
  }

  function computeDelta(latest, previous) {
    if (!latest || !previous) return null;
    return {
      scoreDiff: Number((latest.score - previous.score).toFixed(1)),
      maxPauseDiff: Number(
        (latest.metrics.maxPauseSec - previous.metrics.maxPauseSec).toFixed(2)
      ),
      ratioDiff: latest.metrics.speechRatioPct - previous.metrics.speechRatioPct,
    };
  }

  /**
   * 长停顿定位回听控制器（带 0.5s 语境缓冲）
   */
  function createPauseNavigator(audioElement, longPauses) {
    let cursor = 0;
    const pauses = Array.isArray(longPauses) ? longPauses : [];

    function jumpToIndex(index) {
      if (!audioElement || !pauses.length) return null;
      const safeIdx = ((index % pauses.length) + pauses.length) % pauses.length;
      const target = pauses[safeIdx];
      const seekSec = Math.max(0, Number((target.startSec - 0.5).toFixed(2)));

      const playFromSeek = function () {
        try {
          audioElement.currentTime = seekSec;
          const playPromise = audioElement.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(function () {});
          }
        } catch (e) {}
      };

      if (audioElement.readyState >= 1) {
        playFromSeek();
      } else {
        audioElement.addEventListener('loadedmetadata', playFromSeek, { once: true });
      }

      cursor = (safeIdx + 1) % pauses.length;
      return { index: safeIdx, seekSec: seekSec, pause: target };
    }

    function jumpNext() {
      return jumpToIndex(cursor);
    }

    return {
      jumpToIndex: jumpToIndex,
      jumpNext: jumpNext,
      count: pauses.length,
    };
  }

  return {
    unlockAudioContext: unlockAudioContext,
    analyzePcmSamples: analyzePcmSamples,
    analyzeFluency: analyzeFluency,
    saveQuestionRecord: saveQuestionRecord,
    getQuestionHistory: getQuestionHistory,
    computeDelta: computeDelta,
    createPauseNavigator: createPauseNavigator,
  };
});