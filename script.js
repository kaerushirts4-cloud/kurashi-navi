// Music Tuner - vanilla JavaScript
"use strict";

const $ = (selector) => document.querySelector(selector);

const instrumentSelect = $("#instrument");
const stringSelect = $("#stringSelect");
const transposeSelect = $("#transpose");
const referenceRange = $("#referenceRange");
const referenceValue = $("#referenceValue");
const noteNameEl = $("#noteName");
const frequencyEl = $("#frequency");
const centsEl = $("#cents");
const statusEl = $("#tuningStatus");
const needleEl = $("#needle");
const micButton = $("#micButton");
const toneButton = $("#toneButton");
const micState = $("#micState");
const liveDot = $("#liveDot");
const targetNoteEl = $("#targetNote");
const hintEl = $("#hint");
const sensitivityRange = $("#sensitivityRange");
const sensitivityValue = $("#sensitivityValue");

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const STRINGS = {
  guitar: [
    { label: "6弦 E2", midi: 40 }, { label: "5弦 A2", midi: 45 },
    { label: "4弦 D3", midi: 50 }, { label: "3弦 G3", midi: 55 },
    { label: "2弦 B3", midi: 59 }, { label: "1弦 E4", midi: 64 }
  ],
  bass: [
    { label: "4弦 E1", midi: 28 }, { label: "3弦 A1", midi: 33 },
    { label: "2弦 D2", midi: 38 }, { label: "1弦 G2", midi: 43 },
    { label: "5弦 B0", midi: 23 }, { label: "高音 C3", midi: 48 }
  ],
  ukulele: [
    { label: "4弦 G4", midi: 67 }, { label: "3弦 C4", midi: 60 },
    { label: "2弦 E4", midi: 64 }, { label: "1弦 A4", midi: 69 }
  ],
  violin: [
    { label: "G3", midi: 55 }, { label: "D4", midi: 62 },
    { label: "A4", midi: 69 }, { label: "E5", midi: 76 }
  ],
  chromatic: [{ label: "クロマチック（全音検出）", midi: null }]
};

let referenceHz = Number(localStorage.getItem("tunerReference") || 440);
let audioContext = null;
let analyser = null;
let micStream = null;
let sourceNode = null;
let rafId = null;
let oscillator = null;
let toneGain = null;
let metronomeTimer = null;
let beatCount = 0;
let tapTimes = [];
let lastHistoryTime = 0;
let smoothedFrequency = null;
let micSensitivity = Number(localStorage.getItem("tunerSensitivity") || 7);
let history = [];

function midiToName(midi) {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[(rounded % 12 + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

function midiToFrequency(midi) {
  return referenceHz * Math.pow(2, (midi - 69) / 12);
}

function frequencyToMidi(frequency) {
  return 69 + 12 * Math.log2(frequency / referenceHz);
}

function selectedTargetMidi() {
  const instrument = instrumentSelect.value;
  const selected = STRINGS[instrument][Number(stringSelect.value)] || STRINGS[instrument][0];
  return selected.midi;
}

function updateTargetDisplay() {
  const midi = selectedTargetMidi();
  if (midi === null) {
    targetNoteEl.textContent = "自由検出";
    toneButton.disabled = true;
    toneButton.textContent = "クロマチックモード";
  } else {
    targetNoteEl.textContent = midiToName(midi);
    toneButton.disabled = false;
    toneButton.textContent = "▶ 目標音を鳴らす";
  }
}

function populateStrings() {
  const items = STRINGS[instrumentSelect.value];
  stringSelect.replaceChildren();
  items.forEach((item, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = item.label;
    stringSelect.append(option);
  });
  updateTargetDisplay();
}

function setReference(value) {
  referenceHz = Math.max(430, Math.min(450, Math.round(value * 10) / 10));
  referenceRange.value = String(referenceHz);
  referenceValue.innerHTML = `${referenceHz.toFixed(1)} <small>Hz</small>`;
  localStorage.setItem("tunerReference", String(referenceHz));
  document.querySelectorAll(".preset").forEach(button => {
    button.classList.toggle("active", Number(button.dataset.hz) === referenceHz);
  });
  updateTargetDisplay();
}

function stopMic() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;
  if (micStream) micStream.getTracks().forEach(track => track.stop());
  micStream = null;
  if (sourceNode) {
    try { sourceNode.disconnect(); } catch (_) {}
  }
  sourceNode = null;
  analyser = null;
  if (audioContext && audioContext.state !== "closed") {
    audioContext.close().catch(() => {});
  }
  audioContext = null;
  smoothedFrequency = null;
  micButton.textContent = "🎙 マイクを接続";
  micButton.classList.remove("is-active");
  micState.textContent = "マイク未接続";
  liveDot.classList.remove("active");
  statusEl.textContent = "マイクを接続してください";
  noteNameEl.textContent = "--";
  frequencyEl.textContent = "---";
  centsEl.innerHTML = `0.0 <span>cent</span>`;
  needleEl.style.transform = "translateX(-50%) rotate(0deg)";
}

async function startMic() {
  if (!window.isSecureContext) {
    alert("マイクを使うにはHTTPSで開いてください。GitHub Pagesなどのhttps://のURLでアクセスしてください。");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    alert("このブラウザではマイク機能を利用できません。Safariの最新版でお試しください。");
    return;
  }
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();
    sourceNode = audioContext.createMediaStreamSource(micStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;
    analyser.minDecibels = -100;
    analyser.maxDecibels = -10;
    sourceNode.connect(analyser);
    micButton.textContent = "■ マイクを停止";
    micButton.classList.add("is-active");
    micState.textContent = "音を検出中";
    liveDot.classList.add("active");
    hintEl.textContent = "楽器を1音ずつ鳴らしてください。音が安定すると音程を表示します。";
    detectLoop();
  } catch (error) {
    stopMic();
    let message = "マイクを利用できませんでした。";
    if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
      message += " Safariの設定でこのサイトのマイク使用を許可してください。";
    } else if (error.name === "NotFoundError") {
      message += " 利用できるマイクが見つかりません。";
    } else {
      message += ` (${error.message || error.name})`;
    }
    alert(message);
  }
}

// RMSと自己相関で音程を推定。感度設定に応じて小さな音も検出する。
function detectPitchFromBuffer(buffer, sampleRate) {
  // 3点に1点を使い、iPhoneでも処理が重くなりにくいようにする。
  const decimation = 3;
  const size = Math.floor(buffer.length / decimation);
  const data = new Float32Array(size);
  let mean = 0;
  for (let i = 0; i < size; i++) {
    data[i] = buffer[i * decimation];
    mean += data[i];
  }
  mean /= size;

  let rms = 0;
  for (let i = 0; i < size; i++) {
    data[i] -= mean;
    rms += data[i] * data[i];
  }
  rms = Math.sqrt(rms / size);
  // 感度1=大きめの音だけ、感度10=かなり小さな音まで検出
  const rmsThreshold = 0.008 * Math.pow(0.72, micSensitivity - 1);
  if (rms < rmsThreshold) return -1;

  const effectiveRate = sampleRate / decimation;
  const minLag = Math.max(2, Math.floor(effectiveRate / 1200));
  const maxLag = Math.min(Math.floor(effectiveRate / 35), Math.floor(size * 0.55));
  let bestLag = -1;
  let bestCorrelation = 0;

  // 自己相関。低音にも対応しつつ、比較範囲を限定して軽量化。
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let energyA = 0;
    let energyB = 0;
    const limit = size - lag;
    for (let i = 0; i < limit; i++) {
      const a = data[i];
      const b = data[i + lag];
      sum += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const denominator = Math.sqrt(energyA * energyB);
    const correlation = denominator > 0 ? sum / denominator : 0;
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || bestCorrelation < 0.48) return -1;

  const correlationAt = (lag) => {
    let sum = 0, ea = 0, eb = 0;
    for (let i = 0; i < size - lag; i++) {
      const a = data[i], b = data[i + lag];
      sum += a * b; ea += a * a; eb += b * b;
    }
    return sum / (Math.sqrt(ea * eb) || 1);
  };
  const left = correlationAt(Math.max(minLag, bestLag - 1));
  const center = correlationAt(bestLag);
  const right = correlationAt(Math.min(maxLag, bestLag + 1));
  const divisor = 2 * (2 * center - left - right);
  const shift = divisor ? (right - left) / divisor : 0;
  const period = bestLag + shift;
  return period > 0 ? effectiveRate / period : -1;
}

function detectLoop() {
  if (!analyser || !audioContext) return;
  const buffer = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buffer);
  const detected = detectPitchFromBuffer(buffer, audioContext.sampleRate);

  if (detected > 0 && detected >= 30 && detected <= 1400) {
    if (smoothedFrequency === null) {
      smoothedFrequency = detected;
    } else {
      const differenceCents = Math.abs(1200 * Math.log2(detected / smoothedFrequency));
      // 音程が大きく変わったら素早く追従、微小な揺れはゆっくり平滑化。
      const alpha = differenceCents > 35 ? 0.62 : differenceCents > 10 ? 0.34 : 0.18;
      smoothedFrequency = smoothedFrequency * (1 - alpha) + detected * alpha;
    }
    updateTuner(smoothedFrequency);
  } else {
    statusEl.textContent = "音を待っています…";
  }
  rafId = requestAnimationFrame(detectLoop);
}

function updateTuner(frequency) {
  const midi = frequencyToMidi(frequency);
  const nearestMidi = Math.round(midi);
  const cents = (midi - nearestMidi) * 100;
  const concertNote = midiToName(nearestMidi);
  const transposition = Number(transposeSelect.value);
  const displayMidi = nearestMidi - transposition;
  const displayNote = midiToName(displayMidi);

  noteNameEl.textContent = displayNote;
  frequencyEl.textContent = frequency.toFixed(1);
  centsEl.innerHTML = `${cents > 0 ? "+" : ""}${cents.toFixed(1)} <span>cent</span>`;

  const angle = Math.max(-45, Math.min(45, cents * 1.8));
  needleEl.style.transform = `translateX(-50%) rotate(${angle}deg)`;

  const inTune = Math.abs(cents) <= 5;
  const color = inTune ? "var(--accent)" : "var(--danger)";
  noteNameEl.style.color = color;
  needleEl.style.background = color;
  needleEl.style.boxShadow = `0 0 13px ${inTune ? "rgba(85,224,177,.8)" : "rgba(255,104,125,.8)"}`;
  statusEl.style.color = color;

  if (inTune) statusEl.textContent = "IN TUNE  •  音程が合っています";
  else if (cents < 0) statusEl.textContent = "FLAT  ↓  低めです";
  else statusEl.textContent = "SHARP  ↑  高めです";

  const targetMidi = selectedTargetMidi();
  if (targetMidi !== null) {
    const targetFrequency = midiToFrequency(targetMidi);
    const targetName = midiToName(targetMidi);
    targetNoteEl.textContent = targetName;
    const distance = Math.abs(1200 * Math.log2(frequency / targetFrequency));
    if (distance < 5) statusEl.textContent = "TARGET IN TUNE  •  目標音に合っています";
  } else {
    targetNoteEl.textContent = "自由検出";
  }

  const now = Date.now();
  if (now - lastHistoryTime > 1800) {
    addHistory(displayNote, frequency, cents);
    lastHistoryTime = now;
  }
  // concertNote is retained for clarity: displayed note may be transposed.
  void concertNote;
}

function addHistory(note, frequency, cents) {
  const item = { note, frequency: frequency.toFixed(1), cents: cents.toFixed(1) };
  if (history.length && history[0].note === item.note &&
      Math.abs(Number(history[0].cents) - cents) < 3) return;
  history.unshift(item);
  history = history.slice(0, 6);
  renderHistory();
}

function renderHistory() {
  const list = $("#historyList");
  list.replaceChildren();
  if (!history.length) {
    const li = document.createElement("li");
    li.className = "empty-history";
    li.textContent = "まだ履歴はありません";
    list.append(li);
    return;
  }
  history.forEach(item => {
    const li = document.createElement("li");
    const left = document.createElement("span");
    const right = document.createElement("span");
    left.textContent = `${item.note}  •  ${item.frequency} Hz`;
    right.textContent = `${Number(item.cents) > 0 ? "+" : ""}${item.cents} cent`;
    li.append(left, right);
    list.append(li);
  });
}

async function playTargetTone() {
  const midi = selectedTargetMidi();
  if (midi === null) return;
  try {
    if (!audioContext || audioContext.state === "closed") {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    await audioContext.resume();
    stopTone();
    oscillator = audioContext.createOscillator();
    toneGain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = midiToFrequency(midi);
    toneGain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    toneGain.gain.exponentialRampToValueAtTime(0.16, audioContext.currentTime + 0.04);
    toneGain.gain.setValueAtTime(0.16, audioContext.currentTime + 1.2);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 1.5);
    oscillator.connect(toneGain);
    toneGain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 1.55);
    oscillator.onended = () => { oscillator = null; toneGain = null; };
  } catch (error) {
    alert("基準音を再生できませんでした: " + error.message);
  }
}

function stopTone() {
  if (oscillator) {
    try { oscillator.stop(); } catch (_) {}
    oscillator = null;
  }
  toneGain = null;
}

function metronomeClick(accent = false) {
  if (!audioContext || audioContext.state === "closed") {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }
  audioContext.resume();
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = "sine";
  osc.frequency.value = accent ? 1200 : 850;
  gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.12, audioContext.currentTime + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.075);
  osc.connect(gain);
  gain.connect(audioContext.destination);
  osc.start();
  osc.stop(audioContext.currentTime + 0.08);
}

function startMetronome() {
  stopMetronome();
  const bpm = Number($("#bpmRange").value);
  const beats = Number($("#timeSignature").value);
  beatCount = 0;
  const interval = 60000 / bpm;
  const tick = () => {
    const accent = beatCount === 0;
    metronomeClick(accent);
    $("#beatIndicator").textContent = `${beatCount + 1} / ${beats} 拍目`;
    beatCount = (beatCount + 1) % beats;
  };
  tick();
  metronomeTimer = setInterval(tick, interval);
  $("#metronomeButton").textContent = "■ メトロノーム停止";
  $("#metronomeButton").classList.add("is-active");
}

function stopMetronome() {
  if (metronomeTimer) clearInterval(metronomeTimer);
  metronomeTimer = null;
  $("#metronomeButton").textContent = "▶ メトロノーム開始";
  $("#metronomeButton").classList.remove("is-active");
  $("#beatIndicator").textContent = "拍をカウントします。";
}

sensitivityRange.value = String(micSensitivity);
sensitivityValue.textContent = String(micSensitivity);
sensitivityRange.addEventListener("input", () => {
  micSensitivity = Number(sensitivityRange.value);
  sensitivityValue.textContent = String(micSensitivity);
  localStorage.setItem("tunerSensitivity", String(micSensitivity));
});

instrumentSelect.addEventListener("change", populateStrings);
stringSelect.addEventListener("change", updateTargetDisplay);
transposeSelect.addEventListener("change", () => {
  if (smoothedFrequency) updateTuner(smoothedFrequency);
});
referenceRange.addEventListener("input", () => setReference(Number(referenceRange.value)));
$("#referenceDown").addEventListener("click", () => setReference(referenceHz - 0.1));
$("#referenceUp").addEventListener("click", () => setReference(referenceHz + 0.1));
document.querySelectorAll(".preset").forEach(button => {
  button.addEventListener("click", () => setReference(Number(button.dataset.hz)));
});
micButton.addEventListener("click", () => micStream ? stopMic() : startMic());
toneButton.addEventListener("click", playTargetTone);

$("#bpmRange").addEventListener("input", event => {
  $("#bpmValue").textContent = event.target.value;
  if (metronomeTimer) startMetronome();
});
$("#timeSignature").addEventListener("change", () => {
  if (metronomeTimer) startMetronome();
});
$("#metronomeButton").addEventListener("click", () => {
  metronomeTimer ? stopMetronome() : startMetronome();
});
$("#tapButton").addEventListener("click", () => {
  const now = Date.now();
  tapTimes = tapTimes.filter(time => now - time < 2500);
  tapTimes.push(now);
  if (tapTimes.length >= 2) {
    const intervals = [];
    for (let i = 1; i < tapTimes.length; i++) intervals.push(tapTimes[i] - tapTimes[i - 1]);
    const average = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const bpm = Math.max(40, Math.min(240, Math.round(60000 / average)));
    $("#bpmRange").value = String(bpm);
    $("#bpmValue").textContent = String(bpm);
    if (metronomeTimer) startMetronome();
  }
  $("#tapButton").textContent = tapTimes.length >= 2 ? "TAP TEMPO ✓" : "もう一度タップ";
});
$("#clearHistory").addEventListener("click", () => {
  history = [];
  renderHistory();
});
$("#themeButton").addEventListener("click", () => {
  document.body.classList.toggle("light");
  $("#themeButton").textContent = document.body.classList.contains("light") ? "☾" : "☼";
});

window.addEventListener("pagehide", () => {
  stopMic();
  stopMetronome();
  stopTone();
});

// 初期化
populateStrings();
setReference(referenceHz);
renderHistory();
