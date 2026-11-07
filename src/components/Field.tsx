// Shared form field. Defined at module level so typing never remounts the input.
interface FieldProps {
  name: string;
  label: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  error?: string;
}

export function Field({ name, label, type = 'text', autoComplete, hint, error }: FieldProps) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-mute">
        {label}
      </label>
      <input id={name} name={name} type={type} required autoComplete={autoComplete} className="input" aria-invalid={!!error} aria-describedby={error ? `${name}-err` : undefined} />
      {error ? (
        <p id={`${name}-err`} className="mt-1.5 text-sm text-hot">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-sm text-mute/80">{hint}</p>
      ) : null}
    </div>
  );
}

