import { useEffect, useState } from 'react';
import { ShieldCheck, Youtube } from './icons';
import type { DesktopApi, YouTubeChannel, YouTubeChannelAnalytics } from './types';

const number = (value: number) => new Intl.NumberFormat().format(value);
const duration = (seconds: number) => {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function ChannelDashboard({ desktop }: { desktop: DesktopApi | undefined }) {
  const [channels, setChannels] = useState<YouTubeChannel[]>([]);
  const [channelId, setChannelId] = useState('');
  const [analytics, setAnalytics] = useState<YouTubeChannelAnalytics | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = async (id: string) => {
    if (!desktop || !id) return;
    setChannelId(id);
    setAnalytics(null);
    setError('');
    setLoading(true);
    try {
      setAnalytics(await desktop.youtubeChannelAnalytics(id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const refresh = async () => {
    if (!desktop) return;
    setError('');
    setAnalytics(null);
    setLoading(true);
    try {
      const settings = await desktop.getSettings();
      if (!settings.youtube_connected) {
        setConnected(false);
        setChannels([]);
        setChannelId('');
        setAnalytics(null);
        return;
      }
      setConnected(true);
      const list = await desktop.youtubeChannels();
      setChannels(list);
      if (!list.length) {
        setChannelId('');
        setAnalytics(null);
        setError('No YouTube channel was returned for this account.');
        return;
      }
      const selected = list.find(channel => channel.id === channelId) || list[0];
      setChannelId(selected.id);
      setAnalytics(await desktop.youtubeChannelAnalytics(selected.id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, [desktop]);

  const connect = async () => {
    if (!desktop) return;
    setConnecting(true);
    setError('');
    try {
      const list = await desktop.connectYouTube();
      setChannels(list);
      setConnected(true);
      if (!list.length) throw new Error('YouTube sign-in completed, but no channel was returned.');
      await loadAnalytics(list[0].id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setConnecting(false);
    }
  };

  const data = analytics;
  const maxViews = Math.max(1, ...(data?.daily.map(day => day.views) || []));
  const chartPoints = (data?.daily || []).map((day, index, days) => {
    const x = days.length < 2 ? 320 : 20 + (index / (days.length - 1)) * 600;
    const y = 102 - (day.views / maxViews) * 82;
    return `${x},${y}`;
  }).join(' ');
  const stats = data?.summary;
  const channel = channels.find(item => item.id === channelId);

  return (
    <section className="channel-dashboard">
      <header className="channel-dashboard-header">
        <div>
          <div className="insp-rule-head"><span>YOUTUBE CHANNEL ANALYTICS</span><i /><small>{data ? `${data.startDate} – ${data.endDate}` : 'ACCOUNT OVERVIEW'}</small></div>
          <h2>{channel?.title || 'Channel performance'}</h2>
          <p>Lifetime channel totals and recent performance. YouTube reporting can lag by up to 48 hours.</p>
        </div>
        <div className="channel-dashboard-actions">
          {channels.length > 1 && (
            <select className="select" value={channelId} onChange={event => void loadAnalytics(event.target.value)} disabled={loading}>
              {channels.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          )}
          {connected && (
            <button type="button" className="soft-button" onClick={() => void refresh()} disabled={!desktop || loading}>
              Refresh
            </button>
          )}
        </div>
      </header>

      {!connected ? (
        <>
          {error && <div className="channel-dashboard-error">{error}</div>}
          <div className="channel-connect-card">
            <div className="settings-icon"><Youtube size={18} /></div>
            <div><strong>Connect your YouTube account</strong><p>Sign in in Google's browser window to load channel analytics. Creatorize will not connect until you approve access.</p></div>
            <button type="button" className="primary light" onClick={() => void connect()} disabled={!desktop || connecting}>
              <ShieldCheck size={14} /> {connecting ? 'Waiting for sign-in…' : 'Connect YouTube'}
            </button>
          </div>
        </>
      ) : (
        <>
          {error && <div className="channel-dashboard-error">{error}<button type="button" className="soft-button" onClick={() => void connect()} disabled={!desktop || connecting}>{connecting ? 'Waiting…' : 'Reconnect'}</button></div>}
          {loading && <p className="channel-dashboard-state">Loading channel analytics…</p>}
          {stats && channel && (
            <>
              <div className="channel-analytics-stats">
                <article><small>Lifetime views</small><strong>{number(channel.viewCount)}</strong></article>
                <article><small>Subscribers</small><strong>{channel.subscriberCount === null ? 'Hidden' : number(channel.subscriberCount)}</strong></article>
                <article><small>Views · recent period</small><strong>{number(stats.views)}</strong></article>
                <article><small>Watch time · hours</small><strong>{number(Math.round(stats.watchMinutes / 60))}</strong></article>
                <article><small>Net subscribers</small><strong>{number(stats.subscribersGained - stats.subscribersLost)}</strong></article>
              </div>
              <div className="channel-analytics-grid">
                <article className="channel-chart-card">
                  <div className="channel-chart-title"><div><strong>Daily views</strong><small>Recent 28-day reporting window</small></div><b>{number(stats.views)}</b></div>
                  {data.daily.length ? (
                    <svg viewBox="0 0 640 125" role="img" aria-label="Daily YouTube channel views" className="channel-views-chart">
                      <line x1="20" x2="620" y1="102" y2="102" />
                      <polyline points={chartPoints} />
                    </svg>
                  ) : <p className="channel-dashboard-state">No daily view data is available for this period yet.</p>}
                  <div className="channel-chart-dates"><span>{data.startDate}</span><span>{data.endDate}</span></div>
                </article>
                <article className="channel-top-videos">
                  <strong>Top videos · recent period</strong>
                  {data.topVideos.length ? data.topVideos.map((video, index) => (
                    <div className="channel-top-video" key={video.id}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <div><b>{video.title}</b><small>{number(video.views)} views · {number(Math.round(video.watchMinutes))} min watched</small></div>
                    </div>
                  )) : <p className="channel-dashboard-state">No video analytics are available for this period yet.</p>}
                </article>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
