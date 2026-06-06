import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Activity,
  Bot,
  BrainCircuit,
  CalendarPlus,
  Check,
  CheckCircle2,
  CircleSlash,
  Clock3,
  Hourglass,
  LockKeyhole,
  MessageCircle,
  MessagesSquare,
  Power,
  QrCode,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  Wifi
} from 'lucide-react';
import { API_URL, apiFetch } from './api.js';

const emptyStatus = {
  botEnabled: false,
  ignoreGroups: true,
  cooldownMs: 10000,
  replyApprovalEnabled: false,
  imageUnderstandingEnabled: false,
  personaPreset: 'friendly',
  aiStatus: 'unknown',
  whatsapp: { status: 'offline', qrDataUrl: null, account: null },
  stats: { incoming: 0, outgoing: 0, ignored: 0, errors: 0, commands: 0 }
};

function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

function useSound(enabled) {
  const contextRef = useRef(null);

  return useCallback(function play(type = 'tap') {
    if (!enabled || typeof window === 'undefined') return;

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;

    const context = contextRef.current || new AudioContext();
    contextRef.current = context;

    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const frequencies = {
      tap: [520, 680],
      success: [480, 720, 960],
      message: [620, 820],
      warning: [260, 220],
      error: [190, 130]
    };
    const sequence = frequencies[type] || frequencies.tap;

    oscillator.type = type === 'error' ? 'sawtooth' : 'sine';
    oscillator.frequency.setValueAtTime(sequence[0], now);
    sequence.forEach((frequency, index) => {
      oscillator.frequency.linearRampToValueAtTime(frequency, now + index * 0.055);
    });

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(type === 'message' ? 0.055 : 0.04, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.26);
  }, [enabled]);
}

function StatusPill({ label, tone = 'cyan', pulse = false }) {
  const tones = {
    cyan: 'border-cyan-300/30 bg-cyan-400/10 text-cyan-100',
    green: 'border-emerald-300/30 bg-emerald-400/10 text-emerald-100',
    amber: 'border-amber-300/30 bg-amber-400/10 text-amber-100',
    rose: 'border-rose-300/30 bg-rose-400/10 text-rose-100',
    violet: 'border-violet-300/30 bg-violet-400/10 text-violet-100'
  };

  return (
    <span className={classNames('status-pill', tones[tone], pulse ? 'status-pulse' : '')}>
      {label}
    </span>
  );
}

function AuthPanel({ credentials, setCredentials, onConnect, error, soundEnabled, setSoundEnabled }) {
  return (
    <main className="login-stage">
      <div className="ambient-grid" />
      <section className="login-shell">
        <div className="login-brand">
          <div className="brand-mark">
            <Bot size={28} />
          </div>
          <div>
            <p className="eyebrow">Personal WhatsApp Automation</p>
            <h1>WhatsApp AI Assistant</h1>
          </div>
        </div>

        <div className="login-card">
          <div className="login-card-header">
            <div className="icon-tile bg-cyan-400/15 text-cyan-200">
              <LockKeyhole size={21} />
            </div>
            <div>
              <h2>Secure Control</h2>
              <p>Protected local dashboard</p>
            </div>
          </div>

          <div className="login-fields">
            <label>
              <span>Username</span>
              <input
                className="field"
                placeholder="admin"
                value={credentials.username}
                onChange={(event) => setCredentials((prev) => ({ ...prev, username: event.target.value }))}
              />
            </label>
            <label>
              <span>Password</span>
              <input
                className="field"
                placeholder="Dashboard password"
                type="password"
                value={credentials.password}
                onChange={(event) => setCredentials((prev) => ({ ...prev, password: event.target.value }))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onConnect();
                }}
              />
            </label>
            {error ? <p className="auth-error">{error}</p> : null}
          </div>

          <div className="login-actions">
            <button className="primary-button" onClick={onConnect}>
              <ShieldCheck size={18} />
              Open Dashboard
            </button>
            <button
              className="icon-button"
              title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
              onClick={() => setSoundEnabled((value) => !value)}
            >
              {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}

function StatCard({ icon: Icon, label, value, detail, tone }) {
  return (
    <div className="stat-card">
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value">{value}</p>
        <p className="stat-detail">{detail}</p>
      </div>
      <div className={classNames('icon-tile', tone)}>
        <Icon size={22} />
      </div>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, action }) {
  return (
    <div className="section-header">
      <h2 className="panel-title">
        <Icon size={18} />
        {title}
      </h2>
      {action}
    </div>
  );
}

function MessageRow({ item }) {
  const isIncoming = item.direction === 'incoming';
  const isOutgoing = item.direction === 'outgoing';
  const isIgnored = item.status === 'ignored';

  return (
    <div className={classNames('message-row', isOutgoing ? 'is-outgoing' : '', isIgnored ? 'is-ignored' : '')}>
      <div className="message-marker">
        {isOutgoing ? <Send size={15} /> : isIncoming ? <MessageCircle size={15} /> : <CircleSlash size={15} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="message-topline">
          <div className="min-w-0">
            <p className="message-name">{item.contactName || item.chatId || 'System'}</p>
            <p className="message-time">{new Date(item.createdAt).toLocaleString()}</p>
          </div>
          <StatusPill
            label={item.status || item.direction}
            tone={isOutgoing ? 'green' : isIncoming ? 'cyan' : isIgnored ? 'amber' : 'rose'}
          />
        </div>
        <p className="message-body">{item.body || item.aiReply || item.reason || 'No text content'}</p>
        {isIgnored && item.reason ? <p className="reason-chip">Reason: {item.reason}</p> : null}
        {item.aiReply && item.body ? <p className="reply-preview">{item.aiReply}</p> : null}
      </div>
    </div>
  );
}

function ConnectionPanel({ status, onRefresh }) {
  return (
    <div className="panel-card">
      <SectionHeader
        icon={QrCode}
        title="Connection"
        action={(
          <button className="icon-button" title="Refresh status" onClick={onRefresh}>
            <RefreshCw size={17} />
          </button>
        )}
      />
      {status.whatsapp.qrDataUrl ? (
        <div className="qr-frame">
          <div className="scan-line" />
          <img src={status.whatsapp.qrDataUrl} alt="WhatsApp QR code" />
        </div>
      ) : (
        <div className="connection-state">
          <div className="connection-orbit">
            <Wifi size={28} />
          </div>
          <p>{status.whatsapp.account ? `Connected as ${status.whatsapp.account}` : 'Waiting for WhatsApp connection'}</p>
          <StatusPill label={status.whatsapp.status} tone={status.whatsapp.status === 'ready' ? 'green' : 'amber'} />
        </div>
      )}
    </div>
  );
}

function RulesPanel({ status, updateSettings }) {
  return (
    <div className="panel-card">
      <SectionHeader icon={ShieldCheck} title="Reply Rules" />
      <div className="control-stack">
        <label className="switch-row">
          <span>Ignore groups</span>
          <input
            type="checkbox"
            checked={status.ignoreGroups}
            onChange={(event) => updateSettings({ ignoreGroups: event.target.checked })}
          />
        </label>
        <label className="switch-row">
          <span>Approval mode</span>
          <input
            type="checkbox"
            checked={status.replyApprovalEnabled}
            onChange={(event) => updateSettings({ replyApprovalEnabled: event.target.checked })}
          />
        </label>
        <label className="switch-row">
          <span>Image understanding</span>
          <input
            type="checkbox"
            checked={status.imageUnderstandingEnabled}
            onChange={(event) => updateSettings({ imageUnderstandingEnabled: event.target.checked })}
          />
        </label>
        <label className="field-label">
          <span>Cooldown seconds</span>
          <input
            className="field"
            type="number"
            min="1"
            value={Math.round(status.cooldownMs / 1000)}
            onChange={(event) => updateSettings({ cooldownMs: Number(event.target.value) * 1000 })}
          />
        </label>
      </div>
    </div>
  );
}

function PersonaPanel({ status, updateSettings }) {
  const personas = [
    ['friendly', 'Friendly'],
    ['professional', 'Professional'],
    ['telugu_friend', 'Telugu Friend'],
    ['study', 'Study Helper'],
    ['short', 'Short Reply']
  ];

  return (
    <div className="panel-card">
      <SectionHeader icon={Wand2} title="Persona Presets" />
      <div className="persona-grid">
        {personas.map(([value, label]) => (
          <button
            key={value}
            className={classNames('persona-button', status.personaPreset === value ? 'is-active' : '')}
            onClick={() => updateSettings({ personaPreset: value })}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AiTestPanel({ testMessage, setTestMessage, runAiTest, testReply }) {
  return (
    <div className="panel-card">
      <SectionHeader icon={Radio} title="AI Console" />
      <textarea
        className="field mt-4 min-h-24"
        value={testMessage}
        onChange={(event) => setTestMessage(event.target.value)}
      />
      <button className="secondary-button mt-3 w-full" onClick={runAiTest}>
        <Sparkles size={17} />
        Generate Reply
      </button>
      {testReply ? <p className="test-reply">{testReply}</p> : null}
    </div>
  );
}

function TopContacts({ rules }) {
  return (
    <div className="panel-card">
      <SectionHeader
        icon={Users}
        title="Contact Rules"
        action={<StatusPill label={`${rules.length} contacts`} tone="green" />}
      />
      <div className="contact-grid">
        {rules.slice(0, 8).map((rule) => (
          <div key={rule.contactId} className="contact-card">
            <div className="contact-avatar">{(rule.displayName || rule.contactId || '?').slice(0, 1).toUpperCase()}</div>
            <div className="min-w-0">
              <p>{rule.displayName || rule.contactId}</p>
              <span>{rule.mode || 'normal'} - {rule.enabled === false ? 'disabled' : 'enabled'}</span>
            </div>
          </div>
        ))}
        {!rules.length ? <p className="empty-note">No contact rules yet.</p> : null}
      </div>
    </div>
  );
}

function ApprovalPanel({ approvals, approveApproval, rejectApproval }) {
  return (
    <div className="panel-card">
      <SectionHeader
        icon={Hourglass}
        title="Approval Queue"
        action={<StatusPill label={`${approvals.length} pending`} tone={approvals.length ? 'amber' : 'green'} />}
      />
      <div className="mini-list">
        {approvals.map((approval) => (
          <div className="mini-item" key={approval.id}>
            <div>
              <p>{approval.contactName || approval.chatId}</p>
              <span>{approval.body || approval.mediaType || 'Media message'}</span>
              <strong>{approval.reply}</strong>
            </div>
            <div className="mini-actions">
              <button className="icon-button" title="Approve and send" onClick={() => approveApproval(approval.id)}>
                <Check size={17} />
              </button>
              <button className="icon-button" title="Reject" onClick={() => rejectApproval(approval.id)}>
                <CircleSlash size={17} />
              </button>
            </div>
          </div>
        ))}
        {!approvals.length ? <p className="empty-note">No drafts waiting for approval.</p> : null}
      </div>
    </div>
  );
}

function ReminderPanel({ reminders, reminderForm, setReminderForm, createReminder, cancelReminder }) {
  return (
    <div className="panel-card">
      <SectionHeader
        icon={CalendarPlus}
        title="Reminders"
        action={<StatusPill label={`${reminders.length} active`} tone="violet" />}
      />
      <div className="reminder-form">
        <input
          className="field"
          placeholder="WhatsApp chatId"
          value={reminderForm.chatId}
          onChange={(event) => setReminderForm((prev) => ({ ...prev, chatId: event.target.value }))}
        />
        <input
          className="field"
          placeholder="Reminder text"
          value={reminderForm.text}
          onChange={(event) => setReminderForm((prev) => ({ ...prev, text: event.target.value }))}
        />
        <input
          className="field"
          type="number"
          min="1"
          value={reminderForm.delayMinutes}
          onChange={(event) => setReminderForm((prev) => ({ ...prev, delayMinutes: event.target.value }))}
        />
        <button className="secondary-button" onClick={createReminder}>
          <Clock3 size={16} />
          Schedule
        </button>
      </div>
      <div className="mini-list">
        {reminders.slice(0, 6).map((reminder) => (
          <div className="mini-item" key={reminder.id}>
            <div>
              <p>{reminder.text}</p>
              <span>{reminder.chatId} - {new Date(reminder.dueAt).toLocaleString()}</span>
            </div>
            <button className="icon-button" title="Cancel reminder" onClick={() => cancelReminder(reminder.id)}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {!reminders.length ? <p className="empty-note">Use WhatsApp command !remind 10m text or schedule here.</p> : null}
      </div>
    </div>
  );
}

function App() {
  const [credentials, setCredentials] = useState(() => {
    const saved = localStorage.getItem('assistant-auth');
    return saved ? JSON.parse(saved) : { username: 'admin', password: '' };
  });
  const [authenticated, setAuthenticated] = useState(false);
  const [status, setStatus] = useState(emptyStatus);
  const [messages, setMessages] = useState([]);
  const [rules, setRules] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [error, setError] = useState('');
  const [testMessage, setTestMessage] = useState('Can you reply in a friendly short tone?');
  const [testReply, setTestReply] = useState('');
  const [reminderForm, setReminderForm] = useState({ chatId: '', text: '', delayMinutes: '10' });
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('assistant-sound') !== 'off');
  const playSound = useSound(soundEnabled);

  const whatsappTone = useMemo(() => {
    if (status.whatsapp.status === 'ready') return 'green';
    if (status.whatsapp.status === 'qr' || status.whatsapp.status === 'authenticated') return 'amber';
    if (status.whatsapp.status === 'auth_failure' || status.whatsapp.status === 'disconnected') return 'rose';
    return 'cyan';
  }, [status.whatsapp.status]);

  const aiTone = useMemo(() => {
    if (status.aiStatus === 'ready') return 'green';
    if (status.aiStatus === 'thinking') return 'violet';
    if (status.aiStatus === 'error') return 'rose';
    return 'amber';
  }, [status.aiStatus]);

  const latestMessageId = messages[0]?.messageId || messages[0]?.createdAt || '';
  const latestMessageStatus = messages[0]?.status || '';

  useEffect(() => {
    localStorage.setItem('assistant-sound', soundEnabled ? 'on' : 'off');
  }, [soundEnabled]);

  useEffect(() => {
    if (!authenticated || !latestMessageId) return;
    playSound(latestMessageStatus === 'ignored' ? 'warning' : 'message');
  }, [authenticated, latestMessageId, latestMessageStatus, playSound]);

  async function loadInitial() {
    setError('');
    const [statusData, messageData, rulesData, approvalData, reminderData] = await Promise.all([
      apiFetch('/api/status', {}, credentials),
      apiFetch('/api/messages?limit=80', {}, credentials),
      apiFetch('/api/rules', {}, credentials),
      apiFetch('/api/approvals', {}, credentials),
      apiFetch('/api/reminders', {}, credentials)
    ]);
    setStatus(statusData);
    setMessages(messageData.messages || []);
    setRules(rulesData.rules || []);
    setApprovals(approvalData.approvals || []);
    setReminders(reminderData.reminders || []);
    setAuthenticated(true);
    playSound('success');
    localStorage.setItem('assistant-auth', JSON.stringify(credentials));
  }

  useEffect(() => {
    if (!authenticated) return undefined;

    const socket = io(API_URL);
    socket.on('status:update', setStatus);
    socket.on('messages:recent', setMessages);
    socket.on('message:new', (message) => setMessages((prev) => [message, ...prev].slice(0, 100)));
    socket.on('approval:new', (approval) => setApprovals((prev) => [approval, ...prev].filter((item) => item.status === 'pending')));
    socket.on('approval:update', setApprovals);
    socket.on('reminders:update', setReminders);

    return () => socket.disconnect();
  }, [authenticated]);

  async function toggleBot() {
    const next = await apiFetch('/api/bot/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled: !status.botEnabled })
    }, credentials);
    setStatus(next);
    playSound(next.botEnabled ? 'success' : 'warning');
  }

  async function updateSettings(patch) {
    const next = await apiFetch('/api/settings', {
      method: 'POST',
      body: JSON.stringify(patch)
    }, credentials);
    setStatus(next);
    playSound('tap');
  }

  async function runAiTest() {
    setTestReply('Thinking...');
    const data = await apiFetch('/api/test-ai', {
      method: 'POST',
      body: JSON.stringify({ message: testMessage })
    }, credentials);
    setTestReply(data.reply);
    playSound(data.reply?.startsWith('AI could not') ? 'error' : 'success');
  }

  async function approveApproval(id) {
    const data = await apiFetch(`/api/approvals/${id}/approve`, { method: 'POST' }, credentials);
    setApprovals(data.approvals || []);
    playSound('success');
  }

  async function rejectApproval(id) {
    const data = await apiFetch(`/api/approvals/${id}/reject`, { method: 'POST' }, credentials);
    setApprovals(data.approvals || []);
    playSound('warning');
  }

  async function createReminder() {
    const data = await apiFetch('/api/reminders', {
      method: 'POST',
      body: JSON.stringify(reminderForm)
    }, credentials);
    setReminders(data.reminders || []);
    setReminderForm((prev) => ({ ...prev, text: '' }));
    playSound('success');
  }

  async function cancelReminder(id) {
    const data = await apiFetch(`/api/reminders/${id}`, { method: 'DELETE' }, credentials);
    setReminders(data.reminders || []);
    playSound('warning');
  }

  if (!authenticated) {
    return (
      <AuthPanel
        credentials={credentials}
        setCredentials={setCredentials}
        error={error}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        onConnect={() => loadInitial().catch((err) => {
          setError(err.message);
          playSound('error');
        })}
      />
    );
  }

  return (
    <main className="app-shell">
      <div className="ambient-grid" />
      <div className="dashboard-frame">
        <header className="command-header">
          <div className="brand-group">
            <div className="brand-mark compact">
              <Bot size={24} />
            </div>
            <div>
              <p className="eyebrow">Realtime Personal Assistant</p>
              <h1>WhatsApp AI Assistant</h1>
            </div>
          </div>
          <div className="header-actions">
            <StatusPill label={`WhatsApp ${status.whatsapp.status}`} tone={whatsappTone} pulse={status.whatsapp.status === 'ready'} />
            <StatusPill label={`AI ${status.aiStatus}`} tone={aiTone} pulse={status.aiStatus === 'thinking'} />
            <button
              className="icon-button"
              title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
              onClick={() => {
                setSoundEnabled((value) => !value);
                playSound('tap');
              }}
            >
              {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button className={classNames('toggle-button', status.botEnabled ? 'is-on' : '')} onClick={toggleBot}>
              <Power size={17} />
              {status.botEnabled ? 'Automation on' : 'Automation off'}
            </button>
          </div>
        </header>

        <section className="stats-grid">
          <StatCard icon={MessagesSquare} label="Incoming" value={status.stats.incoming} detail="Messages captured" tone="bg-cyan-400/15 text-cyan-200" />
          <StatCard icon={BrainCircuit} label="AI Replies" value={status.stats.outgoing} detail="Responses sent" tone="bg-emerald-400/15 text-emerald-200" />
          <StatCard icon={Clock3} label="Ignored" value={status.stats.ignored} detail="Protected by rules" tone="bg-amber-400/15 text-amber-200" />
          <StatCard icon={Activity} label="Errors" value={status.stats.errors} detail="Provider issues" tone="bg-rose-400/15 text-rose-200" />
        </section>

        <section className="content-grid">
          <div className="side-stack">
            <ConnectionPanel status={status} onRefresh={() => loadInitial().catch((err) => setError(err.message))} />
            <RulesPanel status={status} updateSettings={updateSettings} />
            <PersonaPanel status={status} updateSettings={updateSettings} />
            <AiTestPanel
              testMessage={testMessage}
              setTestMessage={setTestMessage}
              runAiTest={() => runAiTest().catch((err) => {
                setTestReply(err.message);
                playSound('error');
              })}
              testReply={testReply}
            />
            <ReminderPanel
              reminders={reminders}
              reminderForm={reminderForm}
              setReminderForm={setReminderForm}
              createReminder={() => createReminder().catch((err) => {
                setTestReply(err.message);
                playSound('error');
              })}
              cancelReminder={(id) => cancelReminder(id).catch(() => playSound('error'))}
            />
          </div>

          <div className="main-stack">
            <div className="panel-card messages-panel">
              <SectionHeader
                icon={MessageCircle}
                title="Live Messages"
                action={<StatusPill label={`${messages.length} visible`} tone="cyan" />}
              />
              <div className="message-list">
                {messages.length ? messages.map((item, index) => (
                  <MessageRow key={`${item.messageId || item.createdAt || index}-${index}`} item={item} />
                )) : (
                  <div className="empty-state">
                    <CheckCircle2 size={28} />
                    No messages logged yet.
                  </div>
                )}
              </div>
            </div>

            <TopContacts rules={rules} />
            <ApprovalPanel
              approvals={approvals}
              approveApproval={(id) => approveApproval(id).catch(() => playSound('error'))}
              rejectApproval={(id) => rejectApproval(id).catch(() => playSound('error'))}
            />
          </div>
        </section>
      </div>
    </main>
  );
}

export default App;
