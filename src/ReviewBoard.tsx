import { useEffect, useState } from 'react';
import { Camera, X } from './icons';
import type { Project, ReviewFrameApi } from './types';

type ReviewFrame = { shotId: string; time: number; dataUrl: string };

export default function ReviewBoard({ project, desktop, visible, onSelectTime }: {
  project: Project | null;
  desktop: ReviewFrameApi | undefined;
  visible: boolean;
  onSelectTime: (time: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [frames, setFrames] = useState<ReviewFrame[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const review = project?.verification;

  useEffect(() => {
    if (!visible || !project || project.scene.kit !== 'three-uss' || !review) setOpen(false);
  }, [visible, project?.id, project?.scene.kit, Boolean(review)]);

  useEffect(() => {
    if (!open || !project || !desktop || !review) return;
    let live = true;
    setLoading(true);
    setError('');
    desktop.reviewFrames(project.id)
      .then(result => { if (live) setFrames(result); })
      .catch(reason => { if (live) setError(reason instanceof Error ? reason.message : String(reason)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [open, project?.id, review, desktop]);

  if (!visible || !project || project.scene.kit !== 'three-uss' || !review) return null;

  return <>
    <button className="review-board-trigger" onClick={() => setOpen(true)}>
      <Camera size={15}/> Review frames <span>{project.scene.shots.length}</span>
    </button>
    {open && <div className="review-board-backdrop" onMouseDown={event => {
      if (event.target === event.currentTarget) setOpen(false);
    }}>
      <section className="review-board" role="dialog" aria-modal="true" aria-label="Rendered frame review">
        <header className="review-board-head">
          <div><p className="eyebrow">LOCAL RENDER CHECK</p><h2>Review frames</h2></div>
          <button className="icon-button" aria-label="Close review frames" onClick={() => setOpen(false)}><X size={18}/></button>
        </header>
        <p className="review-board-summary">{review.summary} The checks only flag unusually dark frames; judge story clarity, staging and motion yourself.</p>
        {review.issues?.length > 0 && <div className="review-board-issues">
          {review.issues.map((issue, index) => <p key={`${issue.shotId}-${index}`}><b>{issue.shotId}</b> - {issue.description}</p>)}
        </div>}
        {loading ? <div className="review-board-state">Loading rendered stills...</div>
          : error ? <div className="review-board-state error" role="alert">{error}</div>
            : <div className="review-board-grid">{frames.map(frame => {
              const shot = project.scene.shots.find(item => item.id === frame.shotId);
              return <button className="review-board-frame" key={frame.shotId} onClick={() => {
                onSelectTime(frame.time);
                setOpen(false);
              }}>
                <img src={frame.dataUrl} alt={`Rendered frame from ${shot?.title || frame.shotId}`}/>
                <span><b>{shot?.title || frame.shotId}</b><small>{frame.time.toFixed(1)}s · jump to timeline</small></span>
              </button>;
            })}</div>}
      </section>
    </div>}
  </>;
}
