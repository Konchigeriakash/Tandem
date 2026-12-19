import { ArrowDown, Check, Layers } from 'lucide-react';
import type { ReactNode } from 'react';
import { WorkflowFilm } from './WorkflowFilm';

const stages = [
  { name: 'To do', task: 'Plan the next sprint', color: 'planned' },
  { name: 'In progress', task: 'Build the new workflow', color: 'active' },
  { name: 'Done', task: 'Ship the first release', color: 'completed' },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="tandem-auth">
      <section className="tandem-auth-opening">
        <div className="tandem-auth-film">
          <div className="tandem-auth-brand"><Layers size={25} aria-hidden="true" /> Tandem</div>
          <div className="tandem-auth-intro">
            <p className="tandem-eyebrow">A shared space for engineering teams</p>
            <h1>Good work.<br /><em>Better together.</em></h1>
            <p>See what’s moving, who’s working on it and what comes next. Every team, in one continuous flow.</p>
          </div>
          <div className="tandem-orbit" aria-hidden="true" />
          <div className="tandem-preview" aria-label="Illustration of a Kanban board">
            <div className="tandem-preview-header"><span><Layers size={17} /> Project flow</span><span className="tandem-live"><span /> Live collaboration</span></div>
            <div className="tandem-preview-lanes">
              {stages.map((stage) => (
                <div className="tandem-preview-lane" key={stage.name}>
                  <span className={`tandem-stage-dot ${stage.color}`} />{stage.name}
                  <div className="tandem-preview-task"><span>{stage.task}</span><div><i /><span /><Check size={13} /></div></div>
                </div>
              ))}
            </div>
          </div>
          <a href="#tandem-flow" className="tandem-auth-scroll">Explore the workflow <ArrowDown size={16} /></a>
        </div>
        <div className="tandem-auth-form">{children}</div>
      </section>
      <WorkflowFilm />
    </main>
  );
}
