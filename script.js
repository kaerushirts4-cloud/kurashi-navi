
// ========================================
// Music Tuner
// ========================================

let audioContext = null;
let analyser = null;
let microphone = null;
let animationId = null;
let stream = null;

let referenceHz = 440.0;
let currentFrequency = 0;
let smoothFrequency = 0;

// 音名
const noteNames = [
  "C", "C#", "D", "D#", "E", "F",
  "F#", "G", "G#", "A", "A#", "B"
];

// HTML要素
const noteElement = document.querySelector(".note");
const frequencyElement = document.querySelector(".frequency");
const statusElement = document.querySelector(".status");
const centsElement = document.querySelector(".cents");
const needleElement = document.querySelector(".needle");
const micButton = document.querySelector(".mic-button");
const referenceDisplay = document.querySelector(".reference-control strong");
const instrumentSelect = document.querySelector("#instrument");

// ========================================
// 基準音設定
// ========================================

function changeReference(value) {

  referenceHz = Math.max(
    430,
    Math.min(450, referenceHz + value)
  );

  referenceHz = Math.round(referenceHz * 10) / 10;

  referenceDisplay.textContent =
    referenceHz.toFixed(1) + " Hz";
}

// 基準音ボタン
document.querySelectorAll(".reference-control button")
  .forEach((button, index) => {

    button.addEventListener("click", () => {
      changeReference(index === 0 ? -0.1 : 0.1);
    });

  });

// ========================================
// マイク接続
// ========================================

async function startMic() {

  try {

    if (!navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {

      throw new Error(
        "この環境ではマイクを利用できません。HTTPSで開いてください。"
      );
    }

    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });

    audioContext = new (
      window.AudioContext || window.webkitAudioContext
    )();

    await audioContext.resume();

    microphone =
      audioContext.createMediaStreamSource(stream);

    analyser = audioContext.createAnalyser();

    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;

    microphone.connect(analyser);

    smoothFrequency = 0;

    micButton.textContent = "■ マイクを停止";
    micButton.style.background =
      "linear-gradient(135deg, #e45b69, #b82f55)";

    detectPitch();

  } catch (error) {

    alert(
      "マイクを接続できませんでした。\n\n" +
      error.message +
      "\n\nSafariのマイク許可とHTTPS接続を確認してください。"
    );

    stopMic();

  }
}

// ========================================
// マイク停止
// ========================================

function stopMic() {

  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  analyser = null;
  microphone = null;

  smoothFrequency = 0;

  micButton.textContent = "🎙 マイクを接続";
  micButton.style.background =
    "linear-gradient(135deg, #27c99a, #168dca)";

  noteElement.textContent = "--";
  frequencyElement.innerHTML = "-- <span>Hz</span>";
  centsElement.textContent = "-- cent";
  statusElement.textContent = "MICROPHONE OFF";

  needleElement.style.transform = "rotate(0deg)";
}

// ========================================
// 音程検出
// 自己相関法による簡易ピッチ検出
// ========================================

function autoCorrelate(buffer, sampleRate) {

  const size = buffer.length;

  let rms = 0;

  for (let i = 0; i < size; i++) {
    rms += buffer[i] * buffer[i];
  }

  rms = Math.sqrt(rms / size);

  // 音量が小さすぎる場合
  if (rms < 0.01) {
    return -1;
  }

  // 無音やノイズを除外
  const correlations = new Float32Array(size);

  for (let lag = 0; lag < size; lag++) {

    let sum = 0;

    for (let i = 0; i < size - lag; i++) {
      sum += buffer[i] * buffer[i + lag];
    }

    correlations[lag] = sum;

  }

  let bestLag = -1;
  let bestValue = -Infinity;

  const minLag = Math.floor(sampleRate / 1200);
  const maxLag = Math.min(
    Math.floor(sampleRate / 45),
    size - 1
  );

  for (let lag = minLag; lag <= maxLag; lag++) {

    if (correlations[lag] > bestValue) {
      bestValue = correlations[lag];
      bestLag = lag;
    }

  }

  if (bestLag < 0) {
    return -1;
  }

  // 補間して精度を改善
  const left = correlations[bestLag - 1];
  const center = correlations[bestLag];
  const right = correlations[bestLag + 1];

  const denominator =
    2 * (2 * center - left - right);

  let shift = 0;

  if (denominator !== 0) {
    shift = (right - left) / denominator;
  }

  const accurateLag = bestLag + shift;

  return sampleRate / accurateLag;
}

// ========================================
// 音程を検出して表示
// ========================================

function detectPitch() {

  if (!analyser || !audioContext) {
    return;
  }

  const buffer = new Float32Array(analyser.fftSize);

  analyser.getFloatTimeDomainData(buffer);

  const frequency = autoCorrelate(
    buffer,
    audioContext.sampleRate
  );

  if (frequency > 0) {

    // 周波数を滑らかにする
    if (smoothFrequency === 0) {
      smoothFrequency = frequency;
    } else {
      smoothFrequency =
        smoothFrequency * 0.75 + frequency * 0.25;
    }

    currentFrequency = smoothFrequency;

    updateDisplay(currentFrequency);

  }

  animationId = requestAnimationFrame(detectPitch);
}

// ========================================
// 音名・周波数・ズレの計算
// ========================================

function updateDisplay(frequency) {

  // 基準音から最も近い音階を計算
  const semitones =
    12 * Math.log2(frequency / referenceHz);

  const nearestNote = Math.round(semitones);

  const noteIndex =
    ((nearestNote + 9) % 12 + 12) % 12;

  const octave =
    4 + Math.floor((nearestNote + 9) / 12);

  const noteName = noteNames[noteIndex];

  // 目標周波数
  const targetFrequency =
    referenceHz * Math.pow(2, nearestNote / 12);

  // centのズレ
  const cents =
    1200 * Math.log2(frequency / targetFrequency);

  // 表示
  noteElement.textContent =
    noteName + octave;

  frequencyElement.innerHTML =
    frequency.toFixed(1) + " <span>Hz</span>";

  centsElement.textContent =
    (cents > 0 ? "+" : "") +
    cents.toFixed(1) + " cent";

  // 針の角度
  const angle = Math.max(
    -45,
    Math.min(45, cents * 1.5)
  );

  needleElement.style.transform =
    `rotate(${angle}deg)`;

  // 判定
  if (Math.abs(cents) <= 5) {

    statusElement.textContent = "PERFECT TUNING";
    statusElement.style.color = "#54e6ad";
    noteElement.style.color = "#54e6ad";
    needleElement.style.boxShadow =
      "0 0 12px #54e6ad";

  } else if (cents < 0) {

    statusElement.textContent = "FLAT ↓";
    statusElement.style.color = "#ff6464";
    noteElement.style.color = "#ff6464";
    needleElement.style.boxShadow =
      "0 0 12px #ff6464";

  } else {

    statusElement.textContent = "SHARP ↑";
    statusElement.style.color = "#ff6464";
    noteElement.style.color = "#ff6464";
    needleElement.style.boxShadow =
      "0 0 12px #ff6464";

  }

}

// ========================================
// マイクボタン
// ========================================

micButton.addEventListener("click", () => {

  if (stream) {
    stopMic();
  } else {
    startMic();
  }

});
