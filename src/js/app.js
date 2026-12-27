const SYMBOLS = [
  { id: "cherry",  label: "CHERRY",   src: "../../assets/icons/icon-cherry.png", mult: 2 },
  { id: "tape",    label: "CASSETTE", src: "../../assets/icons/icon-tape.png",   mult: 2 },
  { id: "bolt",    label: "TURBO",    src: "../../assets/icons/icon-bolt.png",   mult: 3 },
  { id: "grid",    label: "GRID",     src: "../../assets/icons/icon-grid.png",   mult: 3 },
  { id: "star",    label: "STAR",     src: "../../assets/icons/icon-star.png",   mult: 4 },
  { id: "bar",     label: "BAR",      src: "../../assets/icons/icon-bar.png",    mult: 5 },
  { id: "gem",     label: "GEM",      src: "../../assets/icons/icon-gem.png",    mult: 8 },
  { id: "arcade",  label: "ARCADE",   src: "../../assets/icons/icon-arcade.png", mult: 12 },
  { id: "seven",   label: "777",      src: "../../assets/icons/icon-777.png",    mult: 25 },
];

const FALLBACK_IMAGE = "../../assets/images/image.png";
const BET_STEPS = [5, 10, 15, 25, 50, 100];
const STORAGE_KEY = "slot_machine_80s_v2_state";
const STARTING_BANKROLL = 500;

const els = {
  cabinet: document.querySelector(".cabinet"),
  bankroll: document.getElementById("bankroll"),
  bet: document.getElementById("bet"),
  lastWin: document.getElementById("last-win"),
  status: document.getElementById("status"),
  spinBtn: document.getElementById("spin-btn"),
  resetBtn: document.getElementById("reset-btn"),
  soundBtn: document.getElementById("sound-btn"),
  betDown: document.getElementById("bet-down"),
  betUp: document.getElementById("bet-up"),
  strips: [...document.querySelectorAll(".reel-strip")],
};

let state = loadState();
let isSpinning = false;
let audioCtx = null;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved.bankroll === "number") {
      return {
        bankroll: Math.max(0, saved.bankroll),
        betIndex: BET_STEPS.includes(saved.bet) ? BET_STEPS.indexOf(saved.bet) : 1,
        lastWin: Math.max(0, saved.lastWin || 0),
        soundOn: saved.soundOn !== false,
      };
    }
  } catch (_) {}
  return { bankroll: STARTING_BANKROLL, betIndex: 1, lastWin: 0, soundOn: true };
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        bankroll: state.bankroll,
        bet: BET_STEPS[state.betIndex],
        lastWin: state.lastWin,
        soundOn: state.soundOn,
      })
    );
  } catch (_) {}
}

function playTone(freq, duration = 0.09, type = "square") {
  if (!state.soundOn) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audioCtx = audioCtx || new Ctx();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function initReels() {
  const repeated = [...SYMBOLS, ...SYMBOLS, ...SYMBOLS];
  els.strips.forEach((strip, reelIdx) => {
    strip.innerHTML = "";
    repeated.forEach((sym) => {
      const img = document.createElement("img");
      img.src = sym.src;
      img.alt = sym.label;
      img.onerror = () => {
        img.onerror = null;
        img.src = FALLBACK_IMAGE;
      };
      strip.appendChild(img);
    });
    setReelIndex(reelIdx, reelIdx % SYMBOLS.length, true);
  });
}

function getTileStep() {
  const styles = getComputedStyle(document.documentElement);
  return parseFloat(styles.getPropertyValue("--icon-size")) || 120;
}

function setReelIndex(reelIdx, symbolIndex, instant = false) {
  const strip = els.strips[reelIdx];
  if (!strip) return;
  const targetSlot = SYMBOLS.length + symbolIndex;
  const offset = -(targetSlot * getTileStep());
  if (instant) {
    strip.style.transition = "none";
    strip.style.transform = `translateY(${offset}px)`;
    strip.getBoundingClientRect();
  } else {
    strip.style.transition = `transform ${850 + reelIdx * 260}ms cubic-bezier(0.16, 0.92, 0.24, 1)`;
    strip.style.transform = `translateY(${offset}px)`;
  }
}

function currentBet() {
  return BET_STEPS[state.betIndex];
}

function renderHud() {
  const bet = currentBet();
  els.bankroll.textContent = `$${state.bankroll}`;
  els.bet.textContent = `$${bet}`;
  els.lastWin.textContent = `$${state.lastWin}`;
  els.soundBtn.textContent = `SFX: ${state.soundOn ? "ON" : "OFF"}`;
  els.soundBtn.setAttribute("aria-pressed", String(state.soundOn));
  els.spinBtn.disabled = isSpinning || state.bankroll < bet;
  els.betDown.disabled = isSpinning || state.betIndex === 0;
  els.betUp.disabled = isSpinning || state.betIndex === BET_STEPS.length - 1;
}

function evaluatePayout(picks, bet) {
  const [a, b, c] = picks;
  if (a.id === b.id && b.id === c.id) {
    return { payout: bet * a.mult, label: `JACKPOT 3x ${a.label}!` };
  }
  if (a.id === b.id || b.id === c.id || a.id === c.id) {
    const pair = a.id === b.id || a.id === c.id ? a : b;
    const pairMult = Math.max(1, Math.round(pair.mult * 0.25));
    return {
      payout: Math.max(bet, bet * pairMult),
      label: `NEON PAIR (${pair.label})!`,
    };
  }
  return { payout: 0, label: "NO MATCH — TRY AGAIN" };
}

function spin() {
  if (isSpinning) return;
  const bet = currentBet();
  if (state.bankroll < bet) {
    els.status.textContent = "LOW BANKROLL — HIT REFILL $500";
    return;
  }

  isSpinning = true;
  state.bankroll -= bet;
  state.lastWin = 0;
  els.cabinet.classList.remove("is-win");
  els.status.textContent = "REELS SPINNING...";
  renderHud();
  saveState();

  const indices = [
    Math.floor(Math.random() * SYMBOLS.length),
    Math.floor(Math.random() * SYMBOLS.length),
    Math.floor(Math.random() * SYMBOLS.length),
  ];

  indices.forEach((idx, reelIdx) => {
    playTone(260 + reelIdx * 90, 0.08, "sawtooth");
    setReelIndex(reelIdx, idx, false);
  });

  window.setTimeout(() => {
    const picks = indices.map((i) => SYMBOLS[i]);
    const { payout, label } = evaluatePayout(picks, bet);
    state.bankroll += payout;
    state.lastWin = payout;

    if (payout > 0) {
      els.cabinet.classList.add("is-win");
      playTone(587, 0.14, "triangle");
      window.setTimeout(() => playTone(880, 0.24, "triangle"), 130);
      els.status.textContent = `${label} +$${payout}`;
    } else {
      els.status.textContent = label;
    }

    indices.forEach((idx, reelIdx) => setReelIndex(reelIdx, idx, true));

    isSpinning = false;
    renderHud();
    saveState();
  }, 1500);
}

els.spinBtn.addEventListener("click", spin);
els.betDown.addEventListener("click", () => {
  if (isSpinning || state.betIndex === 0) return;
  state.betIndex -= 1;
  playTone(220, 0.05);
  renderHud();
  saveState();
});
els.betUp.addEventListener("click", () => {
  if (isSpinning || state.betIndex === BET_STEPS.length - 1) return;
  state.betIndex += 1;
  playTone(440, 0.05);
  renderHud();
  saveState();
});
els.resetBtn.addEventListener("click", () => {
  if (isSpinning) return;
  state.bankroll = STARTING_BANKROLL;
  state.lastWin = 0;
  els.cabinet.classList.remove("is-win");
  els.status.textContent = "BANKROLL REFILLED TO $500";
  renderHud();
  saveState();
});
els.soundBtn.addEventListener("click", () => {
  state.soundOn = !state.soundOn;
  renderHud();
  saveState();
});

initReels();
renderHud();
