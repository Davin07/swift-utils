import type { ReactNode } from 'react';

type WorkbenchProps = {
  controls: ReactNode;
  stageLabel: string;
  children: ReactNode;
  /** False until a file is loaded; dims the control rail so the dropzone leads. */
  loaded?: boolean;
};

/** The shared tool skeleton: a control rail and a working stage. */
export function Workbench({ controls, stageLabel, children, loaded }: WorkbenchProps) {
  return (
    <div className={loaded === false ? 'workbench is-idle' : 'workbench'}>
      <aside className="controls-panel" aria-label="Controls">
        {loaded === false ? <p className="panel-idle-note">Load an image first</p> : null}
        {controls}
      </aside>
      <section className="stage" aria-label={stageLabel}>
        {children}
      </section>
    </div>
  );
}
