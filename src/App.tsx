"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";
import rawGameData from "../public/questions.json";

type Screen = "start" | "game" | "levelComplete" | "signature" | "certificate";
type Question = {
  id: number;
  mode: string;
  difficulty: number;
  prompt: string;
  options: string[];
  answer_index: number;
  hint: string;
  explanation: string;
  source: string;
};
type Level = {
  id: number;
  title: string;
  story: string;
  objective: string;
  modes: string;
  questions: Question[];
};
type GameData = {
  game_title: string;
  visual_style: string;
  grade: string;
  source: string;
  levels: Level[];
};
type PreparedQuestion = Omit<Question, "answer_index"> & { answerIndex: number };
type Settings = {
  initialHearts: number;
  correctReward: number;
  wrongPenalty: number;
  maxHearts: number;
};
type Feedback = { kind: "correct" | "wrong"; restocked?: boolean } | null;

const gameData = rawGameData as GameData;
const SETTINGS_KEY = "address-detective-settings-v1";
const defaultSettings: Settings = {
  initialHearts: 3,
  correctReward: 1,
  wrongPenalty: 1,
  maxHearts: 15,
};

function fisherYates<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function prepareLevel(level: Level): PreparedQuestion[] {
  return fisherYates(level.questions).map((question) => {
    const answer = question.options[question.answer_index];
    const options = fisherYates(question.options);
    const { answer_index: omittedAnswer, ...content } = question;
    void omittedAnswer;
    return { ...content, options, answerIndex: options.indexOf(answer) };
  });
}

function awardFor(hearts: number) {
  if (hearts >= 14) {
    return {
      title: "城市郵局首席地址偵探",
      ribbon: "星光郵戳獎",
      message: "你能整理地址、選擇合適線索，也懂得守護個人資料。城市郵局以你為榮！",
    };
  }
  if (hearts >= 10) {
    return {
      title: "金牌迷路信件救援員",
      ribbon: "金色郵袋獎",
      message: "你運用行政區與生活地標，順利幫好多封信找到方向，表現非常穩健！",
    };
  }
  if (hearts >= 5) {
    return {
      title: "銀牌地址線索小達人",
      ribbon: "銀色信封獎",
      message: "你願意觀察、思考和再試一次，已經能找出重要的地址線索！",
    };
  }
  return {
    title: "暖心郵差實習生",
    ribbon: "勇氣郵票獎",
    message: "你不怕困難，完成了每一站任務。繼續練習，下一次一定會更進步！",
  };
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("start");
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [levelIndex, setLevelIndex] = useState(0);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [questions, setQuestions] = useState<PreparedQuestion[]>([]);
  const [hearts, setHearts] = useState(defaultSettings.initialHearts);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [studentName, setStudentName] = useState("");
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureImage, setSignatureImage] = useState("");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const level = gameData.levels[levelIndex];
  const question = questions[questionIndex];
  const award = useMemo(() => awardFor(hearts), [hearts]);
  const totalQuestionNumber = levelIndex * 10 + questionIndex + 1;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_KEY);
      if (saved) setSettings({ ...defaultSettings, ...(JSON.parse(saved) as Settings) });
    } catch {
      setSettings(defaultSettings);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!feedback || feedback.kind !== "wrong" || lockSeconds <= 0) return;
    const timer = window.setTimeout(() => setLockSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [feedback, lockSeconds]);

  useEffect(() => {
    if (screen !== "signature" || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const box = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(box.width * ratio);
    canvas.height = Math.floor(box.height * ratio);
    const context = canvas.getContext("2d");
    if (context) {
      context.scale(ratio, ratio);
      context.lineWidth = 3;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = "#315b62";
    }
  }, [screen]);

  function updateSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => {
      const next = { ...current, [key]: value };
      if (next.initialHearts > next.maxHearts) next.initialHearts = next.maxHearts;
      return next;
    });
  }

  function startGame() {
    setLevelIndex(0);
    setQuestionIndex(0);
    setQuestions(prepareLevel(gameData.levels[0]));
    setHearts(Math.min(settings.initialHearts, settings.maxHearts));
    setFeedback(null);
    setStudentName("");
    setHasSignature(false);
    setSignatureImage("");
    setScreen("game");
  }

  function answerQuestion(optionIndex: number) {
    if (!question || feedback) return;
    if (optionIndex === question.answerIndex) {
      setHearts((value) => Math.min(settings.maxHearts, value + settings.correctReward));
      setFeedback({ kind: "correct" });
      return;
    }
    const reduced = Math.max(0, hearts - settings.wrongPenalty);
    const restocked = reduced === 0;
    setHearts(restocked ? Math.min(settings.initialHearts, settings.maxHearts) : reduced);
    setFeedback({ kind: "wrong", restocked });
    setLockSeconds(5);
  }

  function advanceAfterCorrect() {
    setFeedback(null);
    if (questionIndex < questions.length - 1) {
      setQuestionIndex((value) => value + 1);
    } else {
      setScreen("levelComplete");
    }
  }

  function goToNextLevel() {
    if (levelIndex === gameData.levels.length - 1) {
      setScreen("signature");
      return;
    }
    const next = levelIndex + 1;
    setLevelIndex(next);
    setQuestionIndex(0);
    setQuestions(prepareLevel(gameData.levels[next]));
    setFeedback(null);
    setScreen("game");
  }

  function canvasPoint(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function startDrawing(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const point = canvasPoint(event);
    if (!canvas || !point) return;
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const context = canvas.getContext("2d");
    context?.beginPath();
    context?.moveTo(point.x, point.y);
    setHasSignature(true);
  }

  function draw(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const point = canvasPoint(event);
    const context = canvasRef.current?.getContext("2d");
    if (!point || !context) return;
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  }

  function finishSignature() {
    if (!hasSignature || !canvasRef.current) return;
    setSignatureImage(canvasRef.current.toDataURL("image/png"));
    setScreen("certificate");
  }

  if (screen === "start") {
    return (
      <div className="app-shell start-screen">
        <header className="top-bar">
          <div className="brand-mark" aria-hidden="true">郵</div>
          <div><p className="brand-title">可愛城市郵局</p><p className="brand-subtitle">巧茹老師的社會課任務站</p></div>
          <span className="grade-pill">國小三年級</span>
        </header>
        <main className="start-layout">
          <section className="hero-panel">
            <div className="hero-copy">
              <p className="eyebrow">城市郵局緊急任務</p>
              <h1>小小地址偵探</h1><h2>迷路信件救援隊</h2>
              <p className="intro-copy">跟著小浣熊郵差整理地址、保護隱私，完成 5 個郵局站點與 50 封迷路信件。</p>
              <div className="mission-tags"><span>地址線索</span><span>行政區</span><span>安全介紹</span></div>
            </div>
            <div className="postal-scene" aria-hidden="true">
              <div className="sun"></div><div className="cloud cloud-one"></div><div className="cloud cloud-two"></div>
              <div className="post-office"><div className="roof">CITY POST</div><div className="window"></div><div className="door"></div></div>
              <div className="mascot"><span>•ᴥ•</span><small>小浣熊郵差</small></div><div className="street"></div>
            </div>
          </section>
          <section className="settings-card" aria-labelledby="settings-title">
            <div className="settings-heading">
              <div><p className="eyebrow">教師可調整</p><h3 id="settings-title">愛心規則</h3></div>
              <div className="heart-preview" aria-label={`起始 ${settings.initialHearts} 顆愛心`}>{"♥".repeat(settings.initialHearts)}</div>
            </div>
            <div className="settings-grid">
              <label>起始愛心<select value={settings.initialHearts} onChange={(event) => updateSetting("initialHearts", Number(event.target.value))}>{[1, 2, 3, 4, 5].filter((value) => value <= settings.maxHearts).map((value) => <option key={value} value={value}>{value} 顆</option>)}</select></label>
              <label>愛心上限<select value={settings.maxHearts} onChange={(event) => updateSetting("maxHearts", Number(event.target.value))}>{[5, 10, 15].map((value) => <option key={value} value={value}>{value} 顆</option>)}</select></label>
              <label>答對增加<select value={settings.correctReward} onChange={(event) => updateSetting("correctReward", Number(event.target.value))}>{[0, 1, 2].map((value) => <option key={value} value={value}>＋{value} 顆</option>)}</select></label>
              <label>答錯扣除<select value={settings.wrongPenalty} onChange={(event) => updateSetting("wrongPenalty", Number(event.target.value))}>{[0, 1, 2].map((value) => <option key={value} value={value}>－{value} 顆</option>)}</select></label>
            </div>
            <div className="rule-note">答錯會出現知識提示並鎖定 5 秒；題目與選項使用 Fisher-Yates Shuffle 公平洗牌。</div>
            <button className="primary-button" onClick={startGame}>開始送信任務</button>
          </section>
        </main>
        <footer className="site-footer">教材來源：國小社會 3 下，第 1 單元第 1 課〈認識居住的地方〉</footer>
      </div>
    );
  }

  if (screen === "levelComplete") {
    const finalLevel = levelIndex === gameData.levels.length - 1;
    return (
      <div className={`app-shell milestone-screen level-theme-${level.id}`}>
        <main className="milestone-card">
          <div className="stamp-burst" aria-hidden="true">✓</div><p className="eyebrow">第 {level.id} 關完成</p>
          <h1>{level.title}</h1><p>這一站的 10 封信件都找到方向了！你目前有 <strong>{hearts}</strong> 顆愛心。</p>
          <div className="level-route">{gameData.levels.map((item, index) => <span key={item.id} className={index <= levelIndex ? "route-done" : ""}>{item.id}</span>)}</div>
          <button className="next-level-button" onClick={goToNextLevel}>{finalLevel ? "前往自主簽名" : "前往下一關"}</button>
          <p className="manual-note">由你決定什麼時候出發，不會自動跳轉。</p>
        </main>
      </div>
    );
  }

  if (screen === "signature") {
    return (
      <div className="app-shell signature-screen">
        <main className="signature-card">
          <div className="signature-copy"><p className="eyebrow">獎狀完成前的最後一步</p><h1>請小偵探自主簽名</h1><p>先在簽名板上寫下自己的簽名，完成後才會揭曉最後獎狀。</p>
            <label className="name-field">姓名（選填）<input value={studentName} onChange={(event) => setStudentName(event.target.value)} maxLength={12} placeholder="輸入姓名" /></label>
          </div>
          <div className="signature-workspace">
            <div className="canvas-frame"><canvas ref={canvasRef} aria-label="學生簽名板" onPointerDown={startDrawing} onPointerMove={draw} onPointerUp={() => { drawingRef.current = false; }} onPointerCancel={() => { drawingRef.current = false; }} />{!hasSignature && <span className="signature-placeholder">請用手指或觸控筆在這裡簽名</span>}</div>
            <div className="signature-actions"><button className="secondary-button" onClick={clearSignature}>清除重簽</button><button className="primary-button" disabled={!hasSignature} onClick={finishSignature}>完成簽名，查看獎狀</button></div>
          </div>
        </main>
      </div>
    );
  }

  if (screen === "certificate") {
    return (
      <div className="app-shell certificate-screen">
        <main className="certificate"><div className="certificate-border">
          <p className="certificate-kicker">可愛城市郵局・學習榮譽獎狀</p><h1>{award.title}</h1>
          <p className="certificate-name">頒發給　<strong>{studentName.trim() || "勇敢的小小地址偵探"}</strong></p>
          <p className="certificate-message">{award.message}</p>
          <div className="certificate-stats"><span>完成 5 關</span><span>答對 50 題</span><span>剩餘 {hearts} 顆愛心</span></div>
          <div className="certificate-signature">{signatureImage && <img src={signatureImage} alt="學生自主簽名" />}<span>學生簽名</span></div>
          <div className="certificate-seal">{award.ribbon}</div><p className="certificate-credit">國小教學教材，巧茹老師設計。</p>
        </div></main>
        <div className="certificate-actions no-print"><button className="secondary-button" onClick={() => window.print()}>列印獎狀</button><button className="primary-button" onClick={startGame}>重新挑戰</button></div>
      </div>
    );
  }

  if (!question) return <div className="app-shell loading-screen">正在整理信件線索……</div>;

  return (
    <div className={`app-shell game-screen level-theme-${level.id}`}>
      <header className="game-header">
        <button className="home-button" onClick={() => { setFeedback(null); setScreen("start"); }}>郵局首頁</button>
        <div className="header-level"><span>第 {level.id} 關</span><strong>{level.title}</strong></div>
        <div className="header-status">
          <div className="heart-counter" aria-label={`目前 ${hearts} 顆愛心`}><span className="heart-row">{"♥".repeat(Math.min(hearts, 15))}</span><b>{hearts}／{settings.maxHearts}</b></div>
          <div className="progress-counter"><span>目前題數</span><b>{totalQuestionNumber}／50</b></div>
        </div>
      </header>
      <main className="play-area">
        <aside className="mission-rail"><p className="eyebrow">本關任務</p><h2>{level.title}</h2><p className="mission-story">{level.story}</p>
          <div className="objective-box"><strong>學習目標</strong><span>{level.objective}</span></div>
          <div className="question-dots" aria-label={`本關第 ${questionIndex + 1} 題，共 10 題`}>{questions.map((item, index) => <span key={item.id} className={index < questionIndex ? "done" : index === questionIndex ? "active" : ""}></span>)}</div>
        </aside>
        <section className="question-board" aria-live="polite">
          <div className="question-meta"><span className="mode-badge">{question.mode}</span><span className="difficulty-badge">難度 {"★".repeat(question.difficulty)}{"☆".repeat(3 - question.difficulty)}</span><span className="local-progress">本關 {questionIndex + 1}／10</span></div>
          <h1>{question.prompt}</h1>
          <div className="option-grid">{question.options.map((option, index) => <button key={`${question.id}-${option}`} className="option-card" onClick={() => answerQuestion(index)} disabled={Boolean(feedback)}><span className="option-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span></button>)}</div>
          <p className="source-line">題目來源：{question.source}</p>
        </section>
      </main>
      {feedback && <div className="feedback-overlay" role="dialog" aria-modal="true" aria-labelledby="feedback-title"><section className={`feedback-card ${feedback.kind}`}>
        <div className="feedback-icon" aria-hidden="true">{feedback.kind === "correct" ? "✓" : "!"}</div><p className="eyebrow">{feedback.kind === "correct" ? "信件成功分類" : "知識提示"}</p>
        <h2 id="feedback-title">{feedback.kind === "correct" ? "答對了！" : "先停一下，找找線索"}</h2><p className="feedback-main">{feedback.kind === "correct" ? question.explanation : question.hint}</p>
        {feedback.kind === "wrong" && feedback.restocked && <p className="restock-note">愛心補給站送來新的愛心，整理好線索再挑戰一次。</p>}
        {feedback.kind === "correct" ? <button className="primary-button" onClick={advanceAfterCorrect}>{questionIndex === questions.length - 1 ? "查看本關成果" : "前往下一題"}</button> : <button className="primary-button" disabled={lockSeconds > 0} onClick={() => setFeedback(null)}>{lockSeconds > 0 ? `${lockSeconds} 秒後再挑戰` : "再試一次"}</button>}
      </section></div>}
    </div>
  );
}

// 國小教學教材，巧茹老師設計。