import { Activity, ArrowDown, Check, Layers, Workflow } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const scenes = [
  { title: 'Bring the plan into focus.', description: 'Give every task a place and every project a shared view.', label: '01 / Organize', Icon: Layers },
  { title: 'Move as one team.', description: 'See changes in real time as teammates move work through the board.', label: '02 / Collaborate', Icon: Workflow },
  { title: 'See the work behind the work.', description: 'Understand completion, throughput and overdue tasks with project analytics.', label: '03 / Understand', Icon: Activity },
];

export function WorkflowFilm() {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [still, setStill] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (still || !section.current) return;
    const element = section.current;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = element.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - window.innerHeight)));
      element.style.setProperty('--film-progress', String(progress));
      element.querySelectorAll<HTMLElement>('.tandem-cinema-scene').forEach((scene, index) => {
        const distance = progress * 2 - index;
        const fade = Math.max(0, Math.min(1, (0.7 - Math.abs(distance)) / 0.38));
        scene.style.setProperty('--scene-opacity', String(fade));
        scene.style.setProperty('--scene-shift', String(distance * -45) + 'px');
      });
      setActive(Math.min(2, Math.round(progress * 2)));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [still]);

  const seek = (index: number) => {
    const element = section.current;
    if (!element) return;
    if (still) {
      element.querySelectorAll('article')[index]?.scrollIntoView();
      return;
    }
    const top = window.scrollY + element.getBoundingClientRect().top;
    window.scrollTo({ top: top + index / 2 * (element.offsetHeight - window.innerHeight), behavior: 'smooth' });
  };

  return (
    <section ref={section} id="tandem-flow" aria-label="The Tandem workflow" className={'tandem-cinema' + (still ? ' tandem-cinema-still' : '')}>
      <div className="tandem-cinema-screen">
        <div className="tandem-cinema-orbit" aria-hidden="true" />
        {scenes.map(({ title, description, label, Icon }, index) => (
          <article key={label} className={'tandem-cinema-scene' + (active === index ? ' is-current' : '')} aria-hidden={!still && active !== index}>
            <div className="tandem-cinema-copy">
              <p className="tandem-eyebrow"><Icon size={18} aria-hidden="true" /> {label}</p>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
            <div className="tandem-cinema-art" aria-label="Illustrative workspace preview">
              {index === 0 && <div className="tandem-film-board">
                <div className="tandem-film-bar"><Layers size={19} /> Release planning <span>Example workspace</span></div>
                <div className="tandem-film-columns">{['To do', 'In progress', 'Done'].map((column, lane) => <div key={column}><small>{column}</small>{['Design review','Build workflow','Ship release'].slice(lane).map((task, n) => <div className="tandem-film-task" key={task}><span>{task}</span><small><i /> {n + lane + 1} tasks <Check size={14} /></small></div>)}</div>)}</div>
              </div>}
              {index === 1 && <div className="tandem-film-events">
                <div className="tandem-film-bar"><Workflow size={19} /> Shared activity <span>Example updates</span></div>
                {['Alex moved Design review to Done','Priya updated Build workflow','Team completed Release planning'].map((event, n) => <div className="tandem-film-event" key={event}><i>{['A','P','T'][n]}</i><div><strong>{event}</strong><small>Project activity</small></div><Check size={18} /></div>)}
              </div>}
              {index === 2 && <div className="tandem-film-insights">
                <div className="tandem-film-bar"><Activity size={19} /> Project analytics <span>Example data</span></div>
                <div className="tandem-film-metrics"><div><small>Completed</small><b>24</b></div><div><small>In progress</small><b>8</b></div><div><small>Overdue</small><b>2</b></div></div>
                <div className="tandem-film-chart">{[30,45,38,63,57,82,95].map((height,index)=><i key={index} style={{height: height+'%'}} />)}</div>
                <div className="tandem-film-chart-label">Weekly completion <span>↗</span></div>
              </div>}
            </div>
          </article>
        ))}
        <nav className="tandem-film-nav" aria-label="Workflow chapters">
          {scenes.map((scene, index) => <button key={scene.label} type="button" onClick={() => seek(index)} aria-current={index === active ? 'step' : undefined}>{scene.label}</button>)}
          <a href="#" onClick={event=>{event.preventDefault();window.scrollTo({top:0,behavior:still?'instant':'smooth'});}}>Back to sign in ↑</a>
        </nav>
        <button className="tandem-film-toggle" type="button" onClick={() => setStill(!still)}>{still ? 'Enable cinematic scroll' : 'View still scenes'}</button>
        <div className="tandem-film-progress" aria-hidden="true" />
        <span className="tandem-film-scroll" aria-hidden="true"><ArrowDown size={17}/> Scroll through the workflow</span>
      </div>
    </section>
  );
}
