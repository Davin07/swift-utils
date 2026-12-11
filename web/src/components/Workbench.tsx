import type { ReactNode } from 'react';

type WorkbenchProps = {
  controls: ReactNode;
  stageLabel: string;
  children: ReactNode;
};

/** The shared tool skeleton: a control rail and a working stage. */
export function Workbench({ controls, stageLabel, children }: WorkbenchProps) {
  return (
    <div className="workbench">
      <aside className="controls-panel" aria-label="Controls">
        {controls}
      </aside>
      <section className="stage" aria-label={stageLabel}>
        {children}
      </section>
    </div>
  );
}
