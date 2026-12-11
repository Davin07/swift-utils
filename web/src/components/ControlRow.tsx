import type { ReactNode } from 'react';

type ControlRowProps = {
  label: string;
  htmlFor?: string;
  value?: string;
  hint?: string;
  children: ReactNode;
};

export function ControlRow({ label, htmlFor, value, hint, children }: ControlRowProps) {
  return (
    <div className="control-group">
      <div className="control-label">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {value ? <span className="control-value">{value}</span> : null}
      </div>
      {children}
      {hint ? <p className="control-hint">{hint}</p> : null}
    </div>
  );
}
