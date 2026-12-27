import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const BASE = '/api/matches/demo';
const stored = () => { try { return JSON.parse(localStorage.getItem('session')); } catch { return null; } };

async function request(url, body, token) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Request failed'), { status: res.status });
  return data;
}

const savedBalls = () => { try { return JSON.parse(localStorage.getItem('balls')) ?? []; } catch { return []; } };

function useLiveMatch() {
  const [balls, setBalls] = useState(savedBalls);
  useEffect(() => {
    try { if (balls.length) localStorage.setItem('balls', JSON.stringify(balls)); } catch { /* offline copy is optional */ }
  }, [balls]);
  const [chat, setChat] = useState([]);
  const [summary, setSummary] = useState(null);
  const [status, setStatus] = useState('Connecting…');
  useEffect(() => {
    let socket, timer, lastSeq = null, stopped = false;
    const addChat = (list) => setChat((old) =>
      [...new Map([...old, ...list].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id).slice(-50));
    async function connect() {
      try {
        if (lastSeq === null) {
          const { matches } = await request('/api/matches');
          lastSeq = Math.max(0, (matches.find((m) => m.id === 'demo')?.lastSeq ?? 0) - 30);
        }
        if (stopped) return;
        socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?matchId=demo&since=${lastSeq}`);
        socket.onopen = () => {
          setStatus('Live');
          request(`${BASE}/summary`).then((d) => setSummary(d.summary)).catch(() => {});
          request(`${BASE}/chat`).then((d) => addChat(d.messages)).catch(() => {});
        };
        socket.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.type === 'ball') {
            lastSeq = m.seq; // on reconnect we ask only for what came after this
            setBalls((old) => [m, ...old.filter((b) => b.seq !== m.seq)].slice(0, 30));
          } else if (m.type === 'commentary') {
            setBalls((old) => old.map((b) => (b.seq === m.ballSeq ? { ...b, commentary: m.text } : b)));
          } else if (m.type === 'chat') addChat([m]);
          else if (m.type === 'summary') setSummary(m);
        };
        socket.onclose = retry;
      } catch { retry(); }
    }
    function retry() {
      if (stopped) return;
      setStatus('Connection lost. Reconnecting…');
      timer = setTimeout(connect, 1500);
    }
    connect();
    return () => { stopped = true; clearTimeout(timer); socket?.close(); };
  }, []);
  return { balls, chat, status, summary };
}

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

function TextForm({ label, button, onSend, voice }) {
  const [hint, setHint] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  function listen() {
    const r = new Speech();
    r.lang = 'en-IN';
    r.onresult = (e) => { setText(e.results[0][0].transcript); setHint('Check the question, then press Ask.'); };
    r.onerror = (e) => setHint(`Voice input failed (${e.error}). Please try again or type instead.`);
    setHint('Listening…');
    r.start();
  }
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      if (await onSend(text)) setText('');
      setBusy(false);
    }}>
      <input aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} required />
      <button disabled={busy}>{busy ? 'Sending…' : button}</button>
      {voice && Speech && <button type="button" onClick={listen}>Speak</button>}
      <p role="status">{hint}</p>
    </form>
  );
}

function Login({ onLogin }) {
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try { onLogin(await request(`/api/auth/${mode}`, Object.fromEntries(new FormData(e.target)))); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return (
    <section>
      <h2>{mode === 'login' ? 'Log in to play and chat' : 'Create an account'}</h2>
      <form onSubmit={submit}>
        {mode === 'signup' && <input name="name" aria-label="Name" placeholder="Name" required />}
        <input name="email" type="email" aria-label="Email" placeholder="Email" required />
        <input name="password" type="password" aria-label="Password" placeholder="Password (6+ characters)" minLength={6} required />
        <button disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}</button>
        <button type="button" disabled={busy} onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}>
          {mode === 'login' ? 'New here? Sign up' : 'Have an account? Log in'}
        </button>
      </form>
      <p className="error" role="alert">{error}</p>
    </section>
  );
}

function badgeOf(b) {
  if (b.wicket) return ['W', 'wicket'];
  if (b.extra === 'wide') return ['WD', 'extra'];
  if (b.extra === 'noball') return ['NB', 'extra'];
  if (b.batterRuns === 4 || b.batterRuns === 6) return [String(b.batterRuns), 'boundary'];
  return [b.batterRuns === 0 ? '•' : String(b.batterRuns), 'dot'];
}

function App() {
  const { balls, chat, status, summary } = useLiveMatch();
  const [session, setSession] = useState(stored);
  const [open, setOpen] = useState(null);
  const [board, setBoard] = useState(null);
  const [notes, setNotes] = useState({});
  const [predBusy, setPredBusy] = useState(false);
  const [predicted, setPredicted] = useState(null);
  const chatRef = useRef(null);

  const save = (s) => {
    setSession(s);
    try { localStorage.setItem('session', JSON.stringify(s)); } catch { /* stays logged in until reload */ }
  };
  const note = (key, text) => setNotes((n) => ({ ...n, [key]: text }));
  async function send(key, path, body, done) {
    try {
      note(key, done(await request(`${BASE}/${path}`, body, session.token)));
      return true;
    } catch (e) {
      if (e.status === 401) save(null);
      note(key, e.message);
      return false;
    }
  }
  const refresh = useCallback(() => {
    request(`${BASE}/predictions/open`).then((d) => setOpen(d.open)).catch(() => setOpen(null));
    request(`${BASE}/leaderboard`).then((d) => setBoard(d.leaderboard)).catch(() => {});
  }, []);
  useEffect(refresh, [refresh, balls[0]?.seq]);
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [chat.length]);

  const last = balls[0];
  return (
    <>
      <header>
        <div className="topbar">
          <h1>Krikbuzz Live</h1>
          <div className="top-actions">
            <span className={`pill ${status === 'Live' ? 'live' : 'warn'}`} role="status">{status}</span>
            {session && <button className="ghost" onClick={() => save(null)}>Log out {session.user.name}</button>}
          </div>
        </div>
        {last ? (
          <>
            <p>{last.battingTeam}, innings {last.innings}</p>
            <p className="score">{last.score.runs}/{last.score.wickets}</p>
            <p>{last.score.overs} overs · Run rate {last.score.runRate}{last.score.target && ` · Target ${last.score.target}`}</p>
            <p className="meta">Batter: {last.batter} · Bowler: {last.bowler}</p>
            <div className="strip" aria-label="Recent balls">
              {balls.slice(0, 6).reverse().map((b) => {
                const [label, kind] = badgeOf(b);
                return <span key={b.seq} className={`chip ${kind}`}>{label}</span>;
              })}
            </div>
          </>
        ) : <p>Loading the score…</p>}
      </header>
      <main>
        {!session && <Login onLogin={save} />}
        <section>
          <h2>Ball by ball</h2>
          {!last && <p>Waiting for the first ball…</p>}
          <ul aria-live="polite">
            {balls.map((b) => {
              const [label, kind] = badgeOf(b);
              return (
                <li key={b.seq}>
                  <span className={`chip ${kind}`}>{label}</span>
                  <strong>{b.over}.{b.ball}</strong> {b.commentary}
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2>Predict the next over</h2>
          {open ? <p>Runs in innings {open.innings}, over {open.over}?</p> : <p>Predictions are closed for now.</p>}
          {['0-5', '6-10', '11+'].map((bucket) => {
            const already = predicted && open && predicted.innings === open.innings && predicted.over === open.over;
            const picked = already && predicted.bucket === bucket;
            return (
              <button key={bucket} className={picked ? 'picked' : ''} disabled={!session || !open || predBusy || already}
                onClick={async () => {
                  setPredBusy(true);
                  const ok = await send('predict', 'predictions', { innings: open.innings, over: open.over, bucket },
                    () => `Saved ${bucket} for over ${open.over}`);
                  if (ok) setPredicted({ innings: open.innings, over: open.over, bucket });
                  setPredBusy(false);
                }}>{bucket}</button>
            );
          })}
          <p role="status">{session ? notes.predict : 'Log in to predict.'}</p>
          <h2>Leaderboard</h2>
          {board === null ? <p>Loading…</p> : board.length === 0 ? <p>No predictions yet.</p> :
            <ol>{board.map((p, i) => <li key={i}>{p.name}: {p.points}</li>)}</ol>}
        </section>
        <section>
          {summary && (
            <>
              <h2>Innings {summary.innings} summary</h2>
              <p>{summary.headline} {summary.score}</p>
              <ul>{summary.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
            </>
          )}
          <h2>Ask the match</h2>
          {session ? (
            <>
              <div className="quick-ask">
                {['What is the score?', 'Who is the top scorer?', 'What is the run rate?', 'Most wickets?'].map((q) => (
                  <button key={q} type="button" className="chip-btn"
                    onClick={() => send('ask', 'ask', { question: q }, (d) => d.answer)}>{q}</button>
                ))}
              </div>
              <TextForm label="Who is the top scorer?" button="Ask" voice
                onSend={(question) => send('ask', 'ask', { question }, (d) => d.answer)} />
            </>
          ) : <p>Log in to ask.</p>}
          <p role="status">{notes.ask}</p>
        </section>
        <section>
          <h2>Fan chat</h2>
          {chat.length === 0 && <p>No messages yet.</p>}
          <ul ref={chatRef} aria-live="polite">{chat.map((m) => <li key={m.id}><strong>{m.name}:</strong> {m.text}</li>)}</ul>
          {session ? <TextForm label="Message" button="Send" onSend={(text) => send('chat', 'chat', { text }, () => '')} /> : <p>Log in to chat.</p>}
          <p className="error" role="alert">{notes.chat}</p>
        </section>
      </main>
    </>
  );
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
createRoot(document.getElementById('root')).render(<App />);
