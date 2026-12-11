type ErrorNoteProps = {
  title?: string;
  message: string;
};

export function ErrorNote({ title = 'That did not work', message }: ErrorNoteProps) {
  return (
    <div className="error-note" role="alert">
      <strong>{title}</strong>
      <span>{message}</span>
    </div>
  );
}
