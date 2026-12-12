import { useEffect, useState } from 'react';
import type { DocumentaryClaim, DocumentaryResearch, DocumentarySource, DesktopApi, OpenverseImage } from './types';
import OpenverseSearchPanel from './OpenverseSearchPanel';

export default function ResearchSourcesControl({ desktop, projectId, script }: { desktop: DesktopApi | undefined; projectId: string; script: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<DocumentaryResearch>({ sources: [], claims: [], assets: [] });
  const [source, setSource] = useState({ title: '', url: '', creator: '', license: '' });
  const [claimText, setClaimText] = useState('');
  const [claimSources, setClaimSources] = useState<string[]>([]);
  const [claimShot, setClaimShot] = useState('doc-shot-1');
  const [assetSource, setAssetSource] = useState('');
  const [assetShot, setAssetShot] = useState('doc-shot-1');
  const shotCount = script.match(/[^.!?]+[.!?]?/g)?.map((sentence) => sentence.trim()).filter(Boolean).length || 1;

  useEffect(() => {
    if (!open || !desktop || !projectId) return;
    let live = true;
    setBusy(true);
    desktop.readResearch(projectId).then((value) => { if (live) setRecord(value); })
      .catch((e) => { if (live) setError((e as Error).message); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [desktop, projectId, open]);

  const save = async (next: DocumentaryResearch) => {
    if (!desktop) return;
    setBusy(true);
    setError('');
    try { setRecord(await desktop.saveResearch(projectId, next)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const addSource = async () => {
    if (!source.title.trim() || !source.url.trim()) return;
    const row: DocumentarySource = { ...source, creator: source.creator.trim() || 'unknown', license: source.license.trim() || 'unknown', id: crypto.randomUUID(), accessedAt: new Date().toISOString() };
    await save({ ...record, sources: [...record.sources, row] });
    setSource({ title: '', url: '', creator: '', license: '' });
  };
  const addOpenverse = async (image: OpenverseImage) => {
    const row: DocumentarySource = { id: crypto.randomUUID(), url: image.landingUrl, title: image.title, creator: image.creator || 'unknown', license: `${image.license}${image.licenseVersion ? ` ${image.licenseVersion}` : ''}`, licenseUrl: image.licenseUrl, creatorUrl: image.creatorUrl, attribution: image.attribution, accessedAt: new Date().toISOString() };
    await save({ ...record, sources: [...record.sources, row] });
    setAssetSource(row.id);
  };
  const addClaim = async () => {
    const text = claimText.trim();
    if (!text || !claimSources.length) return;
    const row: DocumentaryClaim = { id: crypto.randomUUID(), text, sourceIds: claimSources, shotId: claimShot };
    await save({ ...record, claims: [...record.claims, row] });
    setClaimText('');
    setClaimSources([]);
  };
  const toggleSource = (id: string) => setClaimSources((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const attachImage = async () => {
    if (!desktop || !assetSource) return;
    setBusy(true);
    setError('');
    try { setRecord(await desktop.addDocumentaryImage(projectId, assetSource, assetShot)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const removeSource = (id: string) => {
    const sources = record.sources.filter((item) => item.id !== id);
    const claims = record.claims.map((claim) => ({ ...claim, sourceIds: claim.sourceIds.filter((sourceId) => sourceId !== id) })).filter((claim) => claim.sourceIds.length);
    const assets = record.assets.filter((asset) => asset.sourceId !== id);
    void save({ sources, claims, assets });
  };

  return <>
    <button type="button" className="tab" onClick={() => setOpen(true)}>Research &amp; sources</button>
    {open && <div className="research-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="research-dialog" role="dialog" aria-modal="true" aria-label="Research and sources">
        <header><div><small>DOCUMENTARY RESEARCH</small><h2>Sources &amp; claims</h2></div><button className="icon-only" onClick={() => setOpen(false)} aria-label="Close">×</button></header>
        <p>Record source and rights information behind factual lines. The app does not independently verify sources. Archive images attached here are copied into this project and used on the selected shot.</p>
        {busy && <div className="research-status">Saving or loading research…</div>}
        {error && <div className="script-feedback error" role="alert">{error}</div>}
        <div className="research-section">
          <h3>Add a source</h3>
          <div className="research-fields">
            <input className="input" placeholder="Source title" value={source.title} onChange={(event) => setSource({ ...source, title: event.target.value })} />
            <input className="input" placeholder="https://…" type="url" value={source.url} onChange={(event) => setSource({ ...source, url: event.target.value })} />
            <input className="input" placeholder="Creator / publisher" value={source.creator} onChange={(event) => setSource({ ...source, creator: event.target.value })} />
            <input className="input" placeholder="License / rights (or unknown)" value={source.license} onChange={(event) => setSource({ ...source, license: event.target.value })} />
            <button className="soft-button" disabled={busy || !source.title.trim() || !source.url.trim()} onClick={addSource}>Add source</button>
          </div>
          {record.sources.map((item) => <article className="research-record" key={item.id}><div><b>{item.title}</b><a href={item.url} target="_blank" rel="noreferrer">{item.url}</a><small>{item.creator || 'Creator unknown'} · {item.license || 'Rights unknown'}</small></div><button className="icon-only" aria-label={`Remove ${item.title}`} onClick={() => removeSource(item.id)}>×</button></article>)}
        </div>
        <OpenverseSearchPanel desktop={desktop} onAdd={addOpenverse} />
        <div className="research-section">
          <h3>Link a factual claim</h3>
          <textarea value={claimText} onChange={(event) => setClaimText(event.target.value)} placeholder="Write one factual statement from the narration…" />
          <label className="research-field-label">Narration shot<select className="select" value={claimShot} onChange={(event) => setClaimShot(event.target.value)}>{Array.from({ length: shotCount }, (_, index) => <option key={index} value={`doc-shot-${index + 1}`}>Shot {index + 1}</option>)}</select></label>
          <div className="research-source-checks">{record.sources.map((item) => <label key={item.id}><input type="checkbox" checked={claimSources.includes(item.id)} onChange={() => toggleSource(item.id)} />{item.title}</label>)}</div>
          <button className="soft-button" disabled={busy || !claimText.trim() || !claimSources.length} onClick={addClaim}>Link claim to selected sources</button>
          {record.claims.map((claim) => <article className="research-record" key={claim.id}><div><b>{claim.text}</b><small>Shot {claim.shotId?.replace('doc-shot-', '') || '—'} · supported by {claim.sourceIds.map((id) => record.sources.find((item) => item.id === id)?.title || 'missing source').join(', ')}</small></div><button className="icon-only" aria-label="Remove claim" onClick={() => void save({ ...record, claims: record.claims.filter((item) => item.id !== claim.id) })}>×</button></article>)}
        </div>
        <div className="research-section">
          <h3>Attach a source image to a shot</h3>
          <div className="research-fields">
            <select className="select" value={assetSource} onChange={(event) => setAssetSource(event.target.value)}><option value="">Choose source</option>{record.sources.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
            <select className="select" value={assetShot} onChange={(event) => setAssetShot(event.target.value)}>{Array.from({ length: shotCount }, (_, index) => <option key={index} value={`doc-shot-${index + 1}`}>Shot {index + 1}</option>)}</select>
            <button className="soft-button" disabled={busy || !assetSource} onClick={attachImage}>Choose image file…</button>
          </div>
          {record.assets.map((asset) => <article className="research-record" key={asset.id}><div><b>{asset.title}</b><small>Shot {asset.shotId.replace('doc-shot-', '')} · {record.sources.find((item) => item.id === asset.sourceId)?.title || 'source'} · {asset.license}</small></div></article>)}
        </div>
        <footer><span>{record.sources.length} sources · {record.claims.length} claims · {record.assets.length} images</span><button className="primary light" onClick={() => setOpen(false)}>Done</button></footer>
      </section>
    </div>}
  </>;
}
