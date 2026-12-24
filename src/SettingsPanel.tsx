import { useEffect, useState } from 'react';
import { AudioLines, Brain, Check, Clapperboard, Clock3, FolderOpen, ImagePlus, Library, ShieldCheck, Sparkles, Youtube } from './icons';
import type { AIProvider, DesktopApi, LibraryIndex, YouTubeChannel } from './types';

type ProviderId = AIProvider;

export default function SettingsPanel({
  desktop,
  claude,
  codex,
  opencode,
  onProvider,
  onOpenChannels,
}: {
  desktop: DesktopApi | undefined;
  claude: boolean | null;
  codex: boolean | null;
  opencode: boolean | null;
  onProvider?: (provider: string) => void;
  onOpenChannels?: () => void;
}) {
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [message, setMessage] = useState('');
  const [channels, setChannels] = useState<YouTubeChannel[]>([]);
  const [youtubeError, setYoutubeError] = useState('');
  const [connectingYouTube, setConnectingYouTube] = useState(false);
  const [testingProvider, setTestingProvider] = useState<ProviderId | null>(null);
  const [testedProviders, setTestedProviders] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [status, setStatus] = useState<{
    ffmpeg?: boolean;
    whisper?: boolean;
    blender?: boolean;
    modern_gl?: boolean;
    codex?: boolean;
    opencode?: boolean;
    workspace?: string;
  }>({});
  const [library, setLibrary] = useState<LibraryIndex | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'All' | 'AI Brain' | 'Local Tools' | 'Media & Flow' | 'YouTube'>('All');

  const loadAll = async () => {
    if (!desktop) return;
    setRefreshing(true);
    try {
      const [settingsRes, statusRes, libRes] = await Promise.all([
        desktop.getSettings(),
        desktop.getStatus(),
        desktop.libraryList?.().catch(() => null),
      ]);
      setValues(settingsRes);
      if (settingsRes.youtube_connected) {
        try {
          setChannels(await desktop.youtubeChannels());
          setYoutubeError('');
        } catch (e) {
          setChannels([]);
          setYoutubeError((e as Error).message);
        }
      } else {
        setChannels([]);
        setYoutubeError('');
      }
      setStatus({
        ffmpeg: statusRes.ffmpeg,
        whisper: statusRes.whisper,
        blender: statusRes.blender,
        modern_gl: statusRes.modern_gl,
        codex: statusRes.codex,
        opencode: statusRes.opencode,
        workspace: statusRes.workspace,
      });
      if (libRes) setLibrary(libRes);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [desktop]);

  const connect = async () => {
    if (!desktop) return;
    setConnectingYouTube(true);
    setYoutubeError('');
    try {
      const list = await desktop.connectYouTube();
      setChannels(list);
      setValues(await desktop.getSettings());
      setMessage(list.length ? `Connected ${list.map((c) => c.title).join(', ')}.` : 'Sign-in completed, but Google returned no YouTube channel.');
    } catch (e) {
      const error = (e as Error).message;
      setYoutubeError(error);
      setMessage(error);
    } finally {
      setConnectingYouTube(false);
    }
  };

  const selectAI = async (provider: ProviderId) => {
    if (!desktop) return;
    try {
      setValues(await desktop.setSetting('ai_provider', provider));
      onProvider?.(provider);
      const label = provider === 'codex' ? 'Codex' : provider === 'claude' ? 'Claude Code' : 'OpenCode';
      setMessage(`${label} is selected for the next AI-assisted stage. Selecting it does not send a model request.`);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const testProvider = async (provider: ProviderId) => {
    if (!desktop) return;
    setTestingProvider(provider);
    setMessage('');
    try {
      await desktop.testAIProvider(provider);
      setTestedProviders(previous => ({ ...previous, [provider]: true }));
      const label = provider === 'codex' ? 'Codex' : provider === 'claude' ? 'Claude Code' : 'OpenCode';
      setMessage(`${label} returned the expected model-test response. This used one model request.`);
    } catch (e) {
      setTestedProviders(previous => ({ ...previous, [provider]: false }));
      setMessage((e as Error).message);
    } finally {
      setTestingProvider(null);
    }
  };

  const openFlow = async () => {
    try {
      await desktop?.openGoogleFlow?.();
      setMessage('Google Flow opened. Generate and download your environment PNGs, then import them from the 3D build panel.');
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const refreshPool = async () => {
    if (!desktop?.libraryRefresh) return;
    setRefreshing(true);
    try {
      const next = await desktop.libraryRefresh();
      setLibrary(next);
      setMessage(
        next.exists
          ? `Asset pool refreshed: ${next.counts.characters} characters, ${next.counts.environments} environments across ${next.counts.packs} packs.`
          : `No CC0 library folder found at ${next.root}.`
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  };

  const activeProvider = (String(values.ai_provider || 'codex') as ProviderId);
  const showGroup = (group: 'AI Brain' | 'Local Tools' | 'Media & Flow' | 'YouTube') => tab === 'All' || tab === group;

  const providers: {
    id: ProviderId;
    name: string;
    ready: boolean | null | undefined;
    copy: string;
    hint: string;
  }[] = [
    {
      id: 'claude',
      name: 'Claude Code CLI',
      ready: claude,
      copy: 'Runs script, build, review, and scene-fix stages through your Claude Code CLI.',
      hint: 'Test model sends one short request. Sign in with `claude login` if it fails.',
    },
    {
      id: 'codex',
      name: 'OpenAI Codex CLI',
      ready: status.codex ?? codex,
      copy: 'Runs script, build, review, and scene-fix stages through your Codex CLI.',
      hint: 'Test model sends one short request. Sign in with `codex login` if it fails.',
    },
    {
      id: 'opencode',
      name: 'OpenCode CLI',
      ready: status.opencode ?? opencode,
      copy: 'Runs script, build, review, and scene-fix stages through your OpenCode CLI.',
      hint: 'Test model sends one short request. Configure a provider in OpenCode if it fails.',
    },
  ];
  const youtubeConnected = Boolean(values.youtube_connected && !youtubeError);

  return (
    <div className="settings-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">ORBITAL DESK / SYSTEM</p>
          <h1>Settings</h1>
          <p>Check whether a CLI is installed, test a real model response, then choose which CLI powers the next AI-assisted stage.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="soft-button" disabled={!desktop || refreshing} onClick={() => void loadAll()}>
            {refreshing ? 'Checking…' : 'Refresh checks'}
          </button>
          <div className="segmented">
            {(['All', 'AI Brain', 'Local Tools', 'Media & Flow', 'YouTube'] as const).map((t) => (
              <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </header>

      {showGroup('AI Brain') && (
        <section className="settings-section">
          <div className="insp-rule-head">
            <span>AI BRAIN &amp; CLI PROVIDERS</span>
            <i />
            <small>SELECTED: {activeProvider.toUpperCase()}{testedProviders[activeProvider] ? ' · MODEL TEST PASSED' : ''}</small>
          </div>
          <div className="settings-provider-grid">
            {providers.map((p) => {
              const isActive = activeProvider === p.id;
              return (
                <div key={p.id} className={isActive ? 'settings-card active-provider' : 'settings-card'}>
                  <div className="settings-card-head">
                    <div className="settings-icon">
                      {p.id === 'claude' ? <Sparkles size={17} /> : <Brain size={17} />}
                    </div>
                    <span className={p.ready ? 'connection connected' : 'connection'}>
                      <span />
                      {p.ready ? 'CLI installed' : 'Not installed'}
                    </span>
                    {testedProviders[p.id] && <span className="provider-test-passed">Model tested</span>}
                  </div>
                  <h3>{p.name}</h3>
                  <p>{p.copy}</p>
                    <small className="settings-provider-hint">{p.hint}</small>
                    <div className="settings-provider-actions">
                      <button
                        type="button"
                        className="soft-button"
                        disabled={!desktop || !p.ready || testingProvider !== null}
                        onClick={() => void testProvider(p.id)}
                      >
                        {testingProvider === p.id ? 'Testing model…' : 'Test model'}
                      </button>
                    <button
                      type="button"
                      className={isActive ? 'primary light' : 'soft-button'}
                        disabled={!desktop || !p.ready || isActive}
                      onClick={() => void selectAI(p.id)}
                    >
                      {isActive ? (
                        <>
                            <Check size={14} /> Selected
                        </>
                      ) : (
                          'Use for AI stages'
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showGroup('Local Tools') && (
        <section className="settings-section">
          <div className="insp-rule-head">
            <span>LOCAL ENGINE &amp; STORAGE</span>
            <i />
            <small>ON THIS MACHINE</small>
          </div>
          <div className="settings-grid">
            <div className="settings-card">
              <div className="settings-card-head">
                <div className="settings-icon">
                  <Clapperboard size={17} />
                </div>
                <span className={status.blender ? 'connection connected' : 'connection'}>
                  <span />
                  {status.blender ? 'Detected' : 'Not detected'}
                </span>
              </div>
              <h3>Blender 3D Renderer</h3>
              <p>Powers 3D Documentary plates and Blender-backed toon renders alongside Three.js.</p>
              <small>Install Blender 4.x+ if you want local EEVEE rendering.</small>
            </div>

            <div className="settings-card">
              <div className="settings-card-head">
                <div className="settings-icon">
                  <Clapperboard size={17} />
                </div>
                <span className={status.modern_gl ? 'connection connected' : 'connection'}>
                  <span />
                  {status.modern_gl ? 'Ready' : 'Setup on first use'}
                </span>
              </div>
              <h3>NoCodeHack ModernGL Renderer</h3>
              <p>Runs the vendored Python/ModernGL engine alongside Three.js and Blender.</p>
              <label>
                Python executable
                <input
                  value={String(values.python_bin || '')}
                  placeholder="Leave blank to create a managed runtime"
                  onChange={event => setValues(previous => ({ ...previous, python_bin: event.target.value }))}
                />
              </label>
              <button
                type="button"
                className="soft-button"
                disabled={!desktop}
                onClick={async () => {
                  try {
                    setValues(await desktop?.setSetting('python_bin', String(values.python_bin || '')) || values);
                    setMessage('Python executable saved. Refresh checks to verify the ModernGL runtime.');
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                Save Python path
              </button>
            </div>

            <div className="settings-card">
              <div className="settings-card-head">
                <div className="settings-icon">
                  <AudioLines size={17} />
                </div>
                <span className={status.ffmpeg ? 'connection connected' : 'connection'}>
                  <span />
                  {status.ffmpeg ? 'Ready' : 'Not detected'}
                </span>
              </div>
              <h3>FFmpeg Audio &amp; Export</h3>
              <p>Cleans voiceovers, mixes stems, and encodes final 9:16 and 16:9 MP4 exports.</p>
              <small>Bundled or available on PATH for local encoding.</small>
            </div>

            <div className="settings-card">
              <div className="settings-card-head">
                <div className="settings-icon">
                  <Clock3 size={17} />
                </div>
                <span className={status.whisper ? 'connection connected' : 'connection'}>
                  <span />
                  {status.whisper ? 'Ready' : 'Not detected'}
                </span>
              </div>
              <h3>Whisper Word Timing</h3>
              <p>Aligns spoken narration words locally for captions and beat-locked cuts.</p>
              <small>Optional if your voiceover provider returns timestamps directly.</small>
            </div>

            <div className="settings-card">
              <div className="settings-card-head">
                <div className="settings-icon">
                  <FolderOpen size={17} />
                </div>
                <span className={library?.exists ? 'connection connected' : 'connection'}>
                  <span />
                  {library?.exists ? `${library.counts.packs} packs` : 'No pool'}
                </span>
              </div>
              <h3>Workspace &amp; Asset Pool</h3>
              <p>Local directory for projects, exports, and auto-reused CC0 `.glb` packs.</p>
              {status.workspace && <code className="settings-path">{status.workspace}</code>}
              {library && (
                <div className="settings-card-foot">
                  <small>
                    {library.exists
                      ? `${library.counts.characters} characters · ${library.counts.environments} sets`
                      : `Pool path: ${library.root}`}
                  </small>
                  <button type="button" className="soft-button" disabled={!desktop || refreshing} onClick={() => void refreshPool()}>
                    <Library size={14} /> Refresh pool
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {(showGroup('Media & Flow') || showGroup('YouTube')) && (
        <section className="settings-section">
          <div className="insp-rule-head">
            <span>MEDIA &amp; PUBLISHING</span>
            <i />
            <small>EXTERNAL CONNECTIONS</small>
          </div>
          <div className="settings-grid">
            {showGroup('Media & Flow') && (
              <div className="settings-card flow-settings-card">
                <div className="settings-card-head">
                  <div className="settings-icon">
                    <ImagePlus size={17} />
                  </div>
                  <span className="connection connected">
                    <span />
                    Browser handoff
                  </span>
                </div>
                <h3>Google Flow</h3>
                <p>Open Flow to generate scene artwork and import downloaded PNGs directly into your 3D project.</p>
                <div className="settings-card-foot">
                  <small>Local engine handles timing, camera, and export.</small>
                  <button className="primary light" disabled={!desktop || !desktop.openGoogleFlow} onClick={() => void openFlow()}>
                    Open Google Flow
                  </button>
                </div>
              </div>
            )}

            {showGroup('YouTube') && (
              <div className="settings-card">
                <div className="settings-card-head">
                  <div className="settings-icon">
                    <Youtube size={17} />
                  </div>
                  <span className={youtubeConnected ? 'connection connected' : 'connection'}>
                    <span />
                    {youtubeError ? 'Reconnect needed' : youtubeConnected ? 'Connected' : 'Not connected'}
                  </span>
                </div>
                <h3>YouTube Account</h3>
                <p>Sign in through Google's browser window to enable uploads and account-level channel analytics.</p>
                <div className="settings-card-foot">
                  <small>
                    {channels.length ? channels.map((c) => `${c.title} · ${c.subscriberCount === null ? 'hidden subscribers' : `${c.subscriberCount.toLocaleString()} subscribers`}`).join(', ') : youtubeError || 'Google sign-in is required; Creatorize will not connect without your approval.'}
                  </small>
                  <button className="primary light" disabled={!desktop || connectingYouTube} onClick={() => void connect()}>
                    <ShieldCheck size={14} /> {connectingYouTube ? 'Waiting for sign-in…' : values.youtube_connected ? 'Reconnect' : 'Connect YouTube'}
                  </button>
                </div>
                {youtubeConnected && <button type="button" className="soft-button settings-channel-link" onClick={onOpenChannels}>View channel analytics</button>}
              </div>
            )}
          </div>
        </section>
      )}

      {message && <div className="setup-note">{message}</div>}
      {!desktop && <div className="setup-note">Open the Electron desktop app to configure local tools and providers.</div>}
    </div>
  );
}
